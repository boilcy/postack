---
name: po-mode
description: Router for agent work that touches physical robots. Use when a task will command, configure, calibrate, deploy to, or debug a physical robot, a robot driver, a ros2_control controller, a policy server, or a sim used to sign off a real deployment. It picks the deploy rung, the gate playbook, the principles, and the agent role.
---

# po mode

Robot work fails in ways unit tests do not see: a fake that disagrees with the vendor binary, a frame named one way and defined the other, a stop that never reached the motors. The four laws below are the worldview; the playbooks apply them to one kind of work each, and `references/pitfalls/` lists the recurring failure modes that broke them on real stations. Bundled files live next to this one, so resolve every relative path from this file's folder.

## Four meta-level laws

1. **Truth surfaces do not transfer automatically.** Math and contracts (L0), real binaries and middleware (L1), simulation (L2), and physical hardware (L3 to L5) disagree. A pass on a lower rung is never proof on a higher one. Bridge every boundary with an explicit test: a real-binary ABI test, a pure-physics replay, a 2x2 ablation, a zero-motion overlay, a shadow run.
2. **Conserve boundaries.** Fix every defect at the lowest layer whose contract broke: OS process boundary, transport, vendor driver or SDK, RT controller, six-layer motion stack, teleop or policy, app and data. Never patch an upstream bug downstream, and never leak raw bus ticks, implicit frames, or blocking ML or I/O across a boundary.
3. **Respect mass, time, and fail-closed asymmetry.** Crashing or exiting is not safe on a robot. Signals age, clocks drift, cold start exceeds steady-state timing, and reference commands must obey plant physics. Actuator state transitions are asynchronous and fail closed until fresh, advancing feedback confirms them; never mark a command, enable, disable, stop, or mode switch done before the device confirms it.
4. **Match evidence to the failure dimension and bisect before tuning.** Spatial bugs need overlays or 3D frames and timing and control bugs need aligned curves on one clock, never `print` dumps ([visual-and-timeline-debug](references/visual-and-timeline-debug.md)); policy failures need ablations or probes before retraining; driver failures need native error codes and code origin. Report the worst single axis with units, bound, and margin, never a pooled mean, and bisect layers before tuning gains or weights.

## Platform adaptation

These skills use Claude Code tool names (`Skill`, `Agent`, `AskUserQuestion`). On Claude Code they work as written. On Antigravity, resolve them through [`references/agy-tools.md`](references/agy-tools.md). On Codex, resolve them through [`references/codex-tools.md`](references/codex-tools.md).

## Non-negotiables

- Read [`../../rules/postack-physical-robot-safety.md`](../../rules/postack-physical-robot-safety.md) in full before any step that can move hardware. Antigravity loads it as a plugin rule. Claude Code and Codex load it only through this link.
- A command that can move hardware (rungs L3 to L5, including L3c) runs from the chief session with the operator present and at the E-stop. It is never delegated to a worker or subagent.
- Long-lived and hardware-touching processes (drivers, controllers, teleop, policy servers, recorders) run inside the persistent tmux session named by `station.tmux_session` (default `robot`), never hidden in an agent-private background process; print `tmux attach -t <session>` so the operator keeps live visibility and direct `q` + Enter or Ctrl-C control. Give each subsystem its own pane and record that pane's stable id from `tmux list-panes -s -t <session> -F '#{pane_id} #{window_name} #{pane_pid} #{pane_current_command}'`. Read scrollback with `tmux capture-pane -p -t %<id> -S -200` and read `pane_current_command` for that same `%pane_id`. A `<session>:<window>` target is whichever split pane the attached operator last focused, so it is not a subsystem address. Before any `tmux send-keys -t %<id>`, that id's `pane_current_command` must be an idle shell or the expected CLI. Hardware-moving commands still run only through the chief with operator confirmation.
- Never skip a rung. A change climbs one rung at a time from the lowest rung whose inputs it touched, with each rung's evidence on disk.
- Never invent a hardware spec: limits, units, geometry, inertia, mount, polarity. Stop, name the missing vendor document, and ask. A number from a past failure is evidence from one station, never a default.
- The station profile (`.postack/station.yaml` in the team repo) is the only source of station thresholds. Routine physical motion needs it. If a playbook needs a value the profile lacks, stop and ask for it. A spoken speed request does not change a limit until the profile is updated with a source.
- Commit before L3, before L3c, and before L5, so every live run maps to one revision.
- Starting any agent: the first line of its kickoff is `Read <path>/worker.md before anything else.`, with `<path>` the absolute path of this skill's folder.
- Planner, IK, or replay work keeps the motion-stack layers separate ([motion-stack-and-ik](playbooks/motion-stack-and-ik.md)). A Python or ROS 2 app that mixes control with inference, perception, or recording keeps slow work off the control process ([po-robot-arch](../po-robot-arch/SKILL.md), [multiprocess-architecture](playbooks/multiprocess-architecture.md)). A learned policy that underperforms is probed with [vla-probing](playbooks/vla-probing.md) before any retraining.
- Every driver, controller, bringup, or app edit logs failures with the native SDK or device code, device serial or interface, code origin (`file:line` and function), state phase, and a monotonic tick or epoch. No exception is swallowed, and the RT thread never blocks on a log write. See `principle-logs-carry-origin-and-device`.
- Anchor sim and bench thresholds, heights, tares, skews, and budgets to station measurements without relaxing vendor physical limits.
- Latch physical hazards until an explicit operator `release` (clamp and log nuisances), and keep one process and one lease per bus or actuator.
- The author of a change never audits it. Review goes to the adversarial-review role in [`references/routing.md`](references/routing.md), which reports evidenced findings read-only while the chief filters noise.

