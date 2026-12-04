### Policy contract

**When.** Wiring a policy checkpoint to a robot or sim adapter, or changing its action, observation, normalizer, or timing.

**Invariants.**
- The normalizer defines what numbers mean; the limit table defines what may be sent. Keep them separate and the normalizer frozen.
- A proposal changes no state until the guard accepts it; only an accepted target advances history.

**Verify.** Save each item's command, output, and artifact path.
1. Layout: golden vectors from training match every action slice within a preset tolerance; each index appears exactly once; chunk-start offsets add once after unnormalizing, absolute never; each chunk row plays once or is logged dropped.
2. Limits: each joint has a nonempty `low < high` range, a source per bound, and inset `arms[].joints[].margin`; the normalizer hash equals the checkpoint's.
3. Propose and observe: 100 rejected proposals leave target and history bit-identical; one accepted target advances them once; history seeds from the accepted target for command-target training, not measured state.
4. Config: an unknown key fails at load; a missing weights hash or required capability fails at startup; the live config dump equals the file.
5. Values: limit tests run in float64 before any cast; NaN, infinity, inverted limits, a partial enum, and a bool in a number field are rejected; depth units tested, invalid-depth replacement matches training.
6. Checkpoint: the handshake matches weights, normalizer, and manifest hashes; a wrong normalizer is refused.
7. Warmup: a log lists every per-tick call; the first live-style tick compiles nothing and meets `timing.cycle_budget`.
8. Deadline: injected delay makes a chunk expire without being sent, timed from oldest observation to send against `timing.observation_to_command_deadline`.
9. Freshness: age uses host-monotonic receive plus measured `cameras[].capture_to_receive_delay`; age and pair skew stay within `cameras[].max_age` and `tolerances.camera_pair_skew` from measured `cameras[].clock_offset` and `measured.camera_pair_skew` at L3; over-age poses refused, provisional never passes L3.
10. Names: removing one joint fails; a round trip returns every joint unchanged in sign and offset; no name is unmapped or mapped twice.
11. Load: in a dry replay each joint's target range, speed, and margin meets its profile value; name the worst joint, not a pooled mean.

**Hard stops.** Send no command at any of these; if the robot is live, hold and tell the operator.
- The normalizer or manifest does not match the checkpoint: do not connect; ask for the matching files.
- Training code does not show what a slice means: ask its author; never guess from values.
- A limit, unit, or deadline is missing from the profile, or the measured clock offset is missing at L3 or later: name it and ask.
- A joint's allowed range is empty: abort; never snap to a boundary.
- A required observation is missing, stale, or non-finite: refuse the tick; never zero-fill a joint or widen a freshness limit.

1. Pin the files: choose the checkpoint by validation metric and record hashes for weights, normalizer, config, and manifest. Done when the handshake accepts this set.
2. Write action and observation layouts from training code: indices, joint names, units, frame, meaning (absolute, chunk-start offset, or frame offset), history order, depth units. Done when each index appears once and names round-trip.
3. Save golden vectors from training, not the adapter under test, and build the per-joint limit table as the overlap of firmware hard, firmware soft, verified site, and training limits. Done when each joint has a nonempty sourced range.
4. Make propose() pure and bad input fail loudly before any cast; guard, send, and observe(accepted_target) only for what was accepted. Done when the rejection test shows zero drift and each bad case fails.
5. Warm every per-tick call with real shapes, then add the end-to-end deadline. Done when the first tick fits and delayed chunks expire.
6. Replay logged observations through the full path, checking age and pair skew; mark freshness provisional until L3 measures it. Done when the freshness and per-joint tables are saved.

**Pitfalls.** Recurring contract, normalizer, timing, and name-mapping failures: [sim2real-and-policy](../references/pitfalls/sim2real-and-policy.md).

**Reply:** checkpoint and normalizer hashes, layout and limit table paths, golden-vector and handshake output, deadline and freshness numbers, the worst joint with its margin, and any Hard stop.