# Layers, open-source libraries, and MoveIt

The six layers contract with each other. Modular stacks and MoveIt 2 implement those same layers.

## Seven-step offline pipeline and six-layer contracts

An offline move goes through seven concrete steps before the motors see a command:

```mermaid
flowchart LR
  G["1. Goal<br/>TCP pose / joint goal / constraint"] --> IK["2. IK selection<br/>Pick one q_goal near q_now"]
  IK --> P["3. Geometric path<br/>PTP: RRTConnect<br/>LIN/CIRC: Cartesian + chained IK"]
  P --> S["4. Shortcut / smooth<br/>Remove jagged bends, B-spline"]
  S --> T["5. Time-parameterization<br/>TOPP-RA / TOTG / Ruckig"]
  T --> V["6. Dense verification<br/>Collision + limits + jerk"]
  V --> E["7. RT execution<br/>0.5-1 kHz sampling -> drive"]
  V -. "Fail: replan" .-> P
```

Grouping those steps by responsibility gives the six layers. A dashed arrow is an upstream contract break that shows up in a later layer.

```mermaid
flowchart TB
  L1["L1 Kinematics and dynamics<br/>In: URDF/SRDF, q<br/>Out: FK poses, Jacobian J, dynamics"]
  L2["L2 Scene and collision<br/>In: q, scene geometry, ACM<br/>Out: valid?, d_min, normals"]
  L3["L3 IK solver<br/>In: x*, q_seed (or e, J)<br/>Out: q_goal or qd"]
  L4["L4 Geometric path planner<br/>In: q_start, q_goal or pose constraint<br/>Out: timeless waypoints q_0..q_N"]
  L5["L5 Time-parameterization<br/>In: waypoints + v/a/j limits<br/>Out: q(t), qd(t), qdd(t)"]
  L6["L6 RT tracking and servoing<br/>In: timed samples or twist/pose stream<br/>Out: drive commands, q_meas"]
  L1 --> L3
  L2 --> L3
  L1 --> L4
  L2 --> L4
  L3 --> L4 --> L5 --> L6
  L3 -. "Unseeded IK branch -> large loop" .-> L4
  L4 -. "Jagged RRT bends -> stop-and-go braking" .-> L5
  L5 -. "Corner blending cuts inside -> new collision" .-> L2
  L5 -. "No jerk limit or mismatched interp -> drive fault" .-> L6
```

### Three geometric planning modes in Layer 4

Pick the Layer 4 mode before writing code; each trades path control against singularity risk:

| Mode | Search or interpolation space | Strengths | Cost and failure mode |
|---|---|---|---|
| Joint-space PTP | Joint space (sampling or direct interpolation) | Dodges Cartesian singularities, fastest and most reliable; sampling avoids obstacles | TCP sweeps an arc; unseeded Layer 3 IK causes a large configuration loop |
| Cartesian LIN / CIRC | TCP pose space: linear/arc translation + quaternion slerp, then per-step IK | Keeps TCP on an exact line or arc for insertion, wiping, or TCP replay | Crossing a singularity spikes joint velocity; unchained per-step IK flips branches mid-path |
| Constrained / manifold planning | Manifold `F(q) = 0` (level cup, closed dual-arm grasp) | Keeps orientation or closure constraint while routing around obstacles | Slower and harder to tune (OMPL projection/Atlas state spaces, TrajOpt) |

### When adjacent layers are deliberately merged

Keeping the six layers separate makes each layer easy to test and swap, though it can leave global optimality on the table. Three well-known cases merge specific layers on purpose:

| Merge pattern | Layers merged | When it pays off | Tools and tradeoff |
|---|---|---|---|
| Coupled trajectory optimization | L4 + L5 (with L2 distance cost) | Short, smooth trajectories that push cleanly away from obstacles | TrajOpt (Tesseract), CuRobo, Drake trajectory optimization / GCS; non-convex and sensitive to initial guess (often warm-started from sampling) |
| Kinodynamic planning | L4 + L5 (dynamics inside search) | High-dynamic tasks where velocity or torque bounds decide reachability | OMPL control planners sampling `(q, qd)`; doubles state dimension and slows search |
| Online differential control | L3 + L5 guard feeding L6 directly (skipping L4) | Teleop, closed-loop VLA, visual servoing where the target moves every frame | DLS / QP differential IK, local MPC (CuRobo MPPI); local view only, so hand off to Layer 4 on obstacle deadlock |

In practice, many teams run both: offline layered planning (Layers 1 -> 5 -> 6) for wide transfers and obstacle routing, and online differential IK for closed-loop manipulation, resetting filters and Ruckig from `q_meas` at the handoff.

## Open-source library coverage across the six layers

Each library below covers one or a few layers.

