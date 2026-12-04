<p align="center">
  <img src="assets/postack-icon.svg" width="88" alt="postack">
</p>

<p align="center">
  <a href="README.md">中文</a> · <strong>English</strong>
</p>

# postack

An agent plugin for teams that put code on physical robots. It gives Antigravity, Claude Code, and Codex four meta-level laws, one deploy ladder, fourteen gate playbooks, six principles, a safety rule, and three curated pitfall sheets, all distilled from failures on real stations: drivers that crashed on hardware after passing every mock, stops that never reached the motors, extrinsics that drifted after a bump.

The plugin loads at session start and stays out of the way until a task will command, configure, calibrate, deploy to, or debug a robot. Then it routes the agent through `po-mode`.

What it covers:

- Bringup, vendor drivers, real-time controllers, frames and calibration, motion gates, teleop, and field runs.
- Sim-to-real iteration and parity that work with any simulator: MuJoCo, Isaac Sim or Isaac Lab, Genesis, Sapien or ManiSkill, Newton, Gazebo, or a custom engine.
- Motion planning and IK split into six layers, from global planning down to retiming, so no single solver carries them all.
- Python and ROS 2 apps ([po-robot-arch](skills/po-robot-arch/SKILL.md)) keep real-time control off the process that runs inference, perception, or recording. Plain Python uses one directory per process and an AST import check. ROS 2 uses separate executables and prefers standard messages.
- Layered robotics networking diagnosis ([po-network](skills/po-network/SKILL.md)) with a solve-and-explain workflow covering desktop Codex proxy vs Clash/Mihomo TUN, multi-NIC robot Ethernet routing, ROS 2 DDS and Docker discovery, high-rate UDP drops and clock sync, SSH tunnels, and mesh VPNs.
- Probing a learned policy (VLA, diffusion, RL) with view and input ablations and linear probes before retraining it.
- Structured failure logs that carry the native device code, serial or interface, code origin, state phase, and a monotonic tick, with no swallowed exceptions.

## Install, update, and uninstall

### Project-scoped install by default (`npx`, Node 20+)

Run this from your robot project root. By default it installs into the current project and leaves `~/.gemini/`, `~/.claude/`, and `~/.codex/` untouched.

```sh
# Install into the current project (Antigravity -> ./.agents/plugins/postack, Claude Code -> --scope project / .claude/settings.json)
npx -y github:boilcy/postack

# Update the current project install
npx -y github:boilcy/postack --update

# Uninstall from the current project (leaves your postack.md settings and station profile intact)
npx -y github:boilcy/postack --uninstall

# Opt in to a global user install (including Codex) with --scope user
npx -y github:boilcy/postack --scope user
```

Pass `--runtime agy|claude|codex` to target one runtime, or `--dry-run` to preview the plan without making changes. The installer never replaces or removes a path it did not create. Add `.agents/plugins/postack` to `.gitignore` for a per-developer setup, or commit it so the whole team shares one pinned copy.

### Native CLI (no Node needed)

Claude Code (run inside your project root for project scope; change `--scope project` to `--scope user` for a global install):

```sh
# Install
claude plugin marketplace add boilcy/postack --scope project && claude plugin install postack@postack --scope project
# Update
claude plugin marketplace update postack && claude plugin update postack@postack --scope project
# Uninstall
claude plugin uninstall postack@postack --scope project && claude plugin marketplace remove postack --scope project
```

Codex (Codex plugin CLI installs per user only under `CODEX_HOME`, equivalent to `--scope user`; for project-only skills in Codex without touching global config, use `npx skills add boilcy/postack` below without `-g`):

```sh
# Install (user-global)
codex plugin marketplace add boilcy/postack && codex plugin add postack@postack
# Update (user-global)
codex plugin marketplace upgrade postack && codex plugin remove postack@postack && codex plugin add postack@postack
# Uninstall (user-global)
codex plugin remove postack@postack && codex plugin marketplace remove postack
```

### Single skills only (`npx skills`)

`skills/` sits directly at the repository root. Without `-g`, `npx skills add boilcy/postack` installs into the current project by default and never touches global config:

```sh
npx skills add boilcy/postack     # project-scoped by default; pick skills interactively
npx skills update                 # update installed skills
```

`skills.sh` installs skills only; use `npx -y github:boilcy/postack` or the native Claude Code / Codex plugin commands above for the full bundle with plugin-level rules (`postack-physical-robot-safety.md`), `SessionStart` hooks, and agents.

See [docs/install.md](docs/install.md) for per-runtime details, update mechanics, local checkout setup (`--link --local`), and all installer flags.

## Use postack

Start a new session after installing. Robot tasks route through `po-mode` automatically.

- **Pick a starting point:** run `/po-help`, or describe the task directly:
  - "Preflight this station before today's run."
  - "Take this checkpoint up the deploy ladder."
  - "Triage why the right hand did not move."
- **Configure your station or hook:** run `/setup-postack` to scaffold `.postack/station.yaml` or toggle the startup hook (you can also set `POSTACK_SESSION_HOOK=off` in your environment).

## Feed lessons back (`/po-jiayou`)

At the end of a rough or insightful robotics session, run:

```text
/po-jiayou
```

No extra prompt is needed. `/po-jiayou` mines the session for moments where `postack` missed a gate, misrouted a skill, or failed to prevent a detour, then sorts every finding into three strict levels so the repository stays lean instead of accumulating one-off issue slop:

| Level | What belongs here | Where it goes |
|---|---|---|
| **Meta-level** | Cross-robot laws, falsifiable `Verify` predicates, `Hard stops.`, de-identified failure archetypes, skill trigger fixes | Upstream **PR** (small unambiguous edit) or **Issue** (first-time sighting waiting for second-station corroboration, or design placement) on `boilcy/postack` |
| **Task-level** | Patterns tied to one task family rather than all robots | At most a 1-line index or short note in an existing reference; otherwise stays in your team repo |
| **Device-level** | Specific robot models, SDK versions, calibration values, joint limits, station IDs | **Never upstream.** Outputs pasteable snippets for your repo's `.postack/station.yaml` or `.agents/playbooks/` |

`/po-jiayou` always previews the triage table, checks privacy and size budgets, and asks you to confirm or choose `pr`, `issue`, or `local` before touching git or GitHub. PRs run in an isolated temporary clone and never modify your active robot repo or plugin cache.

## How it works

Every change climbs the ladder one rung at a time: L0 offline contract, L1 integration on fake hardware, L2 sim and replay parity, L3 read-only live, L4 shadow, L5 bounded takeover. Each rung has gate playbooks, and each gate leaves evidence on disk. Commands that can move hardware stay with the coordinating session and an operator at the E-stop.

- [docs/architecture.md](docs/architecture.md): layout, hook contract, agent routing.
- [Pitfall sheets](skills/po-mode/references/pitfalls/): the recurring failure modes behind the playbooks.
- [docs/station-profile.md](docs/station-profile.md): how a team repo declares devices, limits, and cameras.
- [docs/contributing.md](docs/contributing.md): adding a playbook, a pitfall, or a principle.

## Develop

```sh
npm run check              # shell and CLI syntax checks
claude plugin validate .   # Claude Code plugin manifest and components
agy plugin validate .      # Antigravity plugin manifest and components
```

## License

MIT for original work (`LICENSE`). Five skills and one rule are adapted from the robotics plugin by Google LLC under Apache 2.0 (`LICENSE-APACHE-2.0`). See [NOTICE.md](NOTICE.md).