## Deploy ladder

One ladder. Playbooks gate its rungs and never restate it.

| Rung | Name | Gate playbooks | Actuation |
|---|---|---|---|
| L0 | Offline contract | policy-contract, frames-and-calibration (FK and Jacobian from recorded tables), rt-controller and vendor-driver tests, multiprocess-architecture (import boundaries), motion-stack-and-ik (offline IK and retiming tests) | none, no vendor SDK import (`--dryrun`); recorded vectors only |
| L1 | Integration | integration-gate, vendor-driver (loader and ABI), frames-and-calibration (vendor SDK FK) | fake hardware on an isolated domain; SDK loaded, no connection |
| L2 | Sim and replay parity | sim2real-parity, motion-gate (offline), motion-stack-and-ik (sim replay), vla-probing (offline probes and sim rollouts) | sim only |
| L3 | Read-only live | bringup-preflight, frames-and-calibration (overlay), policy-contract and rt-controller (station timing) | zero; observe mode |
| L3c | Commissioning and calibration | frames-and-calibration (capture), postack-workspace-calibration, first real recordings for sim2real-parity and motion-gate | bounded low-speed motion, chief only, operator at E-stop |
| L4 | Shadow | field-run-recovery (armed) | zero; full inference; proposed vs clamped logged |
| L5 | Bounded takeover | field-run-recovery, motion-gate (live) | one chunk or 0.5 s at the profile low speed, operator at E-stop, MCAP recording |

Each rung leaves the evidence listed in [`references/ladder-evidence.md`](references/ladder-evidence.md). A rung passes only when every Verify predicate of its gate playbooks holds on this revision, except an item the next two paragraphs leave explicitly marked `PROVISIONAL until L3c` or `seed pending`; each of those must be resolved at the rung named there. A rung that fails sends the change back to the rung that owns the failing quantity, not to the start.

**L0 versus L1.** L0 imports no vendor SDK. It checks contracts against recorded vectors: golden policy vectors, a recorded vendor FK table, and station timing. A station timing value that has not been measured on this station yet is marked in the L0 report as `PROVISIONAL until L3` (sensor and camera timing) or `PROVISIONAL until L3c` (actuation and controller timing). Anything that loads the vendor SDK (FK from the SDK, the loader and ABI checks) belongs to L1, even with no connection.

**Live-dependent predicates.** Sensor and camera timing (policy-contract clock offset, capture delay, pair skew) is measured at L3 through the read-only path; a `PROVISIONAL until L3` value never passes L3. Actuation and controller timing that read-only mode cannot exercise, including cold controller cycle time under command (rt-controller), stays explicitly marked `PROVISIONAL until L3c` through L3, is measured by the chief on the L3c path, and must have `status: measured` before L4. No change enters L4 or L5 while any live-dependent predicate lacks a measured value from this station, and L5 rechecks both on its first chunk.

**L3c commissioning.** Moving calibration is never zero-motion L3. Physical probing, hover nudges, direct calibration capture, and the first real recordings on a new station (the replay seed for motion-gate and sim2real-parity) run on the L3c sub-path. L3c applies when a playbook needs moving capture or a timing item is `PROVISIONAL until L3c`; otherwise L3 goes straight to L4. L3c rules:

