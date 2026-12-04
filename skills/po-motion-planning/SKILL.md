---
name: po-motion-planning
description: Practical guide to robot motion planning, six-layer stack architecture, differential IK from SVD to constrained QP, and real-robot trajectory debugging. Use when designing or debugging a motion planner, writing or tuning an IK solver, diagnosing singularity blowup, damping, or QP infeasibility, comparing MoveIt with modular libraries, or fixing large loops and recorded TCP trajectory replay failures.
---

# Motion planning and IK

Motion planning is a six-layer pipeline. Each layer solves one job and hands a clean contract to the next. Upstream breaks show up as snapped arms, deadlocks, and replay faults when one local IK loop is asked to do global obstacle avoidance, IK, and retiming together.

## While you solve

1. **Name the owning layer (1-6) before editing code.** Map the task or failure to one layer or one seam. In two plain sentences, say what that layer owns and why the next layer must not absorb the bug.
2. **Explain the mechanism in two plain sentences beside the fix.** State the physical or math reason next to the edit: why `1/sigma_i` explodes near a stretched elbow, why an unseeded IK call flips branches into a large loop, or why raw TCP timestamps trip acceleration limits. TOPP-RA velocity and acceleration retiming does not by itself bound jerk. Pair it with a jerk-capable stage such as Ruckig and check the trajectory you will send.
3. **Hand hardware execution checks to the gate playbooks.** Whenever the work touches a physical robot or a sim used to sign off a real run, route verification through [motion-stack-and-ik](../po-mode/playbooks/motion-stack-and-ik.md), [frames-and-calibration](../po-mode/playbooks/frames-and-calibration.md), and [motion-gate](../po-mode/playbooks/motion-gate.md), and follow the [physical robot safety rule](../../rules/postack-physical-robot-safety.md). A missing limit stays missing until the station profile supplies it. Follow the deploy ladder in [po-mode](../po-mode/SKILL.md).

## The six layers at a glance

Every motion stack, whether a hand-assembled Python/C++ stack or MoveIt 2, implements these six layers. Keep their boundaries explicit ([principle-layer-the-motion-stack](../principle-layer-the-motion-stack/SKILL.md)).

| Layer | Owns (input -> output) | Contract it guarantees | Common libraries / MoveIt part |
|---|---|---|---|
| 1. Kinematics and dynamics | URDF/SRDF model, FK, Jacobian `J(q)`, dynamics (`q` -> poses, `J`, inertia) | Model matches hardware (joint order, sign, zero offset, units, TCP); `J` matches finite differences | Pinocchio, MuJoCo, KDL / MoveIt `RobotModel`, `RobotState` |
| 2. Scene and collision | Collision shapes, ACM, distance queries, normals (`q`, scene -> valid?, `d_min`, gradient) | Conservative checks (false positives over missed real contacts) | Coal (HPP-FCL), FCL, VAMP, CuRobo / MoveIt `PlanningScene`, `CollisionEnv` |
| 3. IK solver | Offline pose-to-joint IK (`x*`, `q_seed` -> `q`) or online differential IK (`e`, `J` -> `qd`) | Stays near `q_seed` without branch flips; stays bounded near singularities (`lambda > 0`, `ClampMag`) | Pink, Mink, Placo, TRAC-IK, `pick_ik`, IKFast / MoveIt `KinematicsBase` |
| 4. Geometric path planner | Collision-free timeless path for PTP, LIN/CIRC, or constrained moves (`q_start`, `q_goal` -> `q_0..q_N`) | Dense interpolation between adjacent waypoints is collision-free | OMPL, MPLib, CuRobo, VAMP / MoveIt `PlannerManager` (OMPL, Pilz, CHOMP, STOMP) |
| 5. Time-parameterization | Timing along a path (`q_0..q_N` -> `q(t), qd(t), qdd(t)`) | Velocity and acceleration limits from the retimer that ran. Jerk limits only after a jerk-capable stage. No silent cut into obstacles | TOPP-RA (velocity, acceleration, or torque) plus Ruckig (jerk) / MoveIt `TrajectoryProcessing` (TOTG, Ruckig) |
| 6. Real-time tracking and servoing | Fixed-rate trajectory evaluation, interpolation, safety guards, hardware I/O (`q(t)` or `xdot*` -> drive commands) | Continuous sampling consistent with Layer 5, bounded tracking error, safe stop on fault | `ros2_control`, MoveIt Servo, vendor SDK / `TrajectoryExecutionManager` |

`move_group` and `MoveItCpp` are top-level entry points into this pipeline. They are not Layer 6.

Two control styles run on top of these layers, and many real robots combine both:

- **Offline layered planning (Layers 1 -> 5 -> 6):** Used when a target pose or recorded TCP path is known upfront (pick-and-place, clutter avoidance, trajectory replay). Solve seeded IK (Layer 3), plan a collision-free geometric path and smooth it (Layer 4, re-checking Layer 2), assign velocity and acceleration with TOPP-RA and jerk with a jerk-capable stage such as Ruckig (Layer 5), then sample densely into Layer 6.
- **Online differential IK loop (Layers 1 + 2 -> Layer 3 QP -> Layer 5 guard -> Layer 6):** Used when targets stream every frame (VR teleop, closed-loop VLA, visual servoing). Every cycle runs input filtering -> 6D pose error with `ClampMag` -> damped QP with position/velocity/collision constraints -> integrate onto `q_cmd_prev` -> Ruckig jerk-limited guard. Because it only sees local gradients, hand off to a Layer 4 global planner whenever an obstacle deadlocks it.

At any transition between offline planning, replay, and online teleop, reset the input filter, command integrator, and Ruckig state from measured `q_meas` so stale state never injects a step jump.

## Where to read next

Load only the reference that matches the current task instead of reading everything upfront:

- **Stack design, libraries, or MoveIt internals:** [layers-and-ecosystem.md](references/layers-and-ecosystem.md). Pipeline, library matrix, and where MoveIt 2 and `MoveItCpp` sit.
- **Differential IK, singularities, damping, or QP:** [ik-from-singularity-to-qp.md](references/ik-from-singularity-to-qp.md). Buss unconstrained ladder, then constrained QP and CBF as an extension.
- **Real-robot symptoms or reading links:** [symptom-triage-and-reading.md](references/symptom-triage-and-reading.md). FK parity, symptom table, seeds, and replay.
