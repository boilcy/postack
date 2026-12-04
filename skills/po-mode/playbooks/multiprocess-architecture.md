### Multiprocess architecture

**When.** Laying out or changing a Python or ROS 2 robot app that runs control or hardware drivers alongside inference, perception, recording, or a UI.

**Invariants.**

- Separate OS processes where the fault or real-time domain differs. Plain Python uses one directory per process. ROS 2 uses a separate executable or container for RT control and drivers versus slow work. A prose-only boundary does not hold.
- One shared process or composable container is allowed only for non-RT work that does not own an actuator bus, and only when a stall there cannot miss a control deadline.
- Neighbors share pure data over non-blocking IPC or standard ROS 2 messages. The control loop never waits on a slower neighbor. A stalled or dead upstream worker degrades to a safe hold, never a missed heartbeat.

**Verify.** Each item names a command, a measured value, or an artifact path. Budgets come from `.postack/station.yaml`.

1. A checked-in process map lists each OS process (a Python directory under `procs/`, or a ROS 2 executable or container), its entrypoint, owned devices or channels, and the rate and budget from `timing.control_rate` and `timing.cycle_budget`, and it matches the launch commands.
2. The boundary check exits 0 in CI, and a seeded violation exits non-zero. Python: the AST verifier in [process-boundary-check](../references/process-boundary-check.md), with `import torch` in `procs/control/` printing `BOUNDARY_ERROR`. ROS 2: the `package.xml` DAG check in [ros2-blocking-and-layout](../../po-robot-arch/references/ros2-blocking-and-layout.md), with an RT package depending on a policy package printing `DAG_ERROR`.
3. Shared contracts stay pure. Python `contracts/` imports only stdlib data modules, `typing`, and `numpy`, with zero SDK, ML, network, or file I/O imports. ROS 2 uses standard messages unless a pure `*_msgs` package is required, and that package has zero runtime or SDK dependencies.
4. Every consumer drains IPC or callbacks without blocking the control tick. Each message carries a monotonic timestamp and a sequence, and tests show missing, stale, and backward messages rejected while control holds a safe state.
5. A 500 ms stall injected into each non-RT process in turn (policy, perception, recorder) keeps control-loop p99 and max `dt` jitter within `timing.control_loop_jitter_max`.
6. No launch command contains `| tee`. Each process opens its own log and handles `SIGTERM` and `SIGINT`, and killing each non-RT worker mid-run leaves control and drivers alive with no dropped heartbeat.

**Hard stops.**

- The profile lacks `timing.control_rate`, `timing.cycle_budget`, or `timing.control_loop_jitter_max`. Ask; never derive a budget from a laptop run.
- Control `dt` exceeds the budget during a stall test. Find the shared lock, blocking wait, blocking callback, or hidden import before any live run.
- The seeded violation exits 0. The gate is broken; fix the verifier before merging process code.
- A vendor callback of unknown duration, or a blocking executor call, runs on the control or driver path. Measure it and move it off that path before connecting control.

1. **Split by domain.** Follow [principle-isolate-processes-by-directory](../../principle-isolate-processes-by-directory/SKILL.md) and [po-robot-arch](../../po-robot-arch/SKILL.md). Python keeps `procs/control/` and `procs/drivers/` apart from policy, perception, recording, and UI. ROS 2 keeps RT control and drivers in their own OS process or container, and uses standard messages before any custom `*_msgs` package. Done when Verify 1 passes.
2. **Keep contracts pure.** Python payloads live in `contracts/`. ROS 2 payloads use `sensor_msgs`, `geometry_msgs`, `trajectory_msgs`, `control_msgs`, or `std_msgs` unless those cannot carry the contract. Done when Verify 3 passes.
3. **Enforce boundaries mechanically.** Wire the Python AST verifier or the ROS 2 `package.xml` DAG check into CI and run the seeded violation. Done when Verify 2 passes.
4. **Keep the control tick non-blocking.** Latest-wins shared memory, a bounded queue, or a latest-wins subscription. Never block a control callback on inference, disk, network, or a future. Done when Verify 4 passes.
5. **Prove stall isolation.** On fake hardware (L1) or sim (L2), inject the 500 ms stall into each non-RT process in turn while logging control `dt`. Done when Verify 5 passes with saved statistics.
6. **Prove crash isolation.** Kill each non-RT worker mid-run and log crashes per [principle-logs-carry-origin-and-device](../../principle-logs-carry-origin-and-device/SKILL.md). Done when Verify 6 passes.

**Pitfalls.** See [hardware-and-middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** the process map, Verify 1 to 6 pass or fail with commands and paths, the seeded `BOUNDARY_ERROR` or `DAG_ERROR` output, control `dt` (p50, p99, max with units) under each stall, kill-test results, and every Hard stop hit.
