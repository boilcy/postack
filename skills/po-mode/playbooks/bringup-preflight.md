### Bringup preflight

**When.** Before the first process that opens a hardware transport: start of day, after a reboot, a rewiring, or a device swap.

**Invariants.**

- Check bottom up: link, transport, identity and ownership, then SDK. A protocol error above a dead link is noise.
- Bind every device by identity (serial, stable path), never by enumeration order; fix a moved cable in the station profile, never in mappings.
- Each long-lived process gets its own tmux pane, addressed by `%pane_id`, and its own log file.

**Verify.** Expected values come from `.postack/station.yaml`. V1 to V7 pass before any process opens a transport.

- V1. `ping -c 3 <endpoint>` gets replies from every endpoint in `network.endpoints`; a silent one is reported as unreachable before any SDK error is read.
- V2. `ip -details link show dev <iface>` shows the `UP` flag for every entry in `network.can_interfaces`.
- V3. `pgrep -af <daemon>` finds no process for each `processes.exclusive_daemons` entry, and `fuser -v <node>` shows no unplanned owner.
- V4. Each device's launch serial matches the serial it reports and the serial in its calibration file; `git diff` shows cable moves fixed only in the station profile.
- V5. `ip -br addr`, `ip route`, and `ip neigh` on robot NICs show only `network.subnets`, paired with a cabling record or an identity read from each endpoint that matches the profile.
- V6. For each `devices.nodes[].path`, `test -r` and `test -w` pass as the run user, `id -nG` lists `station.run_user_group`, `udevadm verify` passes on `devices.udev_rules.path`, and the package manager names `devices.udev_rules.package` as its owner.
- V7. The session `station.tmux_session` exists with one pane per `processes.launch_order` entry, each recorded by `%pane_id` from `tmux list-panes -s`, read back with `tmux capture-pane -p -t %<id>`, and no run command contains `| tee`.
- V8. With drives off, `chrt -p <tid>` and `taskset -pc <tid>` on the RT thread show `SCHED_FIFO`, `processes.control_thread.priority`, and `processes.control_thread.cores`.
- V9. A dry run against a profile copy naming one absent interface writes one failure record with step, device path, serial, native exit code, code origin, and monotonic time, touching no device; no preflight script contains `|| true` or an empty `except`.

**Hard stops.**

- The profile lacks a needed value, or a profile device is missing. Stop and name it.
- An unknown host or subnet is reachable on a robot NIC. Open nothing; ask the operator to check cabling.
- Two devices claim one serial, or a serial differs from its calibration. Never copy calibration across.
- An exclusive daemon needs sudo to stop, or its owner is unknown. Ask the operator.
- The arm reports an error. Ask before clearing it, and never send disable to probe: a brakeless arm can fall.

1. **Pin the run.** Log `git rev-parse HEAD`, profile revision, and tmux session. Done when all three are logged.
2. **Network before SDK.** Run V1 and V5. Done when every endpoint has a result and every subnet is known.
3. **Bring up the bus.** Match each USB adapter to `network.can_interfaces[].usb_alias`, run the station's documented bring-up commands (through the operator for sudo), and confirm kernel support on embedded boards. Done when V2 passes.
4. **One owner per device.** Run V3; ask before closing a tool a person may be using. Done when no unplanned owner remains.
5. **Permissions.** Run V6. Rules come from a system package, never a wheel; the operator reloads udev and replugs. Done when V6 passes.
6. **Identity.** Run V4. Done when every serial agrees in all three places.
7. **Stage the run.** Create one pane per subsystem; log the `%pane_id` table and the attach and stop commands. Done when V7 passes.
8. **Read the control thread.** The chief starts the control node in observe mode with drives off and the operator at the E-stop; read fresh arm state, then run V8. Done when V8 has output from this process.
9. **Record.** Save outputs and run V9; a reboot, replug, or rewire makes affected rows stale. Done when every V item has pass or fail with output.

**Pitfalls.** See [hardware-and-middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** device table (reachable, transport up, serial match, owner), V1 to V9 pass or fail with output paths, RT thread policy and cores, the tmux attach and stop commands, and every Hard stop hit.
