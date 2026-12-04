---
name: postack-mujoco-spec-editing
description: Use when authoring, editing, or tuning MuJoCo models with MjSpec: bodies, geoms, joints, sites, cameras, attachments, actuators, defaults, collision masks, friction, and recompilation. Not for stepping or rendering.
metadata:
  upstream: robotics@0.1.13/skills/spec_editing/SKILL.md
  license: Apache-2.0
---

# MuJoCo Spec Editing: Building & Modifying Models

Adapted from the robotics plugin (Apache 2.0). Changes: relative links rewritten to the pinned MuJoCo repo; runtime version note added; sibling skill links removed; frontmatter metadata.

> [!TIP]
>
> **Official MuJoCo documentation.** Links point at the MuJoCo `doc/*.rst`
> sources at tag `4.0.1`. Examples assume that version: check
> `mujoco.__version__`, and install `mujoco==4.0.1` or read the docs of the
> installed version if it differs. The installed tree ships offline at
> `pathlib.Path(mujoco.__file__).parent / 'doc'`. Read short chapters like
> [modeledit.rst][modeledit] (`.. _meOverview:`) and [overview.rst][overview] directly; for large reference files like [modeling.rst][modeling] (`.. _ProceduralModeling:`,
> `.. _Mechanisms:`, `.. _CTuning:`), [XMLreference.rst][xmlref],
> [python.rst][python] (`.. _PyModelEdit:`), and [functions.rst][functions], grep the literal
> `.. _Label:` anchor. Rendered pages live at
> `https://mujoco.readthedocs.io/en/stable/<path>.html` (`functions.rst`
> renders inside `APIreference/APIfunctions.html`, and Sphinx anchors
> lowercase the label, e.g. `.. _meOverview:` → `#meoverview`).
>
> **Related skill:** [`postack-mujoco-python`](../postack-mujoco-python/SKILL.md) for the
> simulation lifecycle, stepping, and diagnostics. Deformable `<flexcomp>`
> modeling, rendering, and viewers are out of scope for this plugin.

## 1. Procedural Modeling with MjSpec

`MjSpec` is a mutable C++ and Python data structure that mirrors the MJCF XML
schema, allowing models to be constructed and modified programmatically.

```python
import mujoco

spec = mujoco.MjSpec()

# Add a body with a freejoint and sphere geom
body = spec.worldbody.add_body(name='ball', pos=[0, 0, 1.0])
body.add_freejoint()
body.add_geom(type=mujoco.mjtGeom.mjGEOM_SPHERE, size=[0.1], rgba=[1, 0, 0, 1])

# Compile to MjModel
model = spec.compile()
```

In C++:
```cpp
#include <mujoco/mujoco.h>

mjSpec* spec = mj_makeSpec();
mjsBody* body = mjs_addBody(mjs_findBody(spec, "world"), nullptr);
body->pos[2] = 1.0;
mjs_addFreeJoint(body);
mjsGeom* geom = mjs_addGeom(body, nullptr);
geom->type = mjGEOM_SPHERE;
geom->size[0] = 0.1;

mjModel* model = mj_compile(spec, nullptr);
if (!model) printf("%s\n", mjs_getError(spec));
mj_deleteSpec(spec);
```

## 2. Building Hierarchies: Bodies, Geoms, Joints & Sites

### Adding Elements

```python
body = spec.worldbody.add_body(name='arm', pos=[0, 0, 0.5])

# Geom with capsule shape
geom = body.add_geom(
    name='arm_geom',
    type=mujoco.mjtGeom.mjGEOM_CAPSULE,
    size=[0.05, 0.25],
    rgba=[0.2, 0.6, 1.0, 1.0],
)

# Hinge joint
joint = body.add_joint(
    name='shoulder',
    type=mujoco.mjtJoint.mjJNT_HINGE,
    axis=[0, 1, 0],
    range=[-1.57, 1.57],
)

# Sensor site and camera
site = body.add_site(name='grip_site', pos=[0, 0, 0.25])
cam = body.add_camera(name='tool_cam', pos=[0, -0.5, 0.25], xyaxes=[1, 0, 0, 0, 0, 1])
```

