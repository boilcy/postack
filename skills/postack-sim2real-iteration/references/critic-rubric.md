# Critic rubric

Adapted from the robotics plugin (Apache 2.0). Changes: proxy, wrapper, and gauntlet keys removed; tiers replaced by named perturbations; fixed force and settle numbers replaced by sourced task or station thresholds; made simulator-agnostic (MuJoCo, Isaac, Genesis, Sapien, Newton, Gazebo, or a custom engine); fork replay check added.

Check every item before you promote a candidate judged better, or before a real run. The rubric applies to any physics simulator; simulator field names below are examples. Any failure blocks promotion. Every limit comes from the task gate or the station profile (`.postack/station.yaml`) with its source, and is set before results are read. A number without a source blocks promotion toward a real run.

## 1. Observation hygiene

- **Deployment parity.** The controller reads only signals the real robot provides: joint state, camera frames and their timestamps, and real gripper and force signals. It reads no object poses, contact forces, or other privileged simulator state (for example `MjData` fields in MuJoCo, or rigid-body and contact buffers in Isaac, Genesis, or Sapien).
- **No memorized poses.** Object and support poses come from live camera frames or contact feedback, not from nominal coordinates in the scene file (MJCF, URDF, USD, or the engine's own format). Success does not collapse when object and support poses are randomized.
- **Self-model tolerance.** Tracking and grasp placement tolerate camera extrinsic jitter, joint offset bias, and shifts in gains, mass, and gravity compensation, without assuming exact nominal FK or actuator gains.

## 2. Physical safety and passive settle

- **Force and speed limits.** Zero joint limit, joint speed, grasp force (the task gate's sourced cap for the object, such as a fragile-object limit from its spec), contact force, impact force, and self-contact violations across all perturbations, including crushing through a held object.
- **Controlled placement.** No dropped objects and no moved bystanders. Release happens near the support, without sweeping neighbors.
- **Passive settle.** After the controller finishes, nothing is still held when release is required, and the scene settles within the window (peak-to-peak position in the tail within the task gate's sourced settle limit). Upstream examples such as 35 N or 2 mm are simulation examples only and never promote toward a real run.

## 3. Recovery and fault aborts

- **Disturbance recovery.** Under grasp slip, a push during approach, and a knock after placement, the controller detects the changed state and regrasps or replaces safely without disturbing bystanders.
- **Fault aborts.** Under a frozen camera (frames or timestamps stop advancing) and a dead gripper, the controller detects the fault from observations made after onset, stops, and reports it. It reads the camera after onset before it decides. It never aborts when no fault is present.

## 4. Paired comparison and runtime

- **Valid pairing.** Baseline and candidate match per pair on task, perturbation, episode index, seed, and scene hash. The simulator and its version also match. The verdict is better, from at least 6 discordant pairs, with zero safety vetoes.
- **Fork replay.** Any result that came from a deterministic fork passed its replay check: the original controller, restored from the snapshot, reproduced the original rollout exactly, or within the tolerance set before the comparison when the engine is not bit-exact. A fork that failed this check supports diagnosis only, not promotion.
- **Real-time pacing.** Controller think time stays within the control period under realistic latency, with no timeouts, crashes, or missed deadlines.
