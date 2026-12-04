### Sim2real parity

**When.** A sim result will justify a real run, or a real run disagrees with sim, on any physics simulator.

**Invariants.**
- A pass in sim is never proof on hardware; bridge the gap with a pure-physics replay and a view ablation before trusting it.
- Bisect bottom-up and stop at the first layer that disagrees; never tune a higher layer to hide a lower one.

**Verify.** Set pass limits from the profile or task gate before reading results; save the command, number, and path per item.
1. Replay: recorded real joints and gripper drive sim with no policy in the loop; the report names the first quantity over its limit with time, real value, and sim value; no acceleration is NaN and no engine instability warning is raised.
2. Actuators: gravity compensation, gains, control mode, and armature match the real controller or a recorded test; hold and step tests report each axis's error and droop, comparing commanded and measured joints separately.
3. Heights: table and support heights come from a frame-0 pose measured at rest; shifting that pose moves every dependent waypoint by the same amount, and a search finds no hardcoded height left.
4. Export: a save/export round trip preserves every body mass and inertia and every visual mesh and material; each camera sets one orientation field and its compiled pose matches the intended pose.
5. Vision: a 2x2 table holds robot state fixed and swaps head and wrist images between real and sim; all four cells report the policy action, initial aperture and joints match first, and a policy without vision is marked not applicable.
6. Station: robot scale, mast height, base mobility, and reach equal measured or vendor values, and a render from the real camera pose shows the task target.
7. Thin parts: depth is checked against its neighborhood or the known object shape; a test with background behind a thin tip rejects the background depth.
8. Mount and load: flange yaw and roll match a photo overlay at the same joints, not FK alone; hand base pose is compared under load; each axis passes its own position, speed, and effort limits during replay. Report the worst axis, never a pooled RMS.

**Hard stops.** Do not use the sim result to justify a real run at any of these.
- A physics feature fails its gate after one structured evaluation: record the decision, end tuning, and ask the operator for another test method.
- No real recording or frame-0 measurement exists: ask for it; never fill the gap with sim values. On a new station the chief makes the first recording on the L3c path.
- A geometry, gain, limit, or pass limit has no vendor, profile, or task-gate source: name what is missing and ask.
- Sim and the real robot disagree on mount, scale, base mobility, or control mode: hold all real runs until the first failing layer passes.

1. Freeze the comparison: save the code revision, model file, real recording, station profile, and pass limits. Done when a rerun gives the same numbers.
2. Check camera intrinsics, extrinsics, and that one field sets orientation; overlay a sim render on the real image. Done when the overlay error is within `tolerances.frames.overlay_error_max.pixel`.
3. Check robot geometry and derive table and support heights from the measured frame 0. Done when each row has a measured source and passes.
4. Check the object's size, mass, meshes, contact, and break behavior with the export comparison and thin-part depth test. Done when the saved model equals the edited one.
5. Run the pure-physics replay from the real start state and compare joints, aperture, height, contact, and break force and duration before any friction change. Done when every quantity passes or the first divergence is named.
6. Test causes one at a time from that divergence, keeping a change only if real data supports it. Done when the named quantity passes with no new failure.
7. Check the policy only after replay passes, with the 2x2 real/sim head/wrist swap at one fixed state. Done when one image source, their interaction, or neither is shown to change the action.

**Pitfalls.** Recurring parity, geometry, dynamics, and view-gap failures: [sim2real-and-policy](../references/pitfalls/sim2real-and-policy.md).

**Reply:** the layer table from camera to policy with pass or first divergence and its number per row, replay video paths, the 2x2 table, the worst axis, the frame-0 source, and any stop decision.