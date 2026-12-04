# Visual and timeline debugging

Look before you guess. A spatial bug (offset, rotation, frame flip, collision) needs an image overlay or a 3D frame view. A timing or control bug (lag, jitter, a dropped frame, early release, overshoot) needs aligned time-series curves on one clock. Terminal `print` dumps hide both: you cannot see a 5 mm offset or a 40 ms lag in a scroll of numbers, and two logs printed by two processes are not on one clock.

## Symptom to plot

| Symptom | Plot or view | Owner |
|---|---|---|
| Grasp miss, rotated tool | RGB with the reprojected TCP and object pose drawn on it, plus depth alignment, at two or more arm poses | [frames-and-calibration](../playbooks/frames-and-calibration.md) |
| Arm lag, overshoot, stop-and-go | `q_cmd` vs `q_meas`, `qd_meas`, and the command-to-feedback timestamp delta, per joint, on one monotonic timeline | [rt-controller](../playbooks/rt-controller.md) |
| Policy jitter, chunk jump | consecutive chunks `chunk_t` and `chunk_{t+1}` overlaid, with inference start and end stamps marked | [vla-probing](../playbooks/vla-probing.md) |
| Dropped frames, stale pose | per-topic inter-arrival `dt` and `receive_ts - header_ts` over time | [policy-contract](../playbooks/policy-contract.md) |
| Premature release, contact fault | fingertip or force-torque force, gripper width, and controller state phase on one time axis | [field-run-recovery](../playbooks/field-run-recovery.md) |
| Single-joint lockup or overload | per-axis margin to limit and torque or current, worst axis highlighted, never a pooled RMS | [field-run-recovery](../playbooks/field-run-recovery.md) |

A plot's shape is a lead, not a proven cause. A constant offset between `q_cmd` and `q_meas` suggests a calibration or unit fault. A growing lag suggests a queue. A sawtooth in `dt` suggests a blocked thread. A step at every chunk boundary can come from the policy adapter, the controller, or the checkpoint: verify [policy-contract](../playbooks/policy-contract.md) before blaming the model weights.

## Put everything on one clock

- Plot against one monotonic clock. Wall clocks on two hosts drift and jump with NTP, so convert each stream with a measured offset or re-stamp it at receipt.
- Keep both stamps for sensor data: the header stamp says when the device captured it, the receive stamp says when your process saw it. Their gap is the latency you are debugging, but `receive_ts - header_ts` means something only when both stamps share a clock domain, or after you measure the cross-clock offset. Re-stamping on receipt alone hides capture latency.
- Zoom to the event. Cut a window of a few seconds around the fault or gate trip, then compare per joint. A whole-run plot averages the bug away.
- Plot units you can check against the profile: rad, rad/s, N, mm, ms. A normalized `[0,1]` curve hides a unit fault.

## Minimum recording schema

Every MCAP file, bag, or episode trace logs enough that nobody has to guess later:

- a monotonic timestamp and a wall-clock timestamp on every row, from the process that wrote it
- `q_cmd` (sent), `q_meas` (measured), and `qd_meas`, with the joint name order and units in metadata
- effort, current, tactile, or force-torque readings where the hardware has them
- each camera frame's header stamp and receive stamp, with the camera serial
- policy chunk ID, inference start and end stamps, and inference latency
- mode, gate, and fault transitions as events with the same clocks

A field you did not record is a field you will guess at. Add it before the run, not after the incident.

## Tool pointers

- Foxglove Studio: open an MCAP file and see synchronized video, plots, and a 3D scene with TF frames on one timeline.
- Rerun: log 3D poses, images with overlays, and time series from Python, then scrub them together.
- `mcap` and `ros2 bag` CLIs: list topics, message counts, and durations, and filter a bag down to a time window or topic set.

Pick whatever tool the lab already uses. The rule is the view, not the tool.
