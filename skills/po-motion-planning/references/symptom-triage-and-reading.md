# Symptom triage, real-robot pitfalls, and reading

Before tuning a single weight or damping gain, rule out Layer 1 model drift and map the symptom to the layer that owns it. Fixing a Layer 1 frame bug by softening Layer 3 gains hides the bug until the next pose breaks it harder.

## First sanity check: URDF vs vendor SDK FK parity

Spend 15 minutes checking Layer 1 before trusting any IK or planning code on a real arm:

1. Sample 50 to 100 joint configurations spanning the workspace (including near-limit poses).
2. Compute TCP pose from both your URDF kinematics library and the vendor SDK or teach pendant.
3. Inspect position error `||p_sdk - p_urdf||` and rotation error `||log(R_sdk^T R_urdf)||` (check against your station profile; typical healthy parity is ~1 mm and ~0.1 deg).
4. Read the error pattern like a diagnostic fingerprint:
   - **Base-frame translation:** A wrong base origin is fixed in the world, so the translation error stays put as the joints move.
   - **Flange TCP translation:** A wrong flange-to-TCP offset is fixed on the flange. In the base frame that error rotates with flange orientation. It is not one constant vector at every pose.
   - **Error grows as one specific joint moves:** Wrong zero offset or flipped rotation sign on that joint.
   - **Error scales by 1000x or 57.3x:** Unit mismatch (`mm`/`m` or `deg`/`rad`).
   - **Lock down quaternion order (`wxyz` vs `xyzw`) and joint-array ordering** (especially around gripper or mimic joints) in an automated test.

## Layer-by-layer symptom triage

Locate the symptom below, check the named log signal, and edit the owning layer.

| Symptom | Owning layer | Likely root cause | Diagnostic signal to inspect | Root fix |
|---|---|---|---|---|
| TCP translation error of a few mm to cm | L1 Kinematics | Wrong base-frame translation, or a flange-to-TCP offset | World-fixed if the base origin is wrong; rotates with flange orientation if the TCP offset is wrong | Fix URDF / TCP transform (`frames-and-calibration`) |
| Pose error changes as one joint turns | L1 Kinematics | Joint zero offset, sign flip, or unit mismatch | Error correlates with one joint angle | Fix joint sign, zero offset, or units |
| IK moves but circles and never converges | L1 -> L3 seam | Pose error `e` and Jacobian `J` in different frames, or swapped quaternion order | Analytical `J` vs finite-difference `J` residual | Align `e` and `J` in one frame (e.g. `LOCAL_WORLD_ALIGNED`) |
| Plan succeeds, arm clips obstacle on execution | L2 Collision | Shortcutting or corner blending cut inside a turn, coarse collision mesh, or stale scene | Minimum Coal/FCL distance along final post-L5 samples | Run dense L2 checks after smoothing and L5 retiming; measure real obstacle poses |
| False start-state collision when clearly free | L2 Collision | Missing adjacent links in SRDF ACM or inflated collision hull | Print colliding link pair names | Update SRDF ACM or tighten verified collision geometry |
| Short move makes a huge loop in the air | L3 -> L4 seam | IK called with zero or random seed instead of `q_now`, missing `wrap_near`, or unweighted branch pick | `||q_goal - q_now||_inf` near `pi` or `2*pi` for a short TCP delta | Seed IK with `q_now`, apply `wrap_near` on 2*pi-capable joints, pick min `||q - q_now||_W` |
| Sudden violent joint snap in certain poses | L3 IK solver | Approaching singularity (`sigma_min -> 0`) with `lambda = 0`, missing `ClampMag`, or hard IK branch flip | Dip in `sigma_min(J)` aligns with `||qd||` spike | Enforce adaptive DLS/SDLS or QP `lambda^2 I` damping (`lambda > 0`) and `ClampMag` |
| Arm freezes in front of an obstacle | L3 misused for L4 | Local differential IK / CBF deadlocked in a local minimum (`||e||` large, `||qd|| ~ 0`) | QP status, active collision constraint, sustained stall | Hand off to a Layer 4 global planner (OMPL, MPLib, CuRobo) |
| Recorded TCP replay jerks, flips wrist, or faults | L1 -> L3 -> L5 | Frame/TCP mismatch, missing PTP start, unchained IK seeds flipping branch, or raw timestamps skipping retiming | First-frame jump `|q_cmd(0) - q_meas(0)|`, `max|q_k - q_{k-1}|`, `sigma_min` | Align frames, PTP from `q_now` to `q_0`, chain `q_{k-1}` seeds with `jump_threshold`, TOPP-RA for velocity and acceleration, Ruckig when jerk is limited |
| Stop-and-go jerky playback on a planned path | L4 -> L5 seam | Jagged unsmoothed RRT waypoints forcing L5 to brake at every corner | Path curvature vs speed profile | Shortcut and smooth L4 waypoints, then re-verify L2 clearance before L5 |
| Drive trips discontinuity / acceleration fault | L5 / L6 | Missing jerk bound, unreset filter/Ruckig at mode switch, or control-loop overrun | 2nd/3rd finite differences of `q_cmd`; max cycle duration | Add Ruckig jerk guard; reset state from `q_meas` on switch; fix RT loop jitter |
| Smooth in sim, warped or shaky on hardware | L5 -> L6 seam | Controller re-interpolates discrete waypoints differently than L5 spline | Controller internal setpoint vs L5 sample | Match interpolation mode or stream densely at controller period |
| Stationary high-frequency buzz | L6 / L3 loop | Integrating onto noisy `q_meas`, input noise, or constraint activation chatter | Test with zeroed input; log active-constraint flip rate | Integrate onto `q_cmd_prev`, add One-Euro filter and acceleration smoothing |
| TCP lags behind hand or target | L6 / L3 loop | Excessive damping, tight speed cap, missing feedforward `xdot_ff`, or IPC latency | Phase delay between `T_target` and `T_fk` | Use adaptive damping, add feedforward velocity, run solver in-process |
| Dual arms lock up or shove each other | L3 dual-arm | Two independent 7-DoF QPs treating each other as moving obstacles | Inter-arm `d_min` and opposing velocity vectors | Replace with one coupled 14-DoF QP |

