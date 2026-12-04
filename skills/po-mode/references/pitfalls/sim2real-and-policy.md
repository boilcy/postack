# Sim2real and policy pitfalls

Recurring failure modes in sim parity, policy contracts, timing, datasets, and policy debugging. Each row names the archetype, what it breaks, and the check that catches it. Measured station values come from the station profile.

| Failure mode | What breaks | Check |
|---|---|---|
| Missing gravity compensation or wrong scene geometry | The sim arm droops without gravity compensation, or a table height (`table_z`) differs from the station, and contact happens at the wrong time | Zero-command hold test in sim; scene heights measured on the station and loaded from the profile |
| Blaming friction before replaying physics | Sim contact parameters get tuned while the real gap was gripper aperture or force timing | Pure-physics replay of the real log with matched initial state before changing any contact parameter |
| Scaling joint limits around zero | A scalar scale on limits keeps zero margin on any joint whose low bound is 0.0, breaking every model | Shrink limits about the range center with an explicit margin; assert margin per joint |
| Mixed action semantics or foreign normalizer | Chunk-relative and absolute actions mix, a transform runs twice, or normalization stats come from another checkpoint | One adapter owns the action layout; golden-vector test with the checkpoint's own stats |
| Target mutated before guard acceptance | A proposal changes the controller or policy target before the guard accepts it, so rejected proposals accumulate drift | Guards act on a copy; the target changes only on accept; test with a rejected proposal |
| Unmeasured cross-clock skew | Camera and state clocks differ by hundreds of milliseconds, or pair skew starves a freshness guard | Measure offset and pair skew on the station; age every sample against one monotonic clock |
| Pooled metrics hiding one bad axis | A pooled RMS passes while one joint exceeds its bound; a one-sided grasp check passes an empty gripper | Report the worst single axis with bound and margin; two-sided predicates with a known-bad case |
| Silent config drop or missing warmup | An unknown config key is ignored, or the first live call compiles code after capture, and timing breaks on round one | Strict config schema that rejects unknown keys; warm up every inference path before the first observation |
| Poisoned dataset | Auto exposure drift, idle segments, failed resets, or mixed `q_cmd` and `q_meas` columns train a stalling or oscillating policy | Automated episode check and spot replay before any training run |
| Blind retraining | Low rollout success leads to retraining or head tuning while the policy ignores a camera or the language input | 2x2 view and input ablation and linear probes on frozen features before retraining |
