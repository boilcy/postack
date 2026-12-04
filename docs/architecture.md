# How postack works

Robot code can pass its tests and still fail on the robot. A fake device may behave differently from the real one, or a camera may have moved. postack gives an agent a fixed order of checks and asks for evidence at each step.

## One ladder, many checks

The [deploy ladder](../skills/po-mode/SKILL.md#deploy-ladder) has six rungs. The change runs offline first, then on fake hardware, then in sim. After that it only reads from the real robot, then computes actions without sending them. The last rung is one short live run.

A playbook is the list of checks for one kind of work. Playbooks decide whether a rung passes. The ladder itself is written in one place, `po-mode`, so two copies cannot disagree.

postack has two tiers. Four meta-level laws in `po-mode` set the worldview, and each playbook applies them to one kind of work with no historical stories. Recurring failure modes seen across stations live in three short pitfall sheets under `po-mode/references/pitfalls/`, one line each, and each playbook points to its sheet. When the cause of a failure is found, it is fixed in the playbook for the lowest layer whose contract broke. Principles cover habits that apply across playbooks.

Version 0.2 adds three playbooks and three principles:

- `motion-stack-and-ik` splits planning and IK into six layers and steps through singularities with a damped or clamped solver.
- `multiprocess-architecture` gives each real-time process its own OS process, with an AST import check for plain Python and a package-dependency check for ROS 2, so inference, perception, and video stay out of the control loop.
- `po-robot-arch` is the layout skill for that split: standard ROS 2 messages come before a custom interface package, and a blocking callback counts as a missed control tick.
- `vla-probing` runs view and input ablations and linear probes on a learned policy before anyone retrains it.
- A logging principle requires every driver, controller, and bringup failure log to carry the native device code, serial or interface, code origin, state phase, and a monotonic tick, without blocking the RT thread.

Sim-to-real work does not depend on one simulator. `postack-sim2real-iteration` and the `sim2real-parity` playbook work with MuJoCo, Isaac Sim or Isaac Lab, Genesis, Sapien or ManiSkill, Newton, Gazebo, or a custom engine. MuJoCo names in them are examples.

## What is in the repo

| Path | What it holds |
|---|---|
| `.claude-plugin/`, `.antigravity-plugin/`, `.codex-plugin/` | Plugin and marketplace manifests at the repository root |
| `skills/po-mode/` | The router and its four laws, fourteen playbooks, pitfall sheets, and shared references |
| `skills/` | Help, setup, `po-jiayou`, `po-motion-planning`, `po-robot-arch`, six principles, and five `postack-*` skills |
| `agents/` | Two read-only reviewers |
| `rules/` | The physical robot safety rule |
| `hooks/` and `hooks.json` | The startup message for each runtime |
| `models.json` | Default agent for each role |
| `bin/postack.mjs` and `.github/workflows/ci.yml` | Installer CLI and PR safety checks (syntax, JSON, hooks, privacy) |
| `docs/` | These pages |

The `postack-*` skills come from the robotics plugin. The prefix lets both plugins be installed together.

## The startup hook

When a session starts, `session-start.sh` prints a short message that tells the agent when to use `po-mode`. Other work continues as usual.

| Runtime | When on | When off |
|---|---|---|
| Antigravity | JSON with `injectSteps` | `{}` |
| Claude Code and Codex | Plain text | No output |

The environment setting `POSTACK_SESSION_HOOK=off` always turns the message off. Otherwise the hook reads `session hook: off` from the runtime's sheet. If the sheet cannot be read, the message stays on. An unknown runtime name exits with status 2.

The hook does not block robot commands. It sees only the start of a session, so claiming to block them would give a false sense of safety. The operator, the E-stop, and the robot's own limits protect people. postack does not replace them.

## Who does what

Antigravity coordinates and reviews video. Claude writes. Codex checks the work. The [routing table](../skills/po-mode/references/routing.md) lists every role, and `models.json` holds the same roles for tools to read.

The settings sheet can change which runtime does a job. Two rules stay fixed: an author never checks its own work, and only the chief sends commands at L3 to L5 that can move hardware.

Only Antigravity loads the safety rule by itself. Claude Code and Codex reach it through a link in `po-mode`. On those runtimes, an agent that skips `po-mode` also misses the rule.

## Where robot facts live

Limits, serial numbers, and poses belong in each robot repo's [station profile](station-profile.md). The plugin has no hardware defaults for a station. Numbers from past failures describe what happened on one robot, so they must not be reused as limits.

The safety rule does give speed limits for robots with no profile. They do not replace missing vendor limits.

## How the repo stays consistent

GitHub Actions CI (`.github/workflows/ci.yml`) runs `npm run check` (`sh -n` and `node --check`), JSON syntax checks, session-start hook smoke tests, and a privacy and secret scan on every PR. Run `claude plugin validate .` and `agy plugin validate .` to check plugin manifests and components. Automated checks do not prove a playbook is right for your robot; a separate agent and a person do that.
