---
name: po-robot-arch
description: Control-loop blocking management for plain Python and ROS 2 robot code. Use when laying out processes, composable containers, executors, callback groups, or messages so a stall, GC pause, GIL hold, blocking I/O, or crash cannot delay or drop a control or driver tick.
---

# Control-loop blocking

Every layout choice answers one question: can a stall, a GC pause, a GIL hold, blocking I/O, or a crash in B delay or drop a tick in control or driver loop A? If yes, B does not share A's OS process. If no, do not add a process, a package, or a message type to look tidy.

Sharing a process is a performance choice. Splitting a process is a fault-domain and deadline choice. Extra packages that do not change that answer are waste.

## While you solve

1. **Name the loop that owns the deadline** before moving code. Say which OS process ticks the actuator bus, and which stall in a neighbor would delay that tick.
2. **Pick the smallest split that changes the answer.** A second OS process when the fault or real-time domain differs. A shared process or container when it does not. A standard message before a new `*_msgs` package.
3. **Prove the tick.** Hand the 500 ms stall and the crash kill to [multiprocess-architecture](../po-mode/playbooks/multiprocess-architecture.md). A missing jitter budget stays missing until the station profile supplies `timing.control_loop_jitter_max`.

## Pragmatic laziness

- Isolate across OS processes only where the fault domain or the real-time domain differs. Real-time control and hardware bus I/O stay in their own OS processes, apart from ML or VLA inference, heavy perception, video encoding, disk flush, and UI.
- Sharing a process, or a ROS 2 `ComposableNodeContainer`, is fine for non-RT work that does not own an actuator bus. Camera decode and vision preprocessing on one GPU may share a process when a stall in either cannot break a control deadline.
- In ROS 2, prefer standard messages: `sensor_msgs`, `geometry_msgs`, `trajectory_msgs`, `control_msgs`, and `std_msgs`. Do not create a custom `*_msgs` package out of habit. Add a pure interface package only when those messages cannot carry the contract, for example chunked policy actions with epoch and sequence metadata, or a custom tactile array. Keep that package free of SDK, ML, and runtime dependencies.
- Do not add a tiny helper package when sharing a process or a container cannot block a control loop. Split the OS process when the domains differ. Split the package when the dependency graph would let slow code link into the RT executable.

## Pick a layout

| Choice | Plain Python | ROS 2 |
|---|---|---|
| RT versus slow work | One directory per OS process under `procs/<role>/` | Separate executables, or separate containers, for RT control and drivers versus slow work |
| Shared data | Pure `contracts/` (stdlib, `typing`, `numpy` only) | Standard messages, or one pure `*_msgs` package when those messages cannot carry the contract |
| Control tick | Non-blocking IPC. No ML, video, network, or file write on the control path | `ros2_control` stays RT-clean. Executor callbacks do not block on inference, disk, network, or a future |
| Gate in CI | AST import check on `procs/` and `contracts/` | `package.xml` check: RT packages do not depend on ML, policy, or UI; `*_msgs` does not depend on a runtime package |

A package manifest is not a process. Two nodes in one container still share a crash and, in Python, the GIL.

## Where to read next

Load only the page that matches the stack:

- ROS 2 executors, containers, `ros2_control`, and the `package.xml` DAG check: [ros2-blocking-and-layout.md](references/ros2-blocking-and-layout.md).
- Plain Python AST import boundaries: [process-boundary-check.md](../po-mode/references/process-boundary-check.md). Do not paste a second copy of that verifier here.
- The 500 ms stall-isolation gate and the crash-isolation gate: [multiprocess-architecture.md](../po-mode/playbooks/multiprocess-architecture.md).

Hardware execution still climbs the deploy ladder in [po-mode](../po-mode/SKILL.md). This page does not replace the [rt-controller](../po-mode/playbooks/rt-controller.md) or [vendor-driver](../po-mode/playbooks/vendor-driver.md) checks.
