### Teleop and retargeting

**When.** Building or changing teleoperation or hand retargeting, only after each hand driver passes [vendor-driver](vendor-driver.md) unit and polarity checks, holding every hand command until those checks pass.

**Invariants.**

- A delta is a torso-frame change. The same probe fails in the operator hand frame.
- The retargeter is a sidecar on an explicit interpreter path and does not search `PATH`.
- Freshness ignores counters, timestamps, and checksums. A repeated payload is stale while its counter still advances.
- Each arm has its own clutch and grip gate. A missing joint is never filled with zero.

**Verify.** A missing `tolerances.teleop` value is a Hard stop.

1. **Direction.** At three or more hand orientations, torso-frame +x and +z yaw, computed by the test itself, have the commanded sign on each arm, at least `tolerances.teleop.direction_probe.displacement_min.translation` or `tolerances.teleop.direction_probe.displacement_min.rotation`, within `tolerances.teleop.direction_probe.alignment_error_max` of the axis, and off-axis motion within `tolerances.teleop.direction_probe.cross_axis_leakage_max`.
2. **Negative probe.** Those same `tolerances.teleop.direction_probe` limits fail when the delta uses the operator hand frame.
3. **Sidecar.** Logged interpreter path and version match the pinned environment. Removing that environment while another interpreter is on `PATH` makes startup fail. NaN, `Inf`, and a degenerate first frame do not reach the command. Dropped count equals injected count, and the hold trips at `tolerances.teleop.nonfinite_count_max`.
4. **Freshness.** A rebroadcast goes stale within `tolerances.teleop.liveness_timeout` or after `tolerances.teleop.repeated_payload_count_max` identical payloads even while the counter advances. A live still hand does not trip. Identical live bits fail the check unless a separate liveness signal exists.
5. **Clutch, home, rate.** Opening the clutch holds that arm, and closing it makes no step. An open grip gate blocks that hand. One clutch does not move the other arm. `save-home` stores measured pose, rejects a stale pose, and does not store the command. Rate meets `tolerances.teleop.publish_rate_min`, latency meets `tolerances.teleop.retargeter_latency_max`, and jitter meets `tolerances.teleop.retargeter_jitter_max`. After exit, Ctrl-C, and a crash, no retargeter process or socket remains.

**Hard stops.** Hold the measured pose if the robot is enabled.

- A limit, unit, or joint map is missing. Ask for the vendor document.
- The probe passes for one orientation only, or for one arm only.
- The pinned interpreter is missing. Do not search `PATH`.
- Non-finite samples reach `tolerances.teleop.nonfinite_count_max`. Hold for a new clutch close.
- Input is stale, or a still hand cannot be separated from a repeat.

1. Name operator, torso, arm-base, and tool frames, plus the canonical unit from each hand driver. One owner per conversion.
2. Use `dp = p_now - p_ref` and `dR = R_now * inverse(R_ref)` in the torso frame. With `B = R_base_from_torso`, command `p_cmd = p_robot_ref + B * dp` and `R_cmd = B * dR * inverse(B) * R_robot_ref`, references in the arm base.
3. Start from the explicit interpreter. Drop a bad sample and count it. Keep the last good command only until it is stale. Send nothing before the first good output.
4. Run the rebroadcast and the live still hand. One clutch and one grip gate per arm. Capture new references on each clutch close.
5. Measure rate and cleanup on fake hardware, then repeat the probe at `arms[].low_speed` with the chief sending and the operator at the E-stop.

**Pitfalls.** [Control and motion](../references/pitfalls/control-and-motion.md) and [hardware and middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** Probe table for both arms, every axis, and every orientation, with the worst error. Rate, worst latency, interpreter path, non-finite count, freshness, and the live log and video. Name every Hard stop.
