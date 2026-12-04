---
name: postack-sim2real-iteration
description: Use when iterating on a manipulation controller in any physics simulator (MuJoCo, Isaac Sim or Isaac Lab, Genesis, Sapien or ManiSkill, Newton, Gazebo, or a custom engine) before a real run: preflight goal audits with positive and negative controls, the earliest causal tick, deterministic forks from a saved snapshot, and paired same-seed comparison with a critic rubric. Not for RL training.
metadata:
  upstream: robotics@0.1.13/skills/sim2real-iteration/SKILL.md
  license: Apache-2.0
---

# postack-sim2real-iteration: sim-to-real controller iteration

Adapted from the robotics plugin (Apache 2.0). Changes: rewritten without the gauntlet dependency; method kept; made simulator-agnostic, with MuJoCo calls kept only as examples; the deterministic fork uses a generic snapshot of simulator, PRNG, and application state with a replay check; promotion thresholds sourced from the task or station profile; frontmatter metadata.

Use this when you tune or debug a manipulation controller in simulation that will run on a real robot. It does not depend on one simulator. It works with MuJoCo, Isaac Sim or Isaac Lab, Genesis, Sapien or ManiSkill, Newton, Gazebo, or a custom physics engine, driven by your own task code. Where this page names an API, such as `mj_getState` in MuJoCo, it is an example; use the equivalent call in your simulator. Never claim an improvement from a single seed, an unpaired comparison, or a commanded pose.

## Simulator contract

The loop needs four things from the simulator. Write them down for your engine before you iterate, and stop if one is missing.

- **Compiled scene access.** Read the loaded scene after the simulator compiles it (in MuJoCo, `MjModel`; in Isaac Lab, the instantiated USD stage and articulation views; elsewhere, the engine's model or world object), not the source file.
- **Step and settle.** Advance physics by a fixed step with no controller input, so a passive settle can run.
- **State snapshot and restore.** Save and restore everything that decides the next step: the physics state (positions, velocities, actuator and controller-internal state, time), plus any solver warm start or contact cache that changes the result. In MuJoCo, `mj_getState(model, data, state, mjSTATE_INTEGRATION)` and `mj_setState` followed by `mj_forward`. In Isaac, Genesis, Sapien, or Newton, use the engine's state get and set or checkpoint calls for every articulation, rigid body, and joint target. If the engine cannot restore its state, run each fork from episode start with the same seed instead.
- **Determinism report.** Record whether a replay from the same snapshot is bit-exact or only reproducible within a tolerance. GPU and parallel engines are often only the latter.

## Loop

1. **Preflight goal audit.** Before you iterate, audit the compiled scene and the success test.
   - Physics: no welds, fixed joints, or equality constraints on objects the robot must move, no actuators on non-robot bodies, sane contact margins and offsets on manipulated objects (MuJoCo `margin` and `gap`, PhysX contact and rest offsets, or the engine's equivalent), and no contact overrides that hide penetration.
   - Positive control: put the scene into a state that meets the goal (for articulated fixtures, set the joint directly) and confirm `success(scene, state)` is true after a passive settle.
   - Negative control: from the initial state, and from a state that is close but wrong, confirm `success` is false.
   - A goal test that passes both controls, or fails both, is vacuous or unsatisfiable. Fix it before tuning the controller.
2. **Controller contract.** The controller reads only what the real robot provides: joint state, camera frames with their timestamps, and gripper and force signals that exist on hardware. It never reads object poses, contact forces, or other privileged simulator state. When a terminal fault is observed after it starts (a frozen camera, a dead gripper), the controller stops and reports the fault. It never aborts when no fault is present.
3. **Earliest causal tick.** When an episode fails, log per tick the object poses, contact forces, commanded and measured joints, and the safety checks. Walk back from the failure to the first tick where the outcome became unavoidable, such as first slip, first unintended contact, or first limit hit. Diagnose that tick, not the last one.
4. **Deterministic fork.** At the causal tick, save a snapshot with three parts:
   - the simulator physics state, through the snapshot call in the contract above;
   - the PRNG state of every noise and randomization source (NumPy, PyTorch, the simulator's own generator, and per-environment seeds on vectorized engines);
   - the application state: controller history and integrator terms, filter states, task and phase state, observation and action queues with their timestamps, and every model parameter your code changed at run time (gains, friction, masses, randomized values).

   Restore all three, recompute derived quantities (MuJoCo `mj_forward`, or the engine's equivalent), then hand control to the candidate fix. Before you trust any fork result, replay the original controller from the restored snapshot and compare it with the original rollout. The match must be exact where the engine supports it, or within a tolerance you set before the comparison. If it fails, the fork is for diagnosis only and cannot support promotion. After fork debugging, confirm the fix on full episodes.
5. **Paired same-seed comparison.** Run the baseline (`v0`) and the candidate (`v1`) on the same task, robot model, simulator version, randomization settings, episode list, and seeds, so each episode is a pair with common random numbers. Check that the scene hash and seed match per pair, or the comparison is invalid.
   - Count discordant pairs, where one version succeeds and the other fails. Decide with a sign test (exact binomial) on those pairs, and do not decide with fewer than 6 discordant pairs. Run more episodes instead.
   - Any new safety violation in `v1` (joint limit, speed, grasp or contact force, impact, self contact, dropped object, bystander moved) vetoes it, whatever its task gain. Each limit comes from the task gate or the station profile, with its source, and is fixed before results are read.
   - Verdicts: invalid (fix the seed or scene mismatch), worse (revert), indistinguishable (keep the simpler controller or run more pairs), better (promote only after every item in [the critic rubric](references/critic-rubric.md) passes).
6. **Real run.** A better verdict earns a supervised real run, under the parity checks in the [sim2real-parity](../po-mode/playbooks/sim2real-parity.md) playbook and the [physical robot safety rule](../../rules/postack-physical-robot-safety.md). Log the real run so the next iteration can replay it.