### Geom Dimensions Reference

| Geom Type | `size` Parameter Semantics |
| :--- | :--- |
| `mjGEOM_SPHERE` | `[radius]` |
| `mjGEOM_CAPSULE` | `[radius, half_length]` (or `[radius]` if using `fromto`) |
| `mjGEOM_CYLINDER` | `[radius, half_length]` (or `[radius]` if using `fromto`) |
| `mjGEOM_BOX` | `[half_x, half_y, half_z]` |
| `mjGEOM_ELLIPSOID`| `[radius_x, radius_y, radius_z]` |
| `mjGEOM_PLANE` | `[half_x, half_y, grid_spacing]` |

> [!WARNING]
>
> When `fromto=[x1, y1, z1, x2, y2, z2]` is specified for capsules or cylinders,
> `size` takes only **one value** (`[radius]`); length is calculated from endpoints.

### Orientation Keywords

Only **one** orientation specification can be used at a time:
-   `quat=[w, x, y, z]` (native representation)
-   `euler=[a1, a2, a3]` (sequence set by `spec.compiler.eulerseq`, default `'xyz'`)
-   `axisangle=[x, y, z, angle]`
-   `xyaxes=[x_x, x_y, x_z, y_x, y_y, y_z]`
-   `zaxis=[x, y, z]`

Angles in `euler` and `axisangle` are in degrees unless
`spec.compiler.degree = False` (see [modeling.rst][modeling],
`.. _COrientation:`, and [XMLreference.rst][xmlref],
`.. _body-geom:`).

## 3. Sub-model Composition & Attachments

Compose models modularly by attaching sub-specs with prefix namespaces (see
[programming/modeledit.rst][modeledit],
`.. _meAttachment:` and `.. _meAttributeMerging:`):

```python
parent = mujoco.MjSpec()
child = mujoco.MjSpec()

child_body = child.worldbody.add_body(name='gripper')
child_body.add_geom(size=[0.05], type=mujoco.mjtGeom.mjGEOM_SPHERE)

# Attach child spec to a mount site on the parent
mount_site = parent.worldbody.add_site(name='mount', pos=[0, 0, 1.0])
parent.attach(child, site=mount_site, prefix='gripper_')
# Child body is renamed to 'gripper_gripper' in parent
```

### Cross-Spec Equality Constraints

When linking bodies from two different child specs (e.g. dual-arm setups),
attach both children to the common parent first, then declare constraints on the
parent spec:

```python
left_mount = parent.worldbody.add_frame(pos=[0, 0.3, 0])
right_mount = parent.worldbody.add_frame(pos=[0, -0.3, 0])
parent.attach(arm1_spec, frame=left_mount, prefix='left_')
parent.attach(arm2_spec, frame=right_mount, prefix='right_')

eq = parent.add_equality(
    type=mujoco.mjtEq.mjEQ_CONNECT,
    objtype=mujoco.mjtObj.mjOBJ_BODY,
    name1='left_hand',
    name2='right_hand',
)
eq.data[0:3] = [0, 0, 0]  # connect anchor, in name1's body frame
```

> [!NOTE]
>
> `attach()` requires exactly one of `frame=` or `site=`; omitting both raises
> `ValueError`.

## 4. Deleting & Dynamically Modifying Elements

### Deleting Elements

Pass the element object to `spec.delete()`; deleting a body removes its subtree:

```python
spec.delete(spec.body('unwanted_body'))
spec.delete(spec.geom('old_geom'))
spec.delete(spec.joint('redundant_joint'))
spec.delete(spec.actuator('motor'))
```

### State-Preserving Recompilation

When changing model architecture at runtime, use `spec.recompile` to keep
existing physics state:

```python
# Add new tool to robot
spec.worldbody.add_geom(name='tool_tip', size=[0.02], type=mujoco.mjtGeom.mjGEOM_SPHERE)

# Recompile keeping positions/velocities intact
model, data = spec.recompile(model, data)
```

## 5. Actuators & Servos

Always explicitly set the transmission type (`trntype`):

