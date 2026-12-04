---
name: principle-fakes-lie-until-checked-against-real
description: Apply when writing or trusting a test double for a vendor binary, a DDS graph, or a device. A fake proves nothing until a test pins it to the real binary or transport.
user-invocable: false
---

# Principle fakes lie until checked against real

A green suite against a fake proves the fake. It says nothing about the vendor `.so`, the DDS graph, or the device until one test pins the fake to the real thing.

- Pin the shape. One test imports the real binary and asserts every attribute the wrapper touches: method or property, signature, raised error. A mock made a hand-state accessor a property; the `.so` made it a method, and the driver died 5 s into the first live run.
- Pin the side effects. If the device keeps state across calls (torque after `stop()`, a held lock, a shared manager), the fake keeps it too. A fake that reset torque on connect hid limp fingers.
- Pin the transport. Unit tests with fake nodes cannot see QoS, domain, or discovery bugs. Run the real launch with real DDS and fake hardware on an isolated domain before L3.
- Never monkeypatch the loader of shipped config. Load every shipped YAML through the real path in a test.
- When the real binary is not on the test host, the pinning test is skipped with that reason in the output, and the rung is not signed off.
