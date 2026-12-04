### Motion gate

**When.** Before a planned or replayed trajectory runs, or before a new layout or obstacle, on real hardware.

**Invariants.**

- One coupled model contains every arm, hand, mount, tool, and fixture that can meet. Only the retimed samples that will be sent are valid.
- IK starts at measured `q_now`. Each later seed is the previous waypoint.
- A missing safe log is `seed pending` only on L3c and does not pass L4. Do not collide the robot to make a log.

**Verify.** A missing margin or limit is a Hard stop.

1. **Model.** The pair list contains every arm, hand, mount, tool, and fixture. Arms that share space use one coupled solver. A posed contact is judged a collision.
2. **Replays.** At least one known-safe log is collision-free on every sample. A real collision log, or a synthetic one from a safe log plus a saved seed and offsets, is judged a collision at the injected contact and is not executed. An empty set fails, except L3c `seed pending`. Before L4 the safe log is real and from this station.
3. **Limits.** Planner and sender print the same joint limits, and each rejects a target just outside a limit. A full-path sweep meets `arms[].joints[].margin` on every joint.
4. **Seeds.** The first seed equals measured `q_now` and each later seed equals the previous waypoint. `wrap_near` moves only full-turn joints and stays inside limits. The start matches measured `q` within `tolerances.motion.ptp_start_tolerance`, and the largest step is under `tolerances.waypoint_jump`.
5. **Timing.** A retimer produced the sent samples. Raw timestamps are rejected. Peaks stay within `arms[].joints[].speed_max`, `arms[].joints[].acceleration_max`, and, where it applies, `tolerances.motion.cartesian_speed_max`. Zero, negative, NaN, and infinite limits are rejected with no clamp into range. `sigma_min` meets `tolerances.motion.singular_value_min`. Damping is inside `tolerances.motion.damping` and above zero. When `|qd_prev| > a_max * dt`, one interval that claims both the acceleration limit and `qd = 0` is rejected. A non-optimal solve does not send. The QP first passes [motion-stack-and-ik](motion-stack-and-ik.md) Verify 4: position bounds give a velocity interval that contains zero, acceleration is a soft penalty or a bounded stop, and out-of-bounds `q` or positive collision slack holds and sends nothing.
6. **Layout and clearance.** Base, height, and approach lie inside `tolerances.motion.layout_search`. Each residual meets `tolerances.motion.ik_residual_max` or that layout is rejected by name. The tuck, held object included, finishes before any lift or base motion. After smoothing and retiming, clearance meets `tolerances.clearance` and names the closest pair and time.

**Hard stops.** Hold an enabled arm. Send no part of a rejected trajectory.

- A margin, threshold, or limit is missing.
- The coupled model is unavailable. Plan one arm, park the other, and keep its measured pose as a fixed obstacle.
- An obstacle is CAD with no measurement.
- A replay is missing outside L3c `seed pending`, or the verdict is wrong. Do not loosen a limit to pass.
- Measured `q` differs from the plan start, or planner and sender limits differ.
- A layout has no solution inside `tolerances.motion.layout_search`.
- motion-stack-and-ik Verify 4 has not passed, the velocity interval excludes zero, `q` is out of bounds, or collision slack is positive.

1. Save trajectory ID, layout, held object, measured `q`, and obstacle measurements in one file.
2. Build the coupled model. Run both replays before you tighten a limit.
3. Plan from `q_now`. For replay, use the same tool offset, base frame, and quaternion order.
4. Search layout bounds, add the tuck, reject bad limits, and retime. Recheck margins after a longer standoff.
5. Check the final samples and save the digest. The chief sends, including any point-to-point move, only if the digest and measured start still match, operator at the E-stop.

**Pitfalls.** [Control and motion](../references/pitfalls/control-and-motion.md).

**Reply:** Both replay verdicts and paths, real or synthetic and the seed, minimum margin per joint, largest step, peak velocity and acceleration, worst clearance with pair and time, each layout, and the digest. Name every Hard stop.
