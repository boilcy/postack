# Control and motion pitfalls

Recurring failure modes in the RT controller, the six-layer motion stack, and frames. Each row names the archetype, what it breaks, and the check that catches it. Limits come from the station profile and vendor documents.

| Failure mode | What breaks | Check |
|---|---|---|
| Reference faster than the plant | An open-loop reference outruns the speed envelope, tracking error grows until a guard trips; streamed action goals cause stop-and-go | Reference rate and acceleration below profile limits; stream through one continuous trajectory interface |
| Integrating onto measured joints | Differential IK steps added to noisy `q_meas` instead of `q_cmd_prev` make a still arm jitter | Integrate onto the applied reference during streaming; reseed from measured joints only on activation or recovery |
| Rotation double cover and rate mismatch | A quaternion filter flips hemisphere or clamps `acos` badly; a filter rate silently rounds to a manager rate that is not a multiple of it | Enforce hemisphere continuity; assert configured and actual loop rates are commensurate |
| Unregularized Jacobian near a singularity | `1/sigma_i` blows up and commands violent joint velocity; rank deficiency is misread as a solver bug | Damped least squares or weighted QP with a joint velocity clamp; log the smallest singular value |
| Unseeded IK on replay | IK without a `q_now` seed and `wrap_near` takes large configuration loops between close poses | Seed every solve from the previous solution; assert max joint step per waypoint against a bound |
| Raw TCP replay without start alignment or retiming | Recorded poses replayed from the wrong start or without time parameterization jump or exceed limits | PTP move to the first pose, then TOPP-RA or Ruckig retiming; check velocity and acceleration margins offline |
| Per-arm planners blind to the other arm | Each arm's planner removes the other arm from its scene, and the arms collide | One scene with both arms; dual-arm collision check in the motion gate |
| Teleop delta in the wrong frame | An incremental delta expressed in the operator hand frame moves the arm the wrong way once orientations differ | Express deltas in the torso or base frame; probe with a known-bad orientation that must fail |
| FK agreement hiding a mount error | Sub-millimeter FK agreement still hides a 90 or 180 degree mount rotation, or load deflection taken as a TCP offset | Image overlay of the mounted tool; separate loaded and unloaded pose before fitting any offset |
| Derived extrinsics for the opposite arm | An extrinsic derived from one arm after a camera move shifts every target of the other arm by centimeters | Calibrate each arm against the camera directly; held-out residual against a profile bound |