- It starts only after L3 read-only preflight passes on this revision, and only from the chief session with the operator at the E-stop.
- Every move is a proposed plan, never sent right away. It starts at measured joints, stays at or below the profile `low_speed`, steps no more than `smallest_jog`, and stays inside `workspace.bounds`.
- It passes motion-gate first. On a station with no real logs yet, only motion-gate Verify 2 is recorded as `seed pending`, and the L3c limits above stand in for it; every other motion-gate item, joint limits and margins included, still passes. Before L4, Verify 2 has both replay verdicts: a real safe log recorded at L3c judged collision-free, and a real incident log or, when the station has none, a synthetic collision trajectory replayed offline judged a collision. Never collide the robot to make one.
- No policy or controller takeover happens in L3c. Evidence goes in `runs/<date>-<short-commit>/L3c/`.

To place a task: find the lowest rung whose inputs the change touched; rungs below it keep their evidence from this revision. A pure doc change needs no rung. A new checkpoint on a known station starts at L0. A rewired station with unchanged code starts at L3 with bringup-preflight, since only the station inputs changed.

## Playbooks

Read the playbook in full before acting on it. Each one is meta-level and has this order: a `###` title, **When.**, optional **Invariants.**, **Verify.**, **Hard stops.**, the numbered steps, **Pitfalls.** (a one-line pointer to its domain sheet in `references/pitfalls/`), and **Reply:**. Track its steps verbatim in the session's todo list and mark each skip with a reason.

| Pitfall sheet | Domain |
|---|---|
| [hardware-and-middleware](references/pitfalls/hardware-and-middleware.md) | real binaries, transport, buses, devices, drivers, process layout |
| [control-and-motion](references/pitfalls/control-and-motion.md) | reference shaping, IK, rotations, retiming, dual-arm planning, frames and mounts |
| [sim2real-and-policy](references/pitfalls/sim2real-and-policy.md) | sim parity, action and normalizer contracts, timing skew, datasets, policy probing |

| Playbook | When |
|---|---|
| [bringup-preflight](playbooks/bringup-preflight.md) | Before the first process that opens a hardware transport: start of day, after a reboot, rewiring, or device swap. |
| [integration-gate](playbooks/integration-gate.md) | Before L3 on any change to a driver, ROS 2 wrapper, launch file, shipped YAML, or vendor SDK version. |
| [vendor-driver](playbooks/vendor-driver.md) | Writing or changing a wrapper around a vendor SDK, or packaging it for robot PCs. |
| [policy-contract](playbooks/policy-contract.md) | Wiring a policy checkpoint to a robot or sim adapter, or changing its action, observation, normalizer, or timing. |
| [sim2real-parity](playbooks/sim2real-parity.md) | A sim result will justify a real run, or a real run disagrees with sim. |
| [frames-and-calibration](playbooks/frames-and-calibration.md) | A new robot, URDF, mount, camera, or end effector; a camera or mount was touched; a spatial miss above tolerance. |
| [motion-gate](playbooks/motion-gate.md) | Before executing a planned or replayed trajectory, a new task layout, or a new obstacle on real hardware. |
| [rt-controller](playbooks/rt-controller.md) | Writing or changing a ros2_control controller, hardware interface, streaming loop, or SDK I/O thread. |
| [teleop-retarget](playbooks/teleop-retarget.md) | Building or changing teleoperation (glove, VR, leader arm) or hand retargeting. |
| [data-collection-gate](playbooks/data-collection-gate.md) | Before a teleop recording session, and before a recorded dataset goes to training. |
| [motion-stack-and-ik](playbooks/motion-stack-and-ik.md) | Writing or changing a planner, IK solver, retimer, or a replay of recorded TCP poses. |
| [multiprocess-architecture](playbooks/multiprocess-architecture.md) | Laying out or changing a Python or ROS 2 app that runs control or drivers with inference, perception, recording, or a UI. |
| [vla-probing](playbooks/vla-probing.md) | A learned policy underperforms in rollouts, before retraining or head tuning. |
| [field-run-recovery](playbooks/field-run-recovery.md) | Rungs L4 and L5, every live run after them, and any live misbehavior: no motion, noise, a stall, a gate trip. |

When two playbooks apply, run them in ladder order. Live misbehavior always goes to field-run-recovery first, which bisects and then hands off to the owning playbook.

### Project playbooks

A team repo can add playbooks in `.agents/playbooks/*.md` (or `~/.agents/playbooks/*.md` for one person). Each has `when:` frontmatter, and may set `extends: <bundled-playbook>` to change a bundled one with `**After "<anchor>"**`, `**Before "<anchor>"**`, `**Replace "<anchor>"**`, or `**In "<anchor>"**` blocks. The anchor quotes bundled text exactly. Check them with `node scripts/check-playbooks.mjs` from this folder. A project playbook can tighten a gate. It cannot remove a Hard stop.

## Principles

