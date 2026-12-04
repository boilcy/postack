# Station profile reference

The station profile is `.postack/station.yaml` in a robot repo. It holds the facts about one station that playbooks check against. The [template](../skills/setup-postack/references/station-profile-template.md) lists every field the bundled playbooks read. A project playbook that needs a new field adds it under the section that owns the quantity, with a unit and a source, and the chief reviews the name before the playbook ships. The `setup-postack` skill can create the file.

Playbooks have agents read this file. The plugin has no program that enforces its limits.

## Rules for values

| Value | Meaning |
|---|---|
| `null` | Unknown. A playbook that needs it stops. |
| `[]` | No entries listed. Before L3, confirm that the list should be empty. |
| `source` | Where the value came from: vendor document, revision, and page, or a measurement file and date. |
| `status` | On a measured field: `provisional` (`PROVISIONAL until L3` for sensor and camera timing, `PROVISIONAL until L3c` for actuation and controller timing) or `measured` on this station. |
| `not_applicable: <reason>` | A conditional field (`applies_when`) that does not apply to this station. |

A number needs a unit and a source. A vendor document is the source for hardware limits, brakes, units, and direction. A measurement is the source for delays, calibration error, and other station behavior. A measurement never raises a vendor limit.

Incident numbers and sim settings are not sources.

## Limits and measurements

A limit is what a playbook accepts. A measurement is what the station did. Fields under `tolerances`, and every field ending in `_max` or `_min`, are limits. Fields under `measured`, plus a camera's `held_out_error`, `clock_offset`, and `capture_to_receive_delay`, are measurements. A measurement never fills a limit field, and a limit is never written from one run's result without a source that says why it is safe.

## Sections

| Section | Contents | Used by |
|---|---|---|
| `schema_version` | Template version | All readers |
| `station` | Station ID, robot OS and CPU type, device group, tmux session | `bringup-preflight`, `vendor-driver` |
| `network` | Device addresses, allowed subnets, CAN interfaces and USB-CAN stable aliases | `bringup-preflight` |
| `devices` | Stable device node paths, udev rules package and path | `bringup-preflight` |
| `ros` | ROS distro, DDS domain ID, RMW, relays | `integration-gate` |
| `processes` | `launch_order`, `exclusive_daemons`, control thread priority and cores | `bringup-preflight` |
| `arms` | Identity, brakes, command mode, joint limits, speed caps, home and park poses | `policy-contract`, `motion-gate`, `motion-stack-and-ik`, `rt-controller`, `field-run-recovery` |
| `hands` | Identity, arm mount, command unit, polarity, joints, poses, grasp gap bounds, tendon contact tolerance | `vendor-driver`, `teleop-retarget`, `frames-and-calibration` |
| `cameras` | Serial, calibration files and digests, clock offset, maximum age | `bringup-preflight`, `policy-contract`, `frames-and-calibration` |
| `sensors` | Identity, frame, unit, rate, force deadband, settle and rise limits | `bringup-preflight`, `field-run-recovery` |
| `other_actuators` | Lifts, bases, and other moving devices | `motion-gate`, `field-run-recovery` |
| `workspace` | Workspace bounds and their frame | `field-run-recovery`, L3c commissioning |
| `tolerances` | Pass limits: position, clearance, tracking, camera skew, and the `frames`, `motion`, `teleop`, and `stop_audit` groups | `frames-and-calibration`, `motion-gate`, `rt-controller`, `teleop-retarget`, `data-collection-gate`, `field-run-recovery` |
| `timing` | Control rate, control-loop jitter limit, reference interval, cycle budget, command deadline | `policy-contract`, `rt-controller`, `multiprocess-architecture` |
| `measured` | Cold and warm cycle time, camera pair skew, each with `status` | `policy-contract`, `rt-controller` |
| `operator` | E-stop check and recovery rehearsal | `field-run-recovery` |

## Arm safety fields

