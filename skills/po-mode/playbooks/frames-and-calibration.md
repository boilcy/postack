### Frames and calibration

**When.** A new robot, URDF, mount, camera, or end effector is in use, a camera or mount was touched, or a spatial miss exceeds `tolerances.spatial_miss`.

**Invariants.**

- FK agreement does not prove the mount. Gravity fixes roll and pitch only. Yaw needs a direct calibration or a mount drawing checked on the robot.
- Each arm is calibrated on its own after the last camera or mount move. A derived extrinsic is not a calibration.
- A transform is named `T_<target>_from_<source>`, with its unit and quaternion order, and both directions compose to identity. An identity rotation is not an order test.
- A tool offset is fit only from samples with no contact.

**Verify.** A missing tolerance is a Hard stop. FK and the Jacobian run at L0 on a recorded vendor table with no SDK import, and FK runs again at L1 on the loaded SDK. Overlay is L3. Capture is L3c.

1. **FK.** At least 50 configurations per arm match the recorded table at L0 and the loaded SDK at L1 within `tolerances.fk_position` and `tolerances.fk_rotation`.
2. **Jacobian.** Finite differences on every joint and all six pose-error components match `J` in that same frame within `tolerances.frames.jacobian_residual_max.position` and `tolerances.frames.jacobian_residual_max.rotation`.
3. **Mount.** URDF gravity matches vendor gravity on three axes within `tolerances.frames.gravity_error_max`, and an image at a known pose shows the palm or flange direction. A gravity-only fit fails when yaw is required.
4. **Transforms.** Both directions multiply to identity within `tolerances.frames.transform_identity_error_max`. A round trip on three unequal axes passes. An identity-only round trip fails.
5. **Extrinsic and overlay.** Each extrinsic has its own capture after the last camera or mount move, and the status is not derived. `cameras[].extrinsics.held_out_error` is within `tolerances.frames.held_out_error_max`. The twin on recorded `q` lies within `tolerances.frames.overlay_error_max`. Changing the extrinsic moves the twin and leaves image objects fixed.
6. **Offset, limits, files.** Every tool-offset sample has a no-contact log. A controller switch in a URDF, hardware, or IK limit gap is rejected until the joints are back in the IK range. Deleting any required field, including depth-to-color rotation, makes the loader fail and name it. The mesh log shows every mesh loaded. A change to `cameras[].serial` or `cameras[].extrinsics.urdf_sha256` fails startup.

**Hard stops.** Hold an enabled arm.

- A tolerance, limit, or unit is missing. Ask for the vendor document.
- Yaw is required and only a gravity fit exists.
- A derived extrinsic is offered, or a camera or mount moved after its calibration.
- Tool-offset samples exist only under contact.
- The overlay and the FK table disagree. Check the mount before editing an extrinsic.

1. Map each change to the Verify items it affects.
2. Build FK and the Jacobian at L0 from the recorded table, then repeat FK at L1. On an FK miss, check joint order, sign, zero, units, then tool offset. On a Jacobian-only miss, compare the local frame with the world frame.
3. Check the mount with gravity numbers and the image, then audit transforms, limit gaps, meshes, required fields, and file identity.
4. On L3c, after L3 preflight, the chief sends each capture through [motion-gate](motion-gate.md) at `arms[].low_speed`, steps at most `arms[].smallest_jog`, inside `workspace.bounds`, operator at the E-stop. Hold views out of the fit.
5. In observe mode, record `q` and video and render the overlay. If the miss remains, compare planned pose, FK of measured `q`, and perceived pose in one frame and name the bad link. Add no hand-tuned offset.

**Pitfalls.** [Control and motion](../references/pitfalls/control-and-motion.md).

**Reply:** Worst FK position and rotation per arm, worst Jacobian residual, mount result, limit gaps, overlay path, and each calibration ID with serial, URDF digest, view count, and held-out error. Name every Hard stop and what you did.
