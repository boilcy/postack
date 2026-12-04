### VLA probing

**When.** A learned policy underperforms in sim or real rollouts, before any retraining, architecture tweak, or action-head tuning.

**Invariants.**
- Probe before you retrain: an ablation or a frozen-feature probe must name the failing layer before a multi-hour run starts.
- Probing runs offline or in sim; real observations come from read-only or recorded rungs, never live actuation.

**Verify.** Run offline on recorded rollouts or in sim; set thresholds from the profile or checkpoint gate before reading outputs; save each item's table and paths.
1. View and input ablations: holding robot state fixed, a table reports per-axis action and rollout success deltas for the 2x2 real-vs-sim head/wrist swap, for zeroing, blurring, and shuffling each camera stream, for masking proprioception against vision, and for swapping, negating, and blanking the instruction; a near-zero delta under perturbation fails as memorization.
2. Representation probes: frozen activations from the vision encoder, bridge, and fused backbone are fit on a disjoint held-out episode split with linear, ridge, or logistic probes plus one shallow MLP; a layer passes only when its held-out score beats the chance or constant baseline, and a failing layer localizes the bottleneck.
3. Spatial attribution: occlusion sensitivity and attention overlays are saved for head and wrist views at grasp and first-divergence ticks; the check passes when peak sensitivity lands on the target, end effector, or contact zone and fails on background or borders.
4. Chunk and loop diagnostics: a report gives per-axis chunk-overlap jumps in action units, multi-seed action spread from identical observations, per-axis open-loop error beside closed-loop divergence, and latent nearest-neighbor drift; no pooled MSE alone is accepted.
5. Training health: metrics give per-module gradient norms, validation feature effective rank and singular-value spectrum, and per-axis normalizer saturation rates; a frozen branch, collapsed rank, or saturating clip fails.
6. Isolation record: one report pins the checkpoint hash, names the failing layer, and links it to a single planned change backed by at least one failing probe above; an unfilled record blocks retraining.

**Hard stops.**
- No completed isolation record names the failing layer: do not launch a multi-hour training run.
- The checkpoint has not passed [policy-contract](policy-contract.md): pass it first so an adapter bug is not read as a policy failure.
- Held-out rollouts or ground-truth labels are missing for a probe: collect them; never fit and evaluate on the same episodes.
- A probe needs live actuation: stop; probing stays offline or in sim.
- Action units, joint limits, or thresholds are missing from the profile or manifest: name what is missing and ask.

1. Pin the checkpoint, normalizer hash, and a fixed held-out set of success and failure episodes with tick-aligned images, proprioception, prompts, and labels; pin seeds so a repeat inference is bit-identical. Done when policy-contract passes and the repeat check holds.
2. Run the view, input, and language ablations on fixed states, alongside [sim2real-parity](sim2real-parity.md) when both domains exist. Done when Verify 1 holds.
3. Probe frozen features across layers for object 3D position, gripper and contact state, subtask phase, and time-to-grasp, splitting by episode never by frame. Done when Verify 2 holds.
4. Map spatial attribution on failure and matching success ticks, saving side-by-side raw and overlaid frames. Done when Verify 3 holds.
5. Measure chunk continuity, multi-seed spread, and open-vs-closed-loop error per axis, and project latent features to locate out-of-distribution drift. Done when Verify 4 holds.
6. Audit training-loop health from checkpoints or a short instrumented pass. Done when Verify 5 holds.
7. Combine the probes into one diagnosis naming the lowest failing layer and one targeted fix, stating what stays unchanged. Done when Verify 6 holds.

**Pitfalls.** Recurring blind-retraining, representation, and grounding failures: [sim2real-and-policy](../references/pitfalls/sim2real-and-policy.md).

**Reply:** the Verify pass/fail table with artifact paths, worst-axis deltas with units, the isolated failing layer with its single proposed fix, and every Hard stop hit.