| Field | Meaning |
|---|---|
| `brakeless` | `true` means the arm can fall when motors turn off. Do not disable it while raised. `null` gets the same care until the vendor document settles it. |
| `firmware_hard`, `firmware_soft` | Limits from the vendor |
| `verified_site` | Smaller range checked at this station |
| `margin` | Distance to stay inside the final limits |
| `speed_max`, `acceleration_max`, `jerk_max` | Vendor velocity, acceleration, and jerk limits for one joint (arm or hand) |
| `low_speed` | Station speed for recovery and L5 |
| `home_pose`, `park_pose` | Joint poses in `joint_order`; a listed pose does not prove the path to it is clear |

The usable joint range is the overlap of these limits and the policy's training limits, reduced by `margin`.

## Playbook field map

| Playbook check | Field |
|---|---|
| bringup-preflight V6, step 3 | `devices.nodes[].path`, `devices.udev_rules.package`, `devices.udev_rules.path`, `network.can_interfaces[].usb_alias` |
| frames-and-calibration Verify 1 | `tolerances.fk_position`, `tolerances.fk_rotation` |
| frames-and-calibration Verify 2 | `tolerances.frames.jacobian_residual_max.position`, `.rotation` |
| frames-and-calibration Verify 3 | `tolerances.frames.gravity_error_max` |
| frames-and-calibration Verify 4 | `tolerances.frames.transform_identity_error_max.translation`, `.rotation` |
| frames-and-calibration Verify 5 | `tolerances.frames.overlay_error_max.pixel`, `.depth` |
| frames-and-calibration Verify 5 | `tolerances.frames.held_out_error_max` (limit) against `cameras[].extrinsics.held_out_error` (result) |
| motion-gate Verify 3, 4, 5 | `arms[].joints[].margin`, `tolerances.motion.ptp_start_tolerance`, `tolerances.waypoint_jump`, `tolerances.motion.cartesian_speed_max` |
| motion-gate Verify 5 | `tolerances.motion.singular_value_min`, `tolerances.motion.damping` |
| motion-gate Verify 6 | `tolerances.motion.layout_search.*`, `tolerances.motion.ik_residual_max.*` |
| motion-gate Verify 6 | `tolerances.clearance` |
| teleop-retarget Verify 1, 2 | `tolerances.teleop.direction_probe.alignment_error_max`, `.displacement_min.translation`, `.displacement_min.rotation`, `.cross_axis_leakage_max` |
| teleop-retarget Verify 3, 4, 5 | `tolerances.teleop.nonfinite_count_max`, `.repeated_payload_count_max`, `.liveness_timeout`, `.publish_rate_min`, `.retargeter_latency_max.*`, `.retargeter_jitter_max` |
| field-run-recovery Verify 2, 3, 4 | `hands[].grasp_gap.min`, `.max`, `sensors[].force.*`, `hands[].contact_tolerance`, `workspace.bounds` |
| field-run-recovery Verify 5 | `arms[].joints[].post_stop_displacement_max`, `tolerances.stop_audit.settle_time_max`, `tolerances.stop_audit.timestamp_skew_max` |
| policy-contract Verify 9, rt-controller Verify 6 | `cameras[].clock_offset`, `cameras[].capture_to_receive_delay`, `measured.cycle_time_cold`, `timing.cycle_budget` |
| motion-stack-and-ik Verify 3, 4, 5 | `arms[].joints[].speed_max`, `.acceleration_max`, `.jerk_max`, `tolerances.waypoint_jump`, `tolerances.motion.singular_value_min`, `tolerances.motion.damping` |
| multiprocess-architecture Verify 5 | `timing.control_rate`, `timing.control_loop_jitter_max`, `timing.cycle_budget` |

## Calibration fields

`extrinsics.name` states the direction, as `T_<target>_from_<source>`. `extrinsics.sha256` is the SHA-256 of the calibration file. `urdf_sha256` identifies the robot model used to make it. The camera serial must match the launch command and calibration file. If a file or serial does not match, use `frames-and-calibration` before a live run.

## Keep it current

Update `profile_revision` whenever a value changes. Commit the profile with the code it describes. After a device, mount, firmware, or cable change, check the matching section. Keep the profile private if it has network addresses, and never put a password in it.
