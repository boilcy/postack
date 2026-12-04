# Ladder evidence

This page lists the files each rung must leave behind. The rungs are defined in [po-mode](../SKILL.md#deploy-ladder), and pass limits come from the playbooks and the station profile. This page adds no limits.

A file here does not pass a rung by itself. Every Verify item in the rung's playbooks must also pass on this commit.

## Where to put it

If the team repo has no rule, save each run in `runs/<date>-<short-commit>/L<n>/`. Keep failed runs. Keep large files out of git and record their path and SHA-256 in `manifest.json`.

Every rung folder has a `manifest.json` with:

- the commit, and whether the checkout had uncommitted changes
- the SHA-256 of `.postack/station.yaml`
- the IDs or hashes of the checkpoint, normalizer, and calibration, when used
- start and end times, and the clock they came from
- the exact commands and exit codes
- the playbooks run, with pass, fail, or unverifiable for each Verify item

## What each rung leaves

| Rung | Required files | What the files must show |
|---|---|---|
| L0 | `dryrun.log`, test report, limit table, FK and Jacobian table against the recorded vendor FK table, provisional timing list | No vendor SDK was imported. Golden vectors match. Each axis has its own result. Every station timing value not yet measured is marked `PROVISIONAL until L3` (sensor and camera) or `PROVISIONAL until L3c` (actuation and controller). |
| L1 | fake-hardware launch log, state and command log from DDS (the ROS 2 message layer), topic and QoS table, binary parity report, vendor SDK FK table, loader and ABI report | The shipped YAML ran unchanged on an isolated domain. Every state topic sent a message. A commanded fake joint moved. SDK FK matches the recorded table, and the SDK loads on the target OS with no connection. |
| L2 | recorded real input, sim replay, difference report, collision and joint-margin report, video | The first difference is named with its number and axis. The known-safe and incident replays gave the right verdicts; a synthetic incident log names its source safe log, seed, and perturbation. |
| L3 | preflight device table, read-only state log, twin overlay image, calibration IDs, station timing log | No motion was commanded. Every profile device was found. The model drawn from measured joints lines up with the real image. Camera clock offset, capture delay, and pair skew are measured and replace every `PROVISIONAL until L3` value. Actuation and controller timing that read-only mode cannot exercise is still listed as `PROVISIONAL until L3c`. |
| L3c | commissioning plan, motion-gate report per move, joint and camera recording, calibration captures, held-out report | Each move started after L3 passed, ran from the chief session at or below the profile low speed inside `workspace.bounds`, and passed motion-gate (replay items may be `seed pending` during L3c). At exit, cold controller cycle time is measured and every `PROVISIONAL until L3c` value is replaced; safe replay passed on a real L3c log, and incident replay passed on a real incident log or an offline synthetic collision log. No policy or controller took over. |
| L4 | `shadow.jsonl`, MCAP, timing report, recovery rehearsal log | No live-dependent item or motion-gate replay was provisional or `seed pending` at start. Full inference ran, and no policy action reached the robot. Every clamp, rejection, and late tick is logged. |
| L5 | MCAP, command and state JSONL, per-axis audit, stop audit, final-state record, video | No live-dependent item was still provisional at start. The run stayed inside its set chunk or time limit. The stop was confirmed by fresh feedback, and the stop audit passed on every axis. The robot ended in a confirmed hold or park. |

For a rung that does not apply to a file, such as FK for a change with no kinematics, write the reason in the manifest. Do not leave the file out without a reason.

## L4 shadow log

Write one JSON object per tick in `shadow.jsonl`:

| Field | Meaning |
|---|---|
| `tick` | Tick number, with no gaps |
| `t_obs_ns`, `t_infer_ns`, `t_decision_ns` | Host monotonic times for the oldest observation, inference end, and decision |
| `joint_names` | Joint order used by every array in the row |
| `unit` | Unit for each joint |
| `measured` | Measured joint values |
| `proposed` | Policy output after conversion to joint targets, before limits |
| `clamped` | Targets after limits |
| `clamp_reason` | Reason for each axis, or null |
| `rejected` | Reason the whole action was refused, or null |
| `sent` | Always false at L4 |

The report gives the largest difference between `proposed` and `clamped` for each axis, the clamp count for each axis, and the worst axis. Null means no value. Never write zero in place of a missing value.

## L5 audits

The MCAP starts before the first command and ends after the robot stops. It holds commands, measured state, faults, and the camera views in use.

The per-axis audit gives, for each joint, the worst position margin, speed, tracking error, and load the sensors can measure. It names the time of each worst value. A mean across joints does not count.

The stop audit gives the stop command time, the first fresh feedback after it, and, for every axis, the peak displacement after the stop and the time until motion stayed inside its bound. It also gives the skew between command and recording clocks. Each value is compared with its profile bound: `arms[].joints[].post_stop_displacement_max` (or the matching hand or actuator field), `tolerances.stop_audit.settle_time_max`, and `tolerances.stop_audit.timestamp_skew_max`. The audit records pass or fail per axis. An axis over its bound, a missing bound, or missing data fails the audit, and the rung does not pass. The chief keeps the robot in a confirmed hold, tells the operator, and sends the change back to the playbook that owns the stop path.

Keep the operator's name out of the files. Record that the operator was present and at the E-stop.
