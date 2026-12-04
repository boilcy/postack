---
name: principle-isolate-processes-by-directory
description: Apply when laying out or changing a Python or ROS 2 robot app with control, inference, perception, or recording. Isolate real-time work in its own OS process and enforce the boundary with a mechanical check.
user-invocable: false
---

# Principle isolate processes by directory

A control tick is missed when a stall, GIL hold, blocking I/O, or crash in a slower neighbor shares its OS process. Isolate only where the fault or real-time domain differs.

- Real-time control and hardware bus I/O stay in their own OS processes, away from ML or VLA inference, heavy perception, video encoding, disk flush, and UI. Non-RT work that does not own an actuator bus may share a process when a stall there cannot break a control deadline.
- Plain Python uses one directory per process (`procs/control/`, `procs/drivers/`, `procs/policy/`, `procs/perception/`, `procs/recorder/`). Share only pure data in `contracts/` (stdlib, `typing`, `numpy`). Enforce with the AST import check, and pass data on non-blocking IPC stamped with monotonic time and a sequence number.
- ROS 2: `package.xml` is a build boundary, not an OS process, and a composable container is one process. Use separate executables for RT control and drivers versus slow work, keep callbacks non-blocking, prefer standard messages (`sensor_msgs`, `geometry_msgs`, `trajectory_msgs`, `control_msgs`, `std_msgs`), and add a pure `*_msgs` package only when those cannot carry the contract. Enforce with a `package.xml` dependency check.
- Prove isolation: stalling policy, perception, or recording leaves control-loop `dt` within the station profile budget.
