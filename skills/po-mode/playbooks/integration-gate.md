### Integration gate

**When.** Before L3 on any change to a driver, a ROS 2 wrapper, a launch file, shipped YAML, or a vendor SDK version.

**Invariants.**

- A fake is a claim about the real binary; it holds only while a test checks it against that binary.
- Test what ships: the real launch files, unpatched YAML, real DDS, with fake hardware as the only substitution.
- A successful `publish()` is not delivery. A command counts only when a matched consumer received it.

**Verify.**

- V1. An ABI parity test loads the real vendor binary without connecting, and every attribute the wrapper uses has the same kind and signature as the fake; the log records the binary path and SHA-256. Turning one fake property into a method fails the test.
- V2. The shipped launch with `use_fake_hardware:=true` runs on an isolated domain with every shipped YAML unpatched; every state topic answers `ros2 topic echo --once` and a commanded fake joint moves.
- V3. `ros2 topic info -v <topic>` shows compatible QoS on every state and sensor edge, and the real consumer's own log shows a received message.
- V4. Command publishers wait for a matched subscriber with a bounded timeout; a late-subscriber test still sees the command, and a missing-subscriber test fails the action.
- V5. Every station process reports one `ros.distro` and one `ros.domain_id`, or crosses through an entry in `ros.relays`, and a message from each end reaches its consumer.
- V6. A forced exception in each non-critical callback leaves the control loop running, with the traceback in the file log; a safety-check exception still stops motion.

**Hard stops.**

- No real vendor binary exists for the target OS and architecture. Ask for the bundle; a mock cannot stand in.
- Loading the binary would open a device or start a vendor service. Move the test to a machine with no robot, and ask first.
- The test domain already has nodes, or fake mode opens a real device. Fix isolation before continuing.
- A shipped YAML needs a test-only patch to load. Fix the YAML and restart the gate.

1. **List what ships.** Record revision, changed files, SDK version, every shipped YAML, and every launch entry point. Done when each has a test row.
2. **Pin the fake to the binary.** On the target OS and architecture, inspect the real module statically (`inspect.getattr_static`) without connecting and compare every attribute used, including rare diagnostics fields. Done when V1 passes.
3. **Isolate the graph.** Pick an unused domain, limit discovery to localhost, and run `ros2 node list --no-daemon` before launch. Done when it is empty and no device is open.
4. **Launch the shipped files.** Change only `use_fake_hardware`; never replace the device-open path or load a test copy of config. Run past the slowest periodic callback twice. Done when V2 passes.
5. **Check each edge.** Read QoS per topic and the consumer's log, since `ros2 topic echo` can negotiate its own QoS and pass. Done when V3 passes.
6. **Prove delivery.** Start subscribers late and absent, and confirm motion from fake feedback. Done when V4 passes.
7. **Check distro and domain.** Read each process's environment and compare with the profile, so a clean test domain cannot hide a station mismatch. Done when V5 passes.
8. **Break the diagnostics.** Throw in each non-critical callback while commanding fake joints. Done when V6 passes.
9. **Save the gate.** Store commands, exit codes, parity output, logs, and the QoS table under the run's evidence path. Any input change from step 1 reruns the gate. Done when a person can repeat it from those files.

Apply [principle-fakes-lie-until-checked-against-real](../../principle-fakes-lie-until-checked-against-real/SKILL.md): when the double disagrees with the binary, change the double.

**Pitfalls.** See [hardware-and-middleware](../references/pitfalls/hardware-and-middleware.md).

**Reply:** V1 to V6 pass or fail with commands and paths, binary SHA-256 with OS and architecture, test and station distro and domain, the per-topic QoS and received-message table, and every Hard stop hit.
