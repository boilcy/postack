---
name: principle-layer-the-motion-stack
description: Apply when writing or changing motion planning, IK, retiming, or trajectory replay. Keep the six motion-stack layers separate and fix faults in the layer that owns them.
user-invocable: false
---

# Principle layer the motion stack

A robot motion stack has six independent layers. Cramming them into one solver causes deadlocks and untunable weights.

- Split responsibilities across six layers: (1) kinematics and dynamics, (2) scene and collision, (3) IK solver, (4) geometric path planner, (5) time-parameterization, and (6) real-time tracking and servoing.
- Identify which layer owns a symptom before editing code. Never tune downstream gains or weights to mask an upstream fault.
- Never ask a local differential IK solver (Layer 3) to do global obstacle planning (Layer 4); hand off to a path planner when obstacles block the path.
- Never invert an unregularized Jacobian near singularities; damp and bound joint velocity in Layer 3.
- Never skip time-parameterization (Layer 5) on raw geometric waypoints or recorded TCP poses, and always seed IK from `q_now` with `wrap_near`.
- Never conflate collision geometry (Layer 2) with kinematics (Layer 1); check the final retimed samples against the collision scene.