| Library | L1 Kin/Dyn | L2 Collision | L3 IK | L4 Path | L5 Timing | L6 RT/Ctrl | Role and practical notes |
|---|---|---|---|---|---|---|---|
| Pinocchio | Primary | Partial (via Coal) | - | - | - | - | Fast C++/Python FK, frame Jacobians, and dynamics base; brings no IK solver |
| MuJoCo | Primary | Primary | - | - | - | - | Fast physics and kinematics (`mj_kinematics`, `mj_jac`); pair with Mink for QP IK |
| KDL | Primary | - | Primary | - | - | - | Classic OROCOS kinematics with NR position IK and weighted DLS; stalls at limits, slower than Pinocchio |
| TRAC-IK / `pick_ik` / IKFast | - | - | Primary | - | - | - | Offline position IK. TRAC-IK runs NR + SQP with random restarts (filter by distance to `q_now`); `pick_ik` adds custom costs in MoveIt 2; IKFast gives microsecond analytic solutions |
| Pink / Mink / Placo | Partial | Partial | Primary (QP) | - | - | - | Task-based QP differential IK on Pinocchio (Pink/Placo) or MuJoCo (Mink) with limits and CBF collision bounds; Python loops fit 50-200 Hz prototypes, move to C++ for hard 1 kHz |
| Coal (HPP-FCL) / FCL / `parry` | - | Primary | - | - | - | - | Mesh and basic-shape collision and minimum distance queries (C++ / C++ / Rust) |
| OMPL | - | - | - | Primary | - | - | Sampling planner suite (RRTConnect, PRM, constrained spaces); you supply the L2 validity callback |
| VAMP | Partial | Primary | - | Primary | - | - | Compiles FK + sphere collision onto CPU SIMD inside the L4 sampling loop for millisecond replanning |
| TOPP-RA | - | - | - | - | Primary | - | Offline time-optimal retiming under velocity, acceleration, or torque limits; outputs splines |
| Ruckig | - | - | - | - | Primary | Partial | Online jerk-limited trajectory generator (sub-millisecond); commonly sits at the L5 -> L6 boundary as an output guard |
| MPLib | Primary | Primary | Primary | Primary | Primary | - | Clean modular CPU stack: Pinocchio + Coal + OMPL + TOPP-RA |
| CuRobo | Primary | Primary | Primary | Primary (fused) | Primary (fused) | - | GPU batch IK, sphere collision, trajectory optimization, and MPC |
| Drake | Primary | Primary | Primary | Primary | Primary | Partial | Multibody modeling, nonlinear IK, differential IK, trajectory optimization, and GCS; steep learning curve |
| Tesseract | Partial | Primary | Partial | Primary | Primary | - | Environment manager + OMPL / TrajOpt / Descartes (graph-search Cartesian IK) + retiming |
| Rust stack (`k`, `parry`, `Clarabel`, OpenRR) | Primary | Primary | Primary | Partial | - | Partial | GC-free Rust stack: `k` kinematics, `parry` distance, `nalgebra`/`faer` + `Clarabel` QP |
| `ros2_control` / MoveIt Servo / vendor SDK | - | - | - | - | - | Primary | Trajectory interpolation, fixed-rate control loop, hardware drivers, and live safety stops |

### Common modular combinations

- **Clean CPU offline stack (MPLib pattern):** L1 Pinocchio + L2 Coal + L3 seeded IK -> L4 OMPL (calling Coal for validity) -> L5 TOPP-RA -> L6 controller. Every layer can be inspected and tested on its own.
- **Fast CPU replanning (VAMP pattern):** Vectorized L1/L2 sphere checks inside L4 SIMD sampling, followed by L5 TOPP-RA or Ruckig.
- **GPU batch planning (CuRobo pattern):** Hundreds of parallel IK seeds and fused L4+L5 trajectory optimization when an NVIDIA GPU is available.
- **Online teleop / closed-loop VLA stack:** L1 Pinocchio + L2 Coal distances -> L3 QP (prototype in Pink/Mink, ship in C++ ProxQP/OSQP) -> L5 Ruckig jerk guard -> L6 drive at 0.5-1 kHz.
- **Industrial Cartesian paths:** Tesseract (Descartes + TrajOpt) or MoveIt 2 + Pilz when you want graph search across the whole path to avoid branch flips.

### Four glue bugs to check at every layer seam

Whenever you wire two libraries together, check these four mismatches on the same test joint vector before running a planner:

1. **Joint ordering:** Two URDF parsers often sort joints differently, especially when gripper or mimic joints are present.
2. **Collision shape mismatch:** Planning with sphere approximations inside L4 while auditing triangle meshes in L2 can approve paths that clip real geometry.
3. **Frame, unit, and quaternion conventions:** Mixing `m`/`mm`, `rad`/`deg`, `wxyz`/`xyzw`, or `LOCAL` vs `LOCAL_WORLD_ALIGNED` Jacobians silently corrupts every downstream step.
4. **L5 -> L6 interpolation mismatch:** A controller that runs linear or cubic re-interpolation on discrete L5 waypoints can create acceleration spikes that did not exist in the L5 spline. Sample densely at the controller rate or match interpolation types explicitly.

