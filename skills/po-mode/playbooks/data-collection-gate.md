### Data collection gate

**When.** Before a teleop recording session, and before a recorded dataset goes to training; the check takes about five minutes and is cheaper than one wasted training run.

**Invariants.**
- A dataset trains the contract it records: one action semantics, one joint order, and aligned clocks across every episode.
- Capture and training are separated by an automated check and a human spot replay; neither alone is enough.

**Verify.** Bounds come from the station profile or the dataset card written before capture; each item needs a command, a measured value, or an artifact path.
1. Sync and drops: a pilot episode recorded before full capture reports camera-to-state skew within `tolerances.camera_pair_skew` and per-camera drop rate within the card's declared cap; the same report runs across the whole batch before training, and an undeclared cap fails.
2. Camera stability: camera serials are pinned, auto-exposure and auto-white-balance are locked or lighting changes are logged per episode, and frame size and codec match the dataset card.
3. Action and state contract: metadata states whether actions are commanded or measured, absolute or delta, plus joint order and units, and a script confirms every episode uses the same contract.
4. Idle and jump hygiene: a dataset script reports 0 NaN and Inf, 0 unexcluded aborted episodes or failed resets, single-step jumps within `tolerances.waypoint_jump` unless flagged episodes are dropped, and idle fraction within the card's declared budget.
5. Spot check: at least 3 random episodes are viewed with synced video and joint and gripper curves, and all 3 show clean video-to-state sync and the expected task motion.

**Hard stops.**
- Verify 1 fails, or the drop rate or cap is unknown: do not start full capture or train.
- The action contract is missing or differs across episodes: do not train on the batch.
- Verify 4 or 5 has not run on this batch, or any pass criterion fails: do not launch training until fixed.
- Capture moves hardware: the chief runs it with the operator at the E-stop, through [teleop-retarget](teleop-retarget.md).

1. Write the dataset card: action contract, joint order, units, camera serials, frame size, codec, drop cap, and idle budget. Done when Verify 3 has a source.
2. Lock camera exposure and white balance, record one pilot episode, and measure skew and drops. Done when Verify 1 and 2 pass on the pilot.
3. Capture the batch, marking aborted episodes and failed resets as they happen. Done when the episode list has a status per episode.
4. Run the dataset script over the batch. Done when Verify 1, 3, and 4 pass on the whole batch.
5. Spot check 3 random episodes, then hand the batch to training. Done when Verify 5 has notes and a path.

**Pitfalls.** Recurring poisoned-dataset, drift, and idle-segment failures: [sim2real-and-policy](../references/pitfalls/sim2real-and-policy.md).

**Reply:** the dataset card path, worst skew and drop rate per camera, idle fraction, NaN and Inf count, jump outliers with the worst axis, excluded episodes, spot-check notes, and every Hard stop hit.