## Deep dive on two common real-robot surprises

### 1. Large loops from missing joint seeds

**What it looks like:** The target sits 10 cm from the gripper, yet the arm swings its shoulder, flips its elbow, or spins the wrist a full revolution before arriving.

**Why it happens:** A common spherical-wrist 6R arm (three wrist axes intersecting at one point) has up to eight discrete IK branches: shoulder left/right, elbow up/down, wrist flip. That count is that wrist structure, not every 6-DoF arm. A 7-DoF arm adds a continuous self-motion family. Wide-range joints also have `+/- 2*pi` equivalents inside the limits. If your Layer 3 IK call (or MoveIt `setFromIK`) starts from a default zero `RobotState` or random seed, or accepts the first random-restart answer from TRAC-IK, `q_goal` lands on a distant branch. Layer 4 then obeys faithfully and plans a long joint-space path, which sweeps a large arc in 3D.

**How to fix it:**

1. Always pass measured `q_now` as the primary seed (plus a few small local perturbations if you sample multiple candidates).
2. Normalize candidate angles with `wrap_near(q, q_now)` only on joints that can shift by `2*pi` while staying inside joint limits.
3. Score collision-free candidates by weighted joint distance `||q - q_now||_W` (weighting heavy proximal joints higher than light wrist joints), breaking ties with manipulability and joint-limit margin.
4. Add a sanity check before execution: if the TCP moves less than ~15 cm while `||q_goal - q_now||_inf` is huge, flag a likely branch flip and re-select.

### 2. Why recorded TCP trajectories fail on raw replay

**What it looks like:** A TCP path recorded during teleop or teaching trips a jump fault on frame 0, flips the wrist 180 degrees halfway through, or faults with over-velocity/over-jerk mid-move.

**Five places the chain breaks:**

1. **Frame or TCP mismatch (L1):** Recording saved flange poses while playback assumes gripper-tip TCP (or `wxyz` vs `xyzw` mismatch). Even a 2 cm TCP offset changes wrist motion dramatically during rotations.
2. **No PTP alignment to start (L4/L6):** Starting 2 cm away from `T_0` at a 1 ms control tick commands 20 m/s on tick 1; or starting at the right pose in a different elbow branch hits a joint limit halfway through.
3. **Stateless per-frame IK (L3):** Solving each `T_k` without seeding from `q_{k-1}` lets the solver jump branches near a limit or wrist singularity.
4. **Noisy original timestamps (L5):** Recordings from 30-100 Hz scripts or cameras carry timestamp jitter and hand tremor; differentiating raw timestamps blows up acceleration and jerk.
5. **Constant TCP speed is not constant joint speed (L3/L5):** Passing near a singularity turns a gentle Cartesian speed into an unexecutable joint velocity.

