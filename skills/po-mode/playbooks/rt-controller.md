### RT controller

**When.** Writing or changing a ros2_control controller, a hardware interface, a streaming loop, or an SDK I/O thread.

**Invariants.**

- The reference obeys the plant: it starts from the applied command and never outruns the profile speed, acceleration, or tracking limits.
- The RT thread never allocates, blocks, or does I/O. Data crosses into it through lock-free buffers, and faults leave it through a preallocated queue.
- Enable, disable, and mode changes are asynchronous and fail closed until fresh, advancing feedback confirms them. A fault holds pose rather than dropping torque on an unsupported arm.

**Verify.** Thresholds come from the station profile.

1. A test caps the simulated arm at `arms[].joints[].speed_max` and the reference stays within `tolerances.tracking_error`; each streaming segment starts at `q_cmd_prev` and lasts between `timing.reference_interval_min` and `timing.reference_interval_max`.
2. The config streams through one continuous trajectory interface, never one action goal per tick, and a streaming soak test shows flat memory.
3. A run shows exactly one SDK I/O thread, monotonic-paced and joined at shutdown; feedback is guarded, sends do not block, and cache age grows when frames stop.
4. Call-order tests show configure clears errors before disable and activate sets command to measured position before enable; withholding advancing frames after disable latches `possibly_enabled` and the next configure refuses.
5. `ps -eo pid,args` shows the SDK loop in a process with no perception or planning.
6. Cold cycle time is measured on fake hardware at L0 and marked `PROVISIONAL until L3c`; the chief writes the real value to `measured.cycle_time_cold` on the L3c path, `timing.cycle_budget` derives from it, and no change enters L4 or L5 while it is provisional.
7. Filter tests use the real period, pass a quaternion hemisphere flip and an out-of-domain inverse-trig argument, and the manager rate `timing.control_rate` is a whole multiple of every filter rate.
8. A still-arm test with injected feedback noise shows zero command motion; IK integrates onto `q_cmd_prev` and reseeds from measured joints only on activate or recovery.
9. Every fault row of step 5 passes, with expected and observed response recorded.
10. Each fault record carries tick and `epoch`, axis ID, expected and actual values with units, state phase, device serial or interface, native status (or `none`), and `file:line`; the update path contains no print, file write, or blocking logger, and filling the queue raises the drop counter while cycle time stays within `timing.cycle_budget`.

**Hard stops.**

- Cold commanded timing is still provisional and the next step is L4 or L5. Ask the chief for the L3c measurement.
- A limit, rate, unit, or brake fact is missing from the profile. Name the vendor document and ask.
- Disable is not confirmed by fresh, advancing frames. Keep `possibly_enabled` latched and treat the arm as powered.
- A fault response would drop torque on a brakeless or unsupported arm. Hold measured pose and fix the response before any live run.

1. **Write the contract.** Joint order, units, limits, rates, `arms[].command_mode`, `arms[].brakeless`, and gravity compensation, each sourced. Done when activation rejects a wrong interface order.
2. **Pass data safely.** Commands enter through a lock-free buffer stamped with `epoch` and sequence. Done when old epochs and backward sequences are rejected and an allocation check on the update path is clean.
3. **Bound every command.** Check finiteness and `dt` before math, clamp position, velocity, and effort, slew-limit, and anti-windup integrated offsets. Done when no test shows a jump at a limit.
4. **Fail closed at the edges.** Ordered startup, confirmed disable, and a stale-command response per mode: position holds, torque ramps down only under separate gravity support, brakeless always holds. Done when Verify 3 and 4 pass and the [physical robot safety rule](../../../rules/postack-physical-robot-safety.md) holds.
5. **Inject faults on fake hardware.** Bad `dt` (NaN, inf, zero, negative, oversized), stale command and feedback, old epoch, backward sequence, failed send, unconfirmed disable. Hazards latch until explicit release; nuisances clamp and log. Done when Verify 9 and 10 pass.
6. **Measure timing.** Cold and warm cycles at each rung, ending with `measured.cycle_time_cold` and `measured.cycle_time_warm` at `status: measured` from L3c. Done when Verify 6 passes.

**Pitfalls.** See [control-and-motion](../references/pitfalls/control-and-motion.md) and [hardware-and-middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** the fault table with a log record per row, queue drop count, cold and warm cycle time (p50, p99, max), evidence paths, and every Hard stop hit or check not run.
