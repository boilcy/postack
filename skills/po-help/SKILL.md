---
name: po-help
description: Picker for postack. Use when someone asks which playbook, principle, or skill fits a robot situation, or types /po-help. It names the match and the deploy rung, and does no heavy work itself.
---

# po help

Find the user's situation, name the match, and give a short reason. Do not start the work. Do not run hardware commands.

## How to answer

Match a row. If two fit, take live trouble first, else the lower rung. Name the playbook, its rung, and at most two principles or skills. If unclear, ask whether the robot is moving or can move. Tell the user which playbook to open next, or which `po-mode` command to run, and link the [deploy ladder](../po-mode/SKILL.md#deploy-ladder).

If the robot is moving in an unexpected way, say this first: the operator at the E-stop decides whether to press it. Know the brake type before anything cuts power, because an arm with no brakes can fall.

## Pick by situation

| Situation | Go to | Rung |
|---|---|---|
| Station hardware | [transport](references/new-member-onboarding.md#hardware-and-transport), `bringup-preflight` | L3 |
| Calibration scope | [calibration](references/new-member-onboarding.md#calibration-scope), `frames-and-calibration` | L0, L1, L3, L3c |
| Lab tool pointers | [tools](references/new-member-onboarding.md#dev-workflow-and-tools), `bringup-preflight` | L3 |
| Proxy, LAN, DDS, mesh VPN | [po-network](../po-network/SKILL.md), `bringup-preflight` | L3 / dev host |
| Reboot, rewire, or swap | `bringup-preflight` | L3 |
| Wrong camera or SDK down | `bringup-preflight` | L3 |
| Node fails or messages lost | `integration-gate` | L1 |
| Launch, YAML, or SDK version | `integration-gate` | L1 |
| Vendor SDK wrapper | `vendor-driver` | L0, L1 |
| Stop or shutdown fails | `vendor-driver` | L0 |
| Checkpoint or timing | `policy-contract` | L0, timing at L3 |
| Sim vs real | `sim2real-parity` | L2 |
| Sim work before a real run | `postack-sim2real-iteration`, `sim2real-parity` | L2 |
| Camera, mount, or URDF | `frames-and-calibration` | L0, L1, L3, L3c |
| Workspace cal or hand-eye | `postack-workspace-calibration`, `frames-and-calibration` | L3c |
| No recording yet | `sim2real-parity`, `motion-gate` (chief records first) | L3, L3c |
| Path, replay, or obstacle | `motion-gate` | L2, L5 |
| MoveIt, IK, QP, or replay | `po-motion-planning`, `motion-stack-and-ik`, `motion-gate` | L0, L2 |
| Two arms, one model of both | `motion-gate` | L2 |
| Controller or SDK thread | `rt-controller` | L0, cold at L3 |
| IK, TCP, or singularity | `motion-stack-and-ik` | L0, L2 |
| Heartbeat stalls | `multiprocess-architecture` | L0 |
| Laying out a Python or ROS 2 robot codebase, containers, or executors to avoid blocking control loops | [po-robot-arch](../po-robot-arch/SKILL.md), [multiprocess-architecture](../po-mode/playbooks/multiprocess-architecture.md) | L0 |
| Poor VLA, diffusion, or RL | `vla-probing` | L0, L2 |
| Bad log or swallowed exception | `principle-logs-carry-origin-and-device` | task rung |
| Glove, VR, or retarget | `teleop-retarget` | L0 |
| Collecting teleop data or checking a dataset before training | [data-collection-gate](../po-mode/playbooks/data-collection-gate.md) | L0, capture with the chief |
| Debugging spatial misses, lag, or jitter from logs | [visual-and-timeline-debug](../po-mode/references/visual-and-timeline-debug.md), then the owning playbook | task rung |
| Noise, stall, or safety stop | `field-run-recovery` | L4 or L5 |
| First live run or recovery | `field-run-recovery` | L4, L5 |
| Report load, error, or calibration | `po-mode` (no pooled mean) | any |
| Staged code, check video | `postack-iteration` | task rung |
| MuJoCo Python | `postack-mujoco-python` | none |
| MjSpec edit | `postack-mujoco-spec-editing`, `sim2real-parity` | L2 |
| Hook or station profile | `setup-postack` | none |
| End of session: reflect and file learnings to postack | [po-jiayou](../po-jiayou/SKILL.md) | none |
| Documents only | no playbook | none |

L3 to L5 and L3c stay with the chief and the operator after lower rungs pass. A rung is not clearance to move.

## Out of scope

MuJoCo vs MJWarp or MJX: [`mujoco-parity`](https://github.com/google-deepmind/mujoco/tree/main/doc/skills/parity). Do not replace `sim2real-parity`.

## Playbooks

[bringup-preflight](../po-mode/playbooks/bringup-preflight.md), [integration-gate](../po-mode/playbooks/integration-gate.md), [vendor-driver](../po-mode/playbooks/vendor-driver.md), [policy-contract](../po-mode/playbooks/policy-contract.md), [sim2real-parity](../po-mode/playbooks/sim2real-parity.md), [frames-and-calibration](../po-mode/playbooks/frames-and-calibration.md), [motion-gate](../po-mode/playbooks/motion-gate.md), [rt-controller](../po-mode/playbooks/rt-controller.md), [teleop-retarget](../po-mode/playbooks/teleop-retarget.md), [data-collection-gate](../po-mode/playbooks/data-collection-gate.md), [motion-stack-and-ik](../po-mode/playbooks/motion-stack-and-ik.md), [multiprocess-architecture](../po-mode/playbooks/multiprocess-architecture.md), [vla-probing](../po-mode/playbooks/vla-probing.md), [field-run-recovery](../po-mode/playbooks/field-run-recovery.md).

## Principles

| Principle | Apply when |
|---|---|
| [principle-fakes-lie-until-checked-against-real](../principle-fakes-lie-until-checked-against-real/SKILL.md) | writing or trusting a test double for a vendor binary, a DDS graph, or a device |
| [principle-no-invented-hardware-specs](../principle-no-invented-hardware-specs/SKILL.md) | a limit, unit, geometry, inertia, mount, or polarity is needed and not in hand |
| [principle-explicit-frames-and-units](../principle-explicit-frames-and-units/SKILL.md) | any transform, quaternion, joint vector, or unit crosses a boundary |
| [principle-layer-the-motion-stack](../principle-layer-the-motion-stack/SKILL.md) | writing or changing planning, IK, retiming, or trajectory replay |
| [principle-isolate-processes-by-directory](../principle-isolate-processes-by-directory/SKILL.md) | laying out a Python or ROS 2 app with control, inference, perception, or recording |
| [principle-logs-carry-origin-and-device](../principle-logs-carry-origin-and-device/SKILL.md) | writing or changing code that logs a driver, controller, bringup, or app failure |

## Skills

[po-robot-arch](../po-robot-arch/SKILL.md), [po-motion-planning](../po-motion-planning/SKILL.md), [po-network](../po-network/SKILL.md), [po-jiayou](../po-jiayou/SKILL.md), [postack-iteration](../postack-iteration/SKILL.md), [postack-sim2real-iteration](../postack-sim2real-iteration/SKILL.md), [postack-workspace-calibration](../postack-workspace-calibration/SKILL.md), [postack-mujoco-python](../postack-mujoco-python/SKILL.md), [postack-mujoco-spec-editing](../postack-mujoco-spec-editing/SKILL.md).