```python
# 1. Torque Motor
motor = spec.add_actuator(
    name='torque_actuator',
    target='shoulder',
    trntype=mujoco.mjtTrn.mjTRN_JOINT,
)
motor.set_to_motor()

# 2. Stiff Position Servo (Recommended for position control)
servo = spec.add_actuator(
    name='pos_servo',
    target='shoulder',
    trntype=mujoco.mjtTrn.mjTRN_JOINT,
)
servo.set_to_position(kp=200.0, dampratio=1.0)  # Pair with implicitfast (kv defaults to 0)
servo.forcelimited = True
servo.forcerange = [-50.0, 50.0]     # Peak torque in Nm
servo.ctrllimited = True
servo.ctrlrange = [-1.57, 1.57]      # Target angle in radians

# 3. Velocity Actuator
vel = spec.add_actuator(
    name='vel_driver',
    target='wheel_joint',
    trntype=mujoco.mjtTrn.mjTRN_JOINT,
)
vel.set_to_velocity(kv=10.0)
```

> [!CAUTION]
>
> The helper functions `set_to_position()` and `set_to_motor()` configure gains
> but do **not** set the transmission. You must always specify
> `trntype=mujoco.mjtTrn.mjTRN_JOINT` (or another valid transmission type). See
> [modeling.rst][modeling] (`.. _CActuators:`, `.. _CActShortcuts:`)
> and [XMLreference.rst][xmlref] (`.. _actuator:`).

## 6. Default Classes (Inheritance & Styling)

Default classes (`MjsDefault`) provide cascaded styling and properties (see
[modeling.rst][modeling], `.. _CDefault:`, and
[programming/modeledit.rst][modeledit], `.. _meDefault:`):

```python
# Create child class under root 'main' class
main_class = spec.default
rubber = spec.add_default('rubber', main_class)
rubber.geom.friction = [1.5, 0.01, 0.001]
rubber.geom.density = 1200.0

# Assign class at creation
body.add_geom(rubber, name='tire', type=mujoco.mjtGeom.mjGEOM_CYLINDER, size=[0.1, 0.05])

# Assign class post-creation (must pass MjsDefault object, NOT a string)
other_geom.classname = rubber
```

### Baseline Tuning Overrides (`<option>` & Root `<default>`)

Several internal defaults (`Euler`, `pyramidal` cones with `impratio=1`, soft
`solref="0.02 1"`, zero joint `armature`/`damping`) are kept for backwards
compatibility rather than new robotics models. Override them at the top of a
project (full rationale and priority-ordered parameter guide in
[modeling.rst][modeling], `.. _CTuning:`, `.. _CTuningDefaults:`,
`.. _CTuningGlobal:`, `.. _CTuningModel:`):

```python
spec.option.integrator = mujoco.mjtIntegrator.mjINT_IMPLICITFAST  # DISCRETE for flex elasticity
spec.option.cone = mujoco.mjtCone.mjCONE_ELLIPTIC
spec.option.impratio = 10.0

spec.default.geom.solref = [0.005, 1.0]                 # Keep solref[0] >= 2 * timestep
spec.default.joint.armature = 0.01                      # Reflected rotor inertia (I_rotor * N^2)
spec.default.joint.damping = 0.1                        # Implicit in M + h*D at zero solver cost
```

Keep the default `solimp`: raising `solimp[0]` (e.g. to `0.95`) halves rest
penetration and creep but costs solver iterations, so reach for it only after
`solref` and elliptic cones.

## 7. Collisions & Friction Tuning

### Collision Filtering Bitmasks

Two geoms collide if and only if:
`(g1.contype & g2.conaffinity) || (g2.contype & g1.conaffinity)`

```python
# Visual-only geom: never collides; set mass=0 if omitting <inertial> so it
# does not add water-density (1000 kg/m^3) mass (inertiagrouprange defaults to "0 5")
body.add_geom(size=[0.1], contype=0, conaffinity=0, group=1, mass=0)

# Team A collides only with Team B
geom_a = body.add_geom(size=[0.1], contype=1, conaffinity=2)
geom_b = body.add_geom(size=[0.1], contype=2, conaffinity=1)
```