## How MoveIt 2 implements and composes the six layers

MoveIt 2 loads the same six layers as `pluginlib` plugins and YAML. `MoveItCpp` and `move_group` are entry points above those layers, not Layer 6.

```mermaid
flowchart TB
  API["Entry points<br/>move_group + MoveGroupInterface<br/>MoveItCpp / moveit_py"] --> PP["PlanningPipeline<br/>request adapters -> PlannerManager -> response adapters"]
  RM["L1 RobotModel / RobotState<br/>URDF + SRDF, FK, Jacobian"] --> KB["L3 KinematicsBase plugins<br/>KDL / TRAC-IK / pick_ik / IKFast / bio_ik"]
  RM --> PS["L2 PlanningScene + CollisionEnv<br/>FCL / Bullet, ACM, Octomap"]
  PSM["PlanningSceneMonitor<br/>joint_states, sensors"] --> PS
  PP --> PM["L4 PlannerManager plugins<br/>OMPL / Pilz / CHOMP / STOMP"]
  PM --> KB
  PM --> PS
  PP --> TP["L5 trajectory_processing<br/>TOTG / Ruckig retiming"]
  TP --> RT["L5->L6 RobotTrajectory<br/>moveit_msgs/RobotTrajectory"]
  RT --> TEM["L6 TrajectoryExecutionManager<br/>FollowJointTrajectory"]
  TEM --> CTRL["ros2_control controller"]
  SV["L6 MoveIt Servo (online branch)<br/>Inverse Jacobian or IK plugin<br/>singularity/collision slowdown + limits"] --> RM
  SV --> PS
  SV --> CTRL
```

| Layer | MoveIt 2 component | Swappable plugins / config | Watch out for |
|---|---|---|---|
| L1 Kinematics | `RobotModel`, `RobotState` (built from URDF + SRDF) | SRDF planning groups, end effectors, ACM | Before calling `setFromIK`, verify `RobotState` holds measured `q_now`, never a default zero state |
| L2 Collision | `PlanningScene`, `CollisionEnv`, `PlanningSceneMonitor` | FCL (default) or Bullet | Missing adjacent pairs in SRDF ACM cause false self-collisions; sensor octomaps lag real motion |
| L3 IK solver | `kinematics::KinematicsBase` | `kinematics.yaml`: KDL, TRAC-IK, `pick_ik`, IKFast, `bio_ik` | TRAC-IK random restarts still need closest-to-`q_now` filtering; `pick_ik` supports custom distance costs |
| L4 Path planner | `PlanningPipeline` + `PlannerManager` + planning adapters | OMPL (default), Pilz (PTP/LIN/CIRC), CHOMP, STOMP | Pilz bundles trapezoidal timing (L4+L5); CHOMP/STOMP are optimization planners |
| L5 Time-parameterization | `trajectory_processing` (post-processing adapter) | `joint_limits.yaml` v/a/j bounds; TOTG or Ruckig | Adapter names and request/response splits vary across ROS 2 / MoveIt 2 releases; verify against your installed distro |
| L6 Execution and servoing | `RobotTrajectory` -> `TrajectoryExecutionManager` -> `FollowJointTrajectory`, plus MoveIt Servo | `ros2_control` `JointTrajectoryController` or vendor driver | `TrajectoryExecutionManager` watches timeouts and status by default, not live re-collision; MoveIt Servo bypasses L4 for live teleop/visual servoing |

### Choosing a MoveIt entry point

- **`move_group` + `MoveGroupInterface`:** Separate ROS node with RViz integration; convenient for offline workflows, adds cross-process IPC latency.
- **`MoveItCpp` / `moveit_py`:** In-process access to `PlanningComponent` and multiple pipelines; pick this when IPC overhead hurts or you need tight control over sequencing.
- **MoveIt Servo:** The online differential-control branch (L1 + L2 -> L3 -> L5 smoothing -> L6) for teleop or visual servoing; skips L4 global planning.
- **Hybrid Planning / MoveIt Task Constructor (MTC):** Hybrid Planning pairs a global L4 planner with a local controller; MTC composes multi-stage pick/approach/lift trees.

Before choosing between MoveIt 2 and a modular stack, settle three practical constraints: (1) is the target fixed upfront (offline) or updated every frame (online)? (2) does the deployment box have an NVIDIA GPU? (3) must you cross ROS 2 process boundaries, or can the solver run in-process? Measure cross-process latency on that box before you assign it a cycle budget.
