### Motion stack and IK

**When.** Writing or changing a planner, IK solver, retimer, or replay of recorded TCP poses, or diagnosing a failure across planning and IK.

**Invariants.**

- Six owners: kinematics, collision, IK, geometric planning, time-parameterization, real-time tracking. Local differential IK does not own global obstacles or raw retiming.
- Near a singularity, damping stays above zero and the pose-error step is bounded, so joint velocity stays finite.
- Solves start from measured `q_now`. `wrap_near` applies only to full-turn joints and stays inside limits.
- Solver math stays in [po-motion-planning](../../po-motion-planning/SKILL.md).

**Verify.** A missing limit is a Hard stop. L0 is offline, L2 is sim, and hardware passes [frames-and-calibration](frames-and-calibration.md) and [motion-gate](motion-gate.md).

1. **Layers.** A table assigns every module to exactly one layer, with inputs and outputs. No row gives global planning or retiming to local differential IK. `MoveItCpp` is not Layer 6.
2. **Kinematics.** Layer 1 passes FK and Jacobian in [frames-and-calibration](frames-and-calibration.md). Pose error and `J` share one frame.
3. **Singularity.** A stretched or wrist-aligned pose logs `sigma_min`, damping, and `qd`. With damping inside `tolerances.motion.damping` and above zero, and with pose error clamped, peak `qd` stays within `arms[].joints[].speed_max`. `lambda <= 0` is rejected. `qd` does not grow as `1/sigma_i`.
4. **QP.** In-limit position bounds become a velocity interval that contains zero and intersects the velocity limits. When `|qd_prev| > a_max * dt`, one hard interval that claims both the acceleration limit and `qd = 0` is rejected. Out-of-bounds `q` or positive collision slack holds and does not send.
5. **Seed and replay.** Noise on a still arm shows zero drift: integration uses `q_cmd_prev`, and `q_meas` reseeds only on activate or recovery. IK seeds from `q_now`, chains each waypoint from the previous solution, and rejects a step above `tolerances.waypoint_jump`. Replay keeps one base frame, TCP offset, and quaternion order, drops raw timestamps, retimes velocity and acceleration, and adds a jerk stage when `arms[].joints[].jerk_max` applies. `sigma_min` below `tolerances.motion.singular_value_min` rejects or replans.
6. **Clearance.** Checks after shortcutting, blending, and retiming meet `tolerances.clearance`, held object included. The path passes [motion-gate](motion-gate.md) before live motion.

**Hard stops.** Hold an enabled arm.

- A limit, velocity, acceleration, jerk, damping, or jump bound is missing.
- Layer 1 has not passed [frames-and-calibration](frames-and-calibration.md).
- IK uses an unregularized inverse, `lambda = 0`, or an unclamped large step.
- Local IK stalls (pose error remains, `qd` near zero). Hand the move to the geometric planner.
- TCP poses are queued with no point-to-point start, chained seeds, and retiming.
- Hardware motion lacks [motion-gate](motion-gate.md) or the [safety rule](../../../rules/postack-physical-robot-safety.md).

1. Map each module onto one layer ([principle-layer-the-motion-stack](../../principle-layer-the-motion-stack/SKILL.md), seams in [layers-and-ecosystem.md](../../po-motion-planning/references/layers-and-ecosystem.md)).
2. Pass Layer 1 before editing IK or planner code.
3. Set damping and the QP from [ik-from-singularity-to-qp.md](../../po-motion-planning/references/ik-from-singularity-to-qp.md). Acceleration is a soft penalty or a bounded stop.
4. Stream on `q_cmd_prev`, with a jerk guard on the output. Threads stay in [rt-controller](rt-controller.md).
5. Seed replay from measured `q_now`. `q_rec(0)` is only a branch hint. Triage to one layer in [symptom-triage-and-reading.md](../../po-motion-planning/references/symptom-triage-and-reading.md) before tuning.
6. Re-check clearance on the retimed samples, then pass [motion-gate](motion-gate.md).

**Pitfalls.** [Control and motion](../references/pitfalls/control-and-motion.md).

**Reply:** Layer table, each Verify pass or fail and artifact, worst FK and Jacobian residual, minimum `sigma_min`, damping, peak velocity, acceleration, jerk, and largest step. Name every Hard stop.