### Contact Dimension (`condim`) & Friction

| `condim` | Active Friction Components | Friction Index Used |
| :--- | :--- | :--- |
| 1 | Normal force only (frictionless) | — |
| 3 | Tangential sliding friction | `friction[0]` |
| 4 | Tangential + torsional (twisting) | `friction[0:2]` |
| 6 | Tangential + torsional + rolling | `friction[0:3]` |

```python
# High-friction contact for grasping
finger.add_geom(
    type=mujoco.mjtGeom.mjGEOM_CAPSULE,
    size=[0.01, 0.03],
    condim=4,
    friction=[1.2, 0.02, 0.0001],
)
```

For contact softness, solver impedance/reference tuning (`solref`, `solimp`,
`priority`/mixing), and why parent-child geoms omit collisions by default, read
[modeling.rst][modeling] (`.. _CTuning:`, `.. _CTuningModel:`,
`.. _CSolver:`, `.. _CContact:`) and [overview.rst][overview]
(`.. _SurprisingCollisions:`, `.. _Soft:`, `.. _Units:`).

## 8. Procedural Meshes, Materials & Sensors

### Procedural Meshes

```python
vertices = np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], dtype=np.float32)
faces = np.array([[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]], dtype=np.int32)
mesh = spec.add_mesh(name='tetra', uservert=vertices.flatten(), userface=faces.flatten())
body.add_geom(type=mujoco.mjtGeom.mjGEOM_MESH, meshname='tetra')
```

Concave collision meshes are replaced by their convex hulls (unless using SDF
plugins); prefer primitives (`sphere`, `capsule`, `box`, `cylinder`) for both
speed and cleaner normals, or pre-decompose non-convex assets offline with
`CoACD` or `mjfit` (see [computation/index.rst][computation],
`.. _coChecking:` and `.. _coDecomposition:`).

### Procedural Sensors

```python
# IMU Accelerometer and Gyroscope
spec.add_sensor(name='torso_acc', type=mujoco.mjtSensor.mjSENS_ACCELEROMETER,
                objtype=mujoco.mjtObj.mjOBJ_SITE, objname='imu_site')
spec.add_sensor(name='torso_gyro', type=mujoco.mjtSensor.mjSENS_GYRO,
                objtype=mujoco.mjtObj.mjOBJ_SITE, objname='imu_site')
```

## 9. Common Gotchas & Best Practices

1.  **Non-zero geom sizes**: Geoms with radius or half-extents of zero cause
    immediate compilation errors.
2.  **`classname` takes an object**: `geom.classname = 'rubber'` raises a
    `TypeError`. Pass the `MjsDefault` instance: `geom.classname = rubber`.
3.  **Always assign `recompile()`**: `spec.recompile(m, d)` produces newly
    allocated model and data instances. Reassign them:
    `m, d = spec.recompile(m, d)` (see
    [programming/modeledit.rst][modeledit],
    `.. _meRecompilation:`).
4.  **Declare high-contact "hub" bodies first (reverse-Cholesky fill-in)**:
    When a moving body with DOFs (e.g., an actuated tray, sieve, container, or
    robot base) contacts many independent clutter bodies, declare the hub body
    **before** the independent bodies so `mju_cholFactorSparse` factors the
    mass/Hessian arrowhead in $O(N)$ with zero fill-in rather than $O(N^3)$.
    Static geoms on `worldbody` have 0 DOFs and are unaffected — see the full
    derivation in [modeling.rst][modeling] (`.. _CBodyOrdering:`).
5.  **Never add joints (including `<freejoint/>`) to the parent body of an
    unpinned `<flexcomp>`** (except `dof="2d"` or `"radial"`). For `<flexcomp>`,
    `<pin>`, and `<elasticity>` rules, read [modeling.rst][modeling]
    (`.. _CDeformable:`).

## 10. Reference Models & Key References

### Reference MJCF Models & Fixtures

Before authoring complex mechanisms or specialized elements from scratch, check
existing models:

