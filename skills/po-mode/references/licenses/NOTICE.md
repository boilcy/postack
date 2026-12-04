# NOTICE

postack is original work under the MIT License (`LICENSE`), except for the files listed below, which come from the `robotics` plugin and stay under the Apache License 2.0 (`LICENSE-APACHE-2.0`).

## robotics plugin

- Upstream: `robotics` plugin for Antigravity, version 0.1.13.
- Project: https://github.com/google-deepmind/robotics-antigravity-plugin
- Copyright 2026 Google LLC. Licensed under the Apache License 2.0, as stated in the plugin README "License" section and in each script header.
- License text: `LICENSE-APACHE-2.0`, the canonical text from https://www.apache.org/licenses/LICENSE-2.0.txt, sha256 `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30`.
- MuJoCo documentation links in the `postack-mujoco-*` skills point to https://github.com/google-deepmind/mujoco at release tag `4.0.1` (resolved with `git ls-remote --tags`; it is the MuJoCo version installed with the robotics plugin tooling, and every cited doc file and `.. _Label:` anchor exists at that tag).

Paths below are relative to the repository root. Upstream paths are relative to the robotics plugin root.

| File | Upstream path | Treatment | sha256 (byte-identical files) |
|---|---|---|---|
| `rules/postack-physical-robot-safety.md` | `rules/physical_robot_safety.md` | adapted; profile required for routine motion, ramp start scoped | |
| `skills/postack-iteration/SKILL.md` | `skills/iteration/SKILL.md` | vendored, near-verbatim | |
| `skills/postack-sim2real-iteration/SKILL.md` | `skills/sim2real-iteration/SKILL.md` | rewritten (derived work); simulator-agnostic; generic simulator, PRNG, and application-state snapshot with replay check | |
| `skills/postack-sim2real-iteration/references/critic-rubric.md` | `skills/sim2real-iteration/references/critic_rubric.md` | adapted; sourced thresholds replace fixed numbers; simulator-agnostic; fork replay check added | |
| `skills/postack-workspace-calibration/SKILL.md` | `skills/workspace-calibration/SKILL.md` | vendored, link fixed, scope and rung notes added | |
| `skills/postack-workspace-calibration/scripts/calibration.py` | `skills/workspace-calibration/scripts/calibration.py` | byte-identical | `a2a0d6ad18ade45023e47e59f1ec6dfa409c988d7c81a172838abbce0a18f856` |
| `skills/postack-mujoco-python/SKILL.md` | `skills/python/SKILL.md` | vendored, links rewritten to pinned upstream, version note added | |
| `skills/postack-mujoco-spec-editing/SKILL.md` | `skills/spec_editing/SKILL.md` | vendored, links rewritten to pinned upstream, version note added | |

Modified files carry the line "Adapted from the robotics plugin (Apache 2.0). Changes: ..." under their title. Their frontmatter records `metadata.upstream` and `metadata.license: Apache-2.0`.

## pstack

- Project: https://github.com/michael-denyer/pstack-claude, a port of pstack by Lauren Tan.
- License: MIT, Copyright (c) 2026 Lauren Tan. Full text in `LICENSE-pstack`.

These files are adapted from pstack and keep portions of its code, structure, or wording under that license. Paths are relative to the repository root.

| File | pstack source |
|---|---|
| `hooks/session-start.sh` | `hooks/session-start.sh` (runtime dispatch, sheet lookup, off switch, comments) |
| `hooks/json.awk` | `hooks/json.awk` (the `esc` function) |
| `hooks/agy-context.awk` | `hooks/agy-context.awk` |
| `hooks.json`, `hooks/hooks.json`, `hooks/codex-hooks.json` | the hook registration files of the same names |
| `skills/setup-postack/scripts/read-sheet.sh` | `skills/setup-pstack/scripts/read-sheet.sh` (BOM, NUL, and CRLF handling) |
| `skills/po-mode/worker.md` | `skills/poteto-mode/worker.md` (operator rules and kickoff contract) |

The playbook extension grammar and the `.claude-plugin`, `.codex-plugin`, and `.antigravity-plugin` manifest layout also follow pstack.

## License texts

The installed payload carries every license text in `skills/po-mode/references/licenses/`: `LICENSE` (MIT, postack), `LICENSE-APACHE-2.0` (Apache 2.0, robotics plugin), and `LICENSE-pstack` (MIT, pstack). The repo root holds the first two as well.
