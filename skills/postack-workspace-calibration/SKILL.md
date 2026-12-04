---
name: postack-workspace-calibration
description: Use when calibrating, verifying, or reusing the single-camera workspace calibration cache (.robot_calibration.json): surface height probes, wrist hand-eye checks, local Jacobians, and camera staleness. Per-arm hand-eye and bundle adjustment belong to the frames-and-calibration playbook.
metadata:
  upstream: robotics@0.1.13/skills/workspace-calibration/SKILL.md
  license: Apache-2.0
---

# postack-workspace-calibration: lazy workspace calibration ([`calibration.py`](scripts/calibration.py))

Adapted from the robotics plugin (Apache 2.0). Changes: safety rule link fixed; scope note on per-arm hand-eye added; camera serial recorded; rung note added; frontmatter metadata.

> **Scope.** This single-camera lazy cache does not replace per-arm hand-eye
> calibration or bundle adjustment. For a new robot, mount, camera, or end
> effector, follow the
> [frames-and-calibration](../po-mode/playbooks/frames-and-calibration.md)
> playbook.
>
> **Rung.** On a physical robot, probing and hover nudges move the arm, so
> they are not zero-motion L3. They run on the chief-only L3c commissioning
> path in the [deploy ladder](../po-mode/SKILL.md#deploy-ladder): after
> L3 read-only preflight passes, with the operator at the E-stop, at the
> profile low speed inside its workspace bounds, and each move passes
> [motion-gate](../po-mode/playbooks/motion-gate.md) first.

Use bundled [`calibration.py`](scripts/calibration.py) (`numpy opencv-python`)
for lazy, capability-keyed memoization in `.robot_calibration.json` (following
[`postack-physical-robot-safety.md`](../../rules/postack-physical-robot-safety.md)). **Probe
only what the current task actually needs:** in simulation, read exact model
parameters directly (never share `.robot_calibration.json` between sim and
real); skip fixed-camera calibration whenever a wrist camera alone sees the
workspace; skip `probe_surface_z` on stiff arms when RGB-D depth already gives
clean target Z.

1. **Cache, Intrinsics & Staleness**:
   - Store poses in the **robot base frame** and camera extrinsics in **OpenCV
     optical axes** (`+X` right, `+Y` down, `+Z` forward).
   - Record each camera's serial number with its intrinsics and extrinsics in
     `.robot_calibration.json`, and treat the entry as stale when the
     connected camera reports a different serial.
   - Call `load_calibration` / `save_calibration`, rescale `K` on resolution
     changes with `scale_intrinsics(K, from_wh, to_wh)`, and guard fixed-camera
     `T_world_cam` / `H` with `border_fingerprint(img)` and `is_border_stale`.
2. **Surface Height (`probe_surface_z`)**:
   - Never roll an ad-hoc `|z_fk - z_cmd|` probe from scratch (gravity sag causes
     mid-air false triggers). Call `probe_surface_z(move_z_fn, read_z_fk_fn,
     z_start, z_min, mode="compliant" | "stiff", read_force_fn=...)` over a
     clear patch with closed jaws; persist both `surface_z` (vision plane) and
     `surface_z_cmd` (table-level command baking in compliance).
3. **Hand-Eye (`verify_wrist_extrinsic_sign` / `fit_wrist_jacobian`) & Gripper**:
   - *CAD `T_ee_cam` prior exists*: Check axis sign once when populating the
     cache (or if the mount was bumped) via `verify_wrist_extrinsic_sign(...)`.
   - *Extrinsics unknown*: Execute two orthogonal hover nudges and call
     `fit_wrist_jacobian(duv_dx, duv_dy, step_x_m, step_y_m)` to get `J_xy_uv`,
     then step with `jacobian_step_xy(J_xy_uv, uv_target, uv_ref)`.
   - Record `closing_axis_ee`, `open_cmd`, `closed_cmd`, and
     `gripper_empty_closed` once in `.robot_calibration.json`.
   - Use fixed-camera `fit_plane_homography` only as a cached coarse seed for a
     wrist camera (or fallback when no wrist camera, depth, or `T_world_cam`
     exists).