-   **Built-in showcase models ([`model/`][model-dir] at tag `4.0.1`)**:
    `model/humanoid/`, `model/tendon_arm/arm26.xml`, `model/car/car.xml`,
    `model/slider_crank/slider_crank.xml`, `model/flex/` (cables, cloth, soft
    bodies),
    `model/replicate/` (`newton_cradle.xml`, `particle.xml`, `bunnies.xml`),
    `model/plugin/` (actuator, sensor, SDF), `model/tactile/`,
    `model/adhesion/`, `model/sleep/`, `model/speculative/`, and
    `model/plastic/`.
-   **MuJoCo Menagerie ([models.rst][models], `.. _Menagerie:`)**:
    Production robot descriptions (Franka Panda/FR3, UR5e/UR10e, Unitree
    G1/H1/Go2, Spot, Barkour, Shadow Hand, Robotiq 2F-85, ALOHA 2, Skydio X2,
    Flybody) at https://github.com/google-deepmind/mujoco_menagerie.
-   **Minimal test fixtures ([`test/**/testdata/`][test-dir])**: Focused
    single-feature XMLs in `test/user/testdata/` (`MjSpec` & compiler),
    `test/xml/testdata/` (`parent.xml` / `child.xml` attachment fixtures,
    OpenUSD), and `test/engine/testdata/` (`collisions.xml`, `connect.xml`,
    `equality_site.xml`, `catenary.xml`).

### Documentation

-   [MjSpec & Procedural Model Editing][modeledit]
    (`.. _meOverview:`, `.. _meAttachment:`, `.. _meAttributeMerging:`,
    `.. _meDefault:`, `.. _meRecompilation:`)
-   [Python Model Editing & OpenUSD Bindings][python]
    (`.. _PyModelEdit:`, `.. _PyEditConvenience:`, `.. _PyMJCF:`,
    `.. _PyUSDexport:`) and [OpenUSD Guide][openusd]
-   [MJCF Modeling Guide][modeling] (`.. _CDefault:`,
    `.. _COrientation:`, `.. _CSolver:`, `.. _CContact:`, `.. _CBodyOrdering:`,
    `.. _CActuators:`, `.. _CDeformable:`, `.. _CTuning:`,
    `.. _CTuningDefaults:`, `.. _CTuningGlobal:`, `.. _CTuningModel:`) and
    [Modeling Pitfalls & Units][overview] (`.. _Clarifications:`,
    `.. _Units:`, `.. _SurprisingCollisions:`, `.. _Soft:`)
-   [MJCF XML Schema Reference][xmlref] (`.. _body-geom:`,
    `.. _body-joint:`, `.. _actuator:`, `.. _equality:`, `.. _body-flexcomp:`,
    `.. _replicate:`)
-   [Engine Plugins & Resource Providers][extension]
    (`.. _exExtension:`, `.. _exSDF:`)
-   [C Model Editing API Functions][functions]
    (`.. _Parseandcompile:`, `.. _Attachment:`, `.. _AddTreeElements:`,
    `.. _AddNonTreeElements:`)

### Source Code & Notebook Examples

-   `python/mjspec.ipynb` (`MjSpec` tutorial & `dm_control` `PyMJCF`
    reimplementation; see [python.rst][python], `.. _PyMJCF:`),
    [MjSpec Tests][specs-test], and
    [C++ Compile Sample][samples] (`.. _saCompile:`)

[computation]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/computation/index.rst
[extension]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/programming/extension.rst
[functions]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/APIreference/functions.rst
[model-dir]: https://github.com/google-deepmind/mujoco/tree/4.0.1/model
[modeledit]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/programming/modeledit.rst
[modeling]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/modeling.rst
[models]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/models.rst
[openusd]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/OpenUSD/index.rst
[overview]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/overview.rst
[python]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/python.rst
[samples]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/programming/samples.rst
[specs-test]: https://github.com/google-deepmind/mujoco/blob/4.0.1/python/mujoco/specs_test.py
[test-dir]: https://github.com/google-deepmind/mujoco/tree/4.0.1/test
[xmlref]: https://github.com/google-deepmind/mujoco/blob/4.0.1/doc/XMLreference.rst
