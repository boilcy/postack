---
name: principle-logs-carry-origin-and-device
description: Apply when writing or changing a driver, controller, bringup script, or policy server that logs an error, warning, or state transition. Every diagnostic log carries native device status, code origin, and runtime context without blocking the real-time loop.
user-invocable: false
---

# Principle logs carry origin and device

A bare message like `"connect failed"` or `"timeout"` leaves the operator guessing across terminals and hardware buses. Every failure log must name what broke, where in code it ran, and which physical device failed.

- Carry native device and SDK status on every error, warning, and state transition: raw error code (or explicit `none`), native SDK message, and device serial, port, or interface.
- Carry code origin on every record: module, function, `file:line`, and current state phase or preflight step, so one line points to the exact call site.
- Carry runtime context: joint or axis ID, expected versus actual value with units, monotonic timestamp, and tick or control `epoch`.
- Never swallow an error (`except Exception: pass`, empty `catch`, `|| true`, `2>/dev/null`) and never emit a bare string with no device or origin.
- Inside real-time control loops, write fixed-size records to a non-blocking or ring-buffered logger drained off the RT thread with a drop counter; never call synchronous `print`, blocking disk I/O, or `| tee`.
- Verify failure logging with fault-injection tests and a static check over catch blocks so empty handlers cannot return.
