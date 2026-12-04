### Vendor driver

**When.** Writing or changing a wrapper around a vendor SDK, or packaging it for robot PCs.

**Invariants.**

- Requested state is not confirmed state. A transition is done only when the device proves it; a failed stop leaves the driver possibly enabled.
- The driver is the only place bus units exist. Its public API speaks canonical units with sourced scale, range, and polarity.

**Verify.** V10 loads the SDK without connecting (L1). V14 moves joints: the chief runs it at L3c with the operator at the E-stop. The rest run at L0 with fakes.

- V1. `diff -r <vendor-archive> <vendored-dir>` prints nothing; the archive SHA-256 is recorded and every local fix lives in `patches/`.
- V2. After an injected stop failure, state is not stopped and a retry sends the vendor stop again.
- V3. After stop and reconnect, recorded calls show enable or torque restored before any motion command, with a fake that keeps device state across reconnect.
- V4. With two sessions on a shared manager, a failed connect on one leaves the other connected and answering.
- V5. A process-wide claim is taken before the first SDK call; a second connect fails without touching the live session, and every error path releases the claim.
- V6. Teardown stops activity, then the master, then frees the device; an injected failure in any step still runs the later safe steps and reports the first error. If a thread stop or join fails, native memory is kept, not freed, and the driver latches a fault; memory is freed only after thread exit is confirmed.
- V7. With a device callback active, teardown stops callbacks before native disconnect and ends within the test timeout.
- V8. A test asserts SDK startup options are passed explicitly and loggers register before RT work starts.
- V9. Every shipped ELF needs GLIBC and GLIBCXX no newer than `station.robot_os` provides, and any RPATH is relative to `$ORIGIN`.
- V10. A load smoke test passes in a container of `station.robot_os` on `station.robot_arch`, through the driver's own loader, with and without `LD_BIND_NOW=1`.
- V11. A rejected calibration or config load is logged once and never retried; the test counts one load call.
- V12. Each injected failure yields one log record with native code (or `none`), device serial or interface, `file:line` and function, state phase, and monotonic time; an AST check finds no handler that swallows an error, and RT callbacks only enqueue to a bounded queue with a drop counter.
- V13. A sourced unit table gives, per joint, canonical unit, bus unit, scale, offset, range, and positive direction; offline conversion of both range ends and the midpoint matches expected bus values exactly, out-of-range input is rejected, and no public method accepts or returns raw bus ticks.
- V14. Per joint, a single jog of `arms[].smallest_jog` has a saved command, bus frame, feedback, and video that agree on direction, and the result matches `hands[].polarity` for each hand.

**Hard stops.**

- A limit, unit, geometry, polarity, or inertia has no vendor source. Name the document and ask ([principle-no-invented-hardware-specs](../../principle-no-invented-hardware-specs/SKILL.md)).
- The real effect of stop or disconnect on torque is unknown. Ask for the manual; never guess it in the fake.
- V13 or V14 has not passed on this station. Keep every downstream consumer disabled and hold joint commands.
- Stop cannot be confirmed. Treat the device as possibly enabled, hold if supported, and tell the operator.

1. **Vendor the source.** Copy the unpacked archive unedited; fixes go in `patches/`. Done when V1 passes.
2. **Write the state table.** Per call: allowed start states, vendor call, proof of success, failure state, each with a source. Done when no row is unsourced.
3. **Build an honest fake.** It keeps device state and shared sessions across reconnects as the device does. Done when marking stopped early fails a test.
4. **Own the session and teardown.** One claim under one lock with an owner token; ordered teardown that collects errors and never frees native memory under a live SDK thread; deadlock tests in a child process. Done when V2 to V7 pass.
5. **Fix startup and load handling.** Pass options explicitly, register loggers first, map rejected loads to a named degraded state. Done when V8 and V11 pass.
6. **Log with origin and device.** Route every SDK error through one helper with the V12 fields. Done when V12 passes.
7. **Own the unit boundary.** Convert in exactly one place from the V13 table. Done when V13 passes.
8. **Check the binaries.** Inspect every ELF with `readelf`, then load on the target image. Done when V9 and V10 pass per architecture.
9. **Jog for polarity (L3c).** The chief jogs one joint at a time with the operator at the E-stop. Done when V14 passes; only then may teleop, policy, or controllers connect. Run [integration-gate](integration-gate.md) next.

**Pitfalls.** See [hardware-and-middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** vendor version, SHA-256, and patch reasons; the fault matrix; GLIBC needs and load results per architecture; unit and polarity tables with sources and evidence; one sample failure record; every Hard stop hit.