Read the leaf skill in full for any principle you apply, and name it in the reply next to the choice it changed.

| Principle | Apply when |
|---|---|
| [principle-fakes-lie-until-checked-against-real](../principle-fakes-lie-until-checked-against-real/SKILL.md) | writing or trusting a test double for a vendor binary, a DDS graph, or a device |
| [principle-no-invented-hardware-specs](../principle-no-invented-hardware-specs/SKILL.md) | a limit, unit, geometry, inertia, mount, or polarity is needed and not in hand |
| [principle-explicit-frames-and-units](../principle-explicit-frames-and-units/SKILL.md) | any transform, quaternion, joint vector, or unit crosses a boundary |
| [principle-layer-the-motion-stack](../principle-layer-the-motion-stack/SKILL.md) | writing or changing planning, IK, retiming, or trajectory replay |
| [principle-isolate-processes-by-directory](../principle-isolate-processes-by-directory/SKILL.md) | laying out a Python or ROS 2 app with control, inference, perception, or recording |
| [principle-logs-carry-origin-and-device](../principle-logs-carry-origin-and-device/SKILL.md) | writing or changing code that logs a driver, controller, bringup, or app failure |

## Skills

`po-motion-planning`, `po-robot-arch`, `po-network`, and `po-jiayou` are original MIT-licensed work. The `postack-*` skills are vendored from the robotics plugin under Apache 2.0, renamed with a `postack-` prefix so they coexist with an installed copy. Attribution is in [`references/licenses/NOTICE.md`](references/licenses/NOTICE.md).

| Skill | Use for |
|---|---|
| [po-motion-planning](../po-motion-planning/SKILL.md) | six-layer motion stack design, MoveIt vs modular libraries, differential IK from SVD to QP, and real-robot trajectory triage; hardware gates stay in motion-stack-and-ik and motion-gate |
| [po-robot-arch](../po-robot-arch/SKILL.md) | control-loop blocking for plain Python and ROS 2: process and container layout, executors, standard messages, and dependency checks; the stall gate stays in multiprocess-architecture |
| [po-network](../po-network/SKILL.md) | layered robotics networking diagnosis with solve-and-explain repair: desktop Codex proxy vs Clash TUN, multi-NIC robot Ethernet, ROS 2 DDS and Docker, UDP drops, clocks, SSH tunnels, and mesh VPNs |
| [po-jiayou](../po-jiayou/SKILL.md) | end-of-session reflection with no prompt needed: triage friction into meta, task, and device levels, then open a validated PR or Issue to postack |
| [postack-iteration](../postack-iteration/SKILL.md) | staged execution of a robot task, one script per stage, with rollout video review |
| [postack-sim2real-iteration](../postack-sim2real-iteration/SKILL.md) | simulator-agnostic controller iteration (MuJoCo, Isaac, Genesis, Sapien, Newton, Gazebo, or custom) with goal audits, deterministic forks, and paired same-seed comparison |
| [postack-workspace-calibration](../postack-workspace-calibration/SKILL.md) | the lazy single-camera workspace calibration cache; per-arm hand-eye stays in frames-and-calibration |
| [postack-mujoco-python](../postack-mujoco-python/SKILL.md) | MuJoCo Python simulation, stepping, state access, batching, and sensors |
| [postack-mujoco-spec-editing](../postack-mujoco-spec-editing/SKILL.md) | authoring and editing MuJoCo models with MjSpec |

[po-help](../po-help/SKILL.md) picks a playbook or skill for a situation. [setup-postack](../setup-postack/SKILL.md) writes the per-runtime sheet: hook on or off, and routing overrides.

## Agent routing

Roles and their default runtimes live in [`references/routing.md`](references/routing.md), mirrored in the plugin's `models.json`. In short: Antigravity holds the chief role and blind video review, Claude authors and reflects, Codex runs adversarial review (read-only issue discovery; chief filters noise). The sheet can override any row. Hardware-touching commands stay with the chief.

Hand a worker the goal, the rung, the playbook path, and the files it owns. Give a reviewer the artifact, never the author's conclusion. The blind video reviewer gets only frames or video.

## Reply

- Open with the rung the work reached and the next rung, in one line.
- Name each playbook run, with its Verify predicates as a pass or fail table. A predicate without a command, measured value, or artifact path is not a pass.
- Report numbers with units and the worst axis, never a pooled mean.
- List evidence paths (logs, MCAP, JSONL, images) so a person can check them.
- Name every Hard stop hit and what you did: hold, park, or ask the operator.
- A new failure mode that no pitfall sheet covers goes to the chief as a proposed pitfall, with the number that shows it.
