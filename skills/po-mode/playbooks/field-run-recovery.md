### Field run recovery

**When.** L4, L5, every later live run, or a live fault: no motion, noise, a stall, or a gate trip.

**Invariants.**

- Hold until the operator types `release`. SIGINT, SIGTERM, and exit do not drop torque.
- A brakeless or unknown-brake arm holds measured `q` under power. No `disable()` while it is elevated.
- Retreat in small steps on the contact normal from measured joints, fold, then lower. No new IK target.
- Worst axis, with unit, bound, and margin. Curves: [visual-and-timeline-debug](../references/visual-and-timeline-debug.md).

**Verify.** A missing threshold is a Hard stop.

1. **Hold.** Offline or on fake hardware, before L5, an IK-limit failure and a second Ctrl-C hold the pose, ignore SIGINT and SIGTERM, end only on `release`, and do not drop torque. No `disable()` on an elevated brakeless arm. The hold equals measured `q`.
2. **Order and grasp.** Retreat, then fold, then lower, inside `arms[].joints[].margin`. Gaps outside `hands[].grasp_gap.min` or `hands[].grasp_gap.max` are rejected. A gap inside both passes.
3. **Load.** Each axis shows same-window current and position error, or the report fails. Force tares at tick 0, shows `sensors[].force.deadband`, and runs no rise check before `sensors[].force.filter_settle_time_max`. A rise is at least `sensors[].force.rise_min` within `sensors[].force.rise_window_max`, from the start load. Total force or dwell passes. Requiring every finger fails. `hands[].contact_tolerance` is per joint. Name the worst axis, its margin, and peak speed at `sensors[].rate`. A pooled mean fails.
4. **Gates.** Poses outside `workspace.bounds` are rejected, rotations project to SO(3), and library global state is restored after an error. After a grasp, object pose comes from FK. A hazard latches until release. A nuisance clamps and does not drop the hold. An unlatched hazard fails.
5. **Stop and rungs.** Post-stop travel is within `arms[].joints[].post_stop_displacement_max`, `hands[].joints[].post_stop_displacement_max`, and `other_actuators[].joints[].post_stop_displacement_max`. Settle time meets `tolerances.stop_audit.settle_time_max` and skew meets `tolerances.stop_audit.timestamp_skew_max`. A missing bound or sample fails and blocks promotion. Before L5, MCAP and JSONL are both growing, no control process uses `tee`, L4 actuation is zero, and L5 is one chunk or 0.5 s at `arms[].low_speed` in a confirmed hold.

**Hard stops.**

- The operator is not at the E-stop. Hold a live arm.
- No offline or fake-hardware rehearsal on this revision. Do not start L5.
- A forced recovery failure or second Ctrl-C is planned on live hardware. Do not inject it; operator presence does not make it safe.
- A recovery step fails. Hold for `release`. Do not retry, exit, or disable.
- A limit, collision, stale state, or unconfirmed transition latches. Do not loosen it.
- Brake type or the fold path is unknown. Do not lift, turn, or disable.
- The stop audit fails. Return it to [rt-controller](rt-controller.md) or [vendor-driver](vendor-driver.md) before the next L5.

1. Log the stop owner and what a power cut drops. The chief commands. The operator stays at the E-stop.
2. Before L5, rehearse each forced recovery failure and the second Ctrl-C on this revision, offline or on fake hardware only.
3. Write MCAP and one in-process JSONL row per tick (stamps, state, proposed and sent commands, gate, current, fault). No `tee`.
4. Run L4 at zero actuation and log proposed commands against clamped commands.
5. After [motion-gate](motion-gate.md), run L5 folded, one chunk or 0.5 s at `arms[].low_speed`, then hold and close both logs.
6. Confirm the stop, retreat, fold, then lower. Support the arm before typing `release`.
7. Bisect SDK, ROS, then the adapter, one owner per bus, in `station.tmux_session`. `%pane_id` comes from `tmux list-panes -s -t <session> -F '#{pane_id} #{window_name} #{pane_pid} #{pane_current_command}'`. Read `tmux capture-pane -p -t %<id> -S -200`. `<session>:<window>` is not an address. `tmux send-keys -t %<id>` waits for an idle shell or the expected CLI. Keep `tmux attach -t <session>`. Hand the first failing layer to its playbook.

**Pitfalls.** [Control and motion](../references/pitfalls/control-and-motion.md) and [hardware and middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** Rung, MCAP and JSONL paths, worst-axis stop audit, each latched fault, the failing layer and playbook, and what was not tested.