**The five-step conversion pipeline:**

1. Verify identical base frame, `T_{flange->tcp}`, and quaternion order (ideally store `T_{flange->tcp}` and `q_rec(0)` in the recording header).
2. Smooth and resample the recorded poses uniformly in SE(3) (position + quaternion slerp).
3. Solve `q_0` from measured `q_now`. That measured vector is the execution start [motion-gate](../../po-mode/playbooks/motion-gate.md) requires. `q_rec(0)` in the recording header is a branch hint from the demonstration, not that start. If the hint and `q_now` disagree beyond the profile PTP tolerance, plan the PTP from `q_now` or refuse the replay.
4. Solve each `T_k` chained from `q_{k-1}`, apply `wrap_near`, reject any step with `max|q_k - q_{k-1}| > jump_threshold`, and log `sigma_min(J)`. If `sigma_min` is below the profile minimum, replan or refuse. Damped tracking does not clear that threshold ([motion-gate](../../po-mode/playbooks/motion-gate.md), [motion-stack-and-ik](../../po-mode/playbooks/motion-stack-and-ik.md)).
5. Discard the raw recording timestamps. TOPP-RA retimes under velocity, acceleration, or torque limits and does not by itself bound jerk. Pair it with a jerk-capable stage such as Ruckig, check peak jerk on the trajectory you will send, then run dense Layer 2 collision checking.

## Six-point diagnostic lens for debugging with a teammate

Always log these signals in a non-blocking ring buffer with monotonic timestamps so you can prove root causes with numbers instead of guessing:

- Loop timing (`dt`, max cycle time, overruns), drive fault codes, mode-switch events.
- `q_meas`, `q_cmd`, `qd_cmd` (plus offline 2nd/3rd differences for acceleration and jerk); for offline IK/replay also log `q_seed`, `q_goal`, and `max|q_k - q_{k-1}|`.
- `T_target_raw`, `T_target_filtered`, `T_fk`, translation error norm, rotation error angle.
- `sigma_min(J)`, condition number, active damping `lambda`.
- QP status, iteration count, active bounds, slack values; minimum collision distance `d_min` and closest link pair.

When auditing a repo or log for a motion bug, use the gate predicates instead of a second checklist: [motion-gate](../../po-mode/playbooks/motion-gate.md) and [motion-stack-and-ik](../../po-mode/playbooks/motion-stack-and-ik.md). The signals above are what those predicates read.

Structure your explanation cleanly: (1) owning layer and file:line, (2) causal chain with measured numbers from upstream root cause to downstream symptom, (3) minimal patch at the owning layer, and (4) offline/sim verification before any low-speed hardware check.

## Curated public reading

- **Start here for differential IK and SVD:** Samuel R. Buss, [Introduction to Inverse Kinematics with Jacobian Transpose, Pseudoinverse and Damped Least Squares methods](https://www.cs.cmu.edu/~15464-s13/lectures/lecture6/iksurvey.pdf)
- **Interactive differential kinematics notebooks:** Jesse Haviland, [jhavl/dkt](https://github.com/jhavl/dkt)
- **Foundational robotics textbook:** Kevin Lynch and Frank Park, [Modern Robotics (v2 PDF)](https://hades.mech.northwestern.edu/images/2/25/MR-v2.pdf)
- **Manipulation, planning, and control course:** Russ Tedrake, [MIT Robotic Manipulation](https://manipulation.mit.edu/index.html)
- **MoveIt 2 documentation:** [MoveIt 2 Concepts and Tutorials](https://moveit.picknik.ai/main/index.html)
- **Core open-source repositories:** [Pinocchio](https://github.com/stack-of-tasks/pinocchio), [Pink](https://github.com/stephane-caron/pink), [Mink](https://github.com/kevinzakka/mink), [Ruckig](https://github.com/pantor/ruckig), [TOPP-RA](https://github.com/hungpham2511/toppra), [OMPL](https://github.com/ompl/ompl), [MPLib](https://github.com/haosulab/MPlib), [VAMP](https://github.com/KavrakiLab/vamp), [CuRobo](https://github.com/NVlabs/curobo)
