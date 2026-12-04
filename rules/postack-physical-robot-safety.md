---
name: postack-physical-robot-safety
trigger: model_decision
description: >-
  Mandatory safety rules for physical robots, adapted from the robotics plugin.
  Use when controlling, calibrating, probing, or scripting physical robot arms,
  hands, grippers, lifts, or motor buses. Covers profile-sourced speed limits,
  the emergency-hold fallback for robots with no profile, ramp start points,
  drop-proof homing and teardown, brakeless arms that hold instead of
  disable, failed recovery that holds until release, one owning process per bus,
  and thermal protection. Not for simulation-only or pure software tasks.
metadata:
  upstream: robotics@0.1.13/rules/physical_robot_safety.md
  license: Apache-2.0
---

# Physical robot safety

Adapted from the robotics plugin (Apache 2.0). Changes: renamed and reworded; station profile required for routine motion, and the no-profile speed default narrowed to emergency hold and recovery; ramp start scoped to activation, one-shot motion, and recovery, with streaming continuity from the applied reference; brakeless hold, hold-until-release recovery, fold before lift or turn, contact retreat, subprocess bus isolation, and no tee on control processes added; teardown changed to park first and hold if parking fails; thermal rule kept; pick-and-place cross-reference removed; persistent tmux session rule for live hardware processes added.

Follow these rules whenever you command or script a physical arm, hand, gripper, lift, or motor bus. The operator must be present and at the E-stop for anything that can move.

## Speed limits

- **Routine physical motion needs a sourced station profile** (`.postack/station.yaml`). Use its speeds and limits. With no profile, or with a needed value missing, do not start routine motion: no calibration, no task motion, and no deployment rung. Ask for the profile.
- A spoken or typed speed request never overrides the profile. To change a speed, update the profile value with its source first.
- **Emergency fallback, no profile only:** when an arm is already live and elevated with no profile, the only motion allowed is holding it or moving it to safety under the recovery order below, at no more than 0.50 rad/s per joint (never above 1.00 rad/s). This fallback is not a deployment route, and a speed request cannot raise it. Missing vendor limits still need to be requested.
- Ramp smoothly, with zero speed at both ends (for example, cosine interpolation). Never command one large jump.
- **Where a ramp starts.** On activation, for a one-shot move, and in fault recovery, start from the measured joint positions. During normal streaming control, start each new ramp from the applied reference (`q_cmd_prev`) and integrate onto it, never onto noisy measured joints. This keeps a still arm still. See the [rt-controller](../skills/po-mode/playbooks/rt-controller.md) playbook.

## Hold, then park

- Never drop torque, exit, or call `close()` while an arm is elevated. First park it smoothly from its measured position, using `finally` plus SIGINT and SIGTERM handlers.
- Move in bounded steps, at the profile low speed, or under the emergency fallback above for a robot with no profile. This keeps a speed or step guard from rejecting the recovery move.
- **Brakeless arms hold rather than disable.** Never call `disable()` on one while it is elevated. Hold the measured joint positions under power. If the brake type is unknown, treat the arm as brakeless.
- Do not leave an elevated arm in zero-gravity or pure gravity-compensation mode. It can sag or fall.
- Confirm every stop, enable, and disable with fresh, advancing feedback. If a disable is not confirmed, treat the arm as still enabled and latch the fault.

## Recovery order

Run these steps in order. Do not skip ahead.

1. Stop, and confirm the stop from feedback.
2. If the arm is touching or near something, retreat first. Start at measured joints and take small steps along the contact normal (straight away from the contact). Do not solve a new global IK target, because it can jump to another arm pose. If it is holding an object, release it only when that is safe.
3. Fold the arm to home before you lower or raise a lift, or turn the base.
4. Lower the lift slowly, then park.

**If any step fails, hold until `release`.**

- Hold the arm pose and the lift height under power. Do not retry or exit.
- Ignore SIGINT (Ctrl-C) and SIGTERM. Only the operator typing `release` ends the hold.
- Before typing `release`, the operator supports the arm, because it may fall.
- Software cannot hold through SIGKILL, a crash, or power loss, and an E-stop may remove power. An unbraked arm or lift can drop, so keep people clear and tell the operator before the run.

Keep the arm folded during every later lift, base turn, and transit.

## Control processes and buses

- **Give each CAN or serial bus one long-lived owning process.** Never open the same bus from two processes. Find and stop competing vendor daemons before starting.
- Run the hardware SDK loop in its own subprocess, away from perception, planning, video encoding, and network calls. Those can starve the receive thread and make motors drop offline.
- Short math (under 50 ms) is fine in the control process if it fits the measured cycle budget. Never block there for seconds, including on `input()`. Read the `release` word without blocking the hold loop.
- Do not exit while the arm is elevated and expect the next script to catch it.
- **Run live hardware, controller, and camera processes in the persistent tmux session** named by `station.tmux_session` (default `robot`), one pane per subsystem, so the operator can `tmux attach -t <session>` at any time to watch telemetry and abort directly. Never hide a hardware-owning process in a detached background shell. Record each subsystem's stable id from `tmux list-panes -s -t <session> -F '#{pane_id} #{window_name} #{pane_pid} #{pane_current_command}'`. Read that pane with `tmux capture-pane -p -t %<id> -S -200`, and read `pane_current_command` for the same `%pane_id`. A `<session>:<window>` target follows the split pane the attached operator last focused, so it is not a subsystem address. Any `tmux send-keys -t %<id>` waits until that id's `pane_current_command` is an idle shell or the expected CLI, never a live controller.
- **Never pipe a live control process through `| tee`.** Ctrl-C also kills `tee`, and the next print can abort recovery with `BrokenPipeError`. Write logs to a file from inside the process.

## Thermal protection

- A short grasp is normal. Do not leave a gripper or motor pushing hard against a stop for tens of seconds or longer. One overheated motor can stop a whole bus and drop every joint.
- Watch current and temperature per motor. A long horizontal reach or a small position gap can draw high current with no motion. Once a lift has arrived, hold at its measured height instead of chasing the target.
- If the operator wants a long elevated hold or clamp, explain the thermal and watchdog risk and get confirmation first.
- Near a thermal limit, recover and park while the motors still respond. Do not wait for the fault.
