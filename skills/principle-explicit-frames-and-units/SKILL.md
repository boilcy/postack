---
name: principle-explicit-frames-and-units
description: Apply when any transform, quaternion, joint vector, or unit crosses a boundary. Name direction, units, and quaternion order; missing data raises.
user-invocable: false
---

# Principle explicit frames and units

Every boundary is a place where two people meant different things by the same name.

- Name transforms by direction: `T_target_from_source`. `base_to_camera` was named one way and defined the other.
- State quaternion order at every boundary, `wxyz` or `xyzw`, and convert in exactly one place. A ROS `Pose` defaults to `w=1`, so an unset pose looks valid.
- Joint vectors carry names, not positions. Map by name and fail on any mismatch. A checkpoint joint name and a URDF joint name that differed only by a model-revision suffix passed as a silent reorder.
- Missing data raises. It never defaults to zero or identity. Missing thumb joints at 0.0 hid a namespace mismatch.
- Units ride with the value: normalized `[0,1]` vs raw ticks, absolute vs chunk-relative deltas.
- FK agreement does not prove a mount. FK under 0.1 mm still hid a 90 degree yaw error; check against an image.
