---
name: setup-postack
description: Use when turning the postack session hook on or off, overriding agent routing for one runtime, or creating a station profile in a robot repo. Writes the per-runtime sheet (postack.md in the runtime's config folder, or .claude/postack.md in a project), checks it with scripts/read-sheet.sh, and starts .postack/station.yaml from a template.
---

# Setup postack

This skill can do two jobs: write the settings sheet, or start a station profile. Ask which one the user wants, or both. It never opens a device or moves a robot.

On Antigravity, resolve tool names through [agy-tools](../po-mode/references/agy-tools.md). On Codex, use [codex-tools](../po-mode/references/codex-tools.md). A dispatched worker must not ask the user questions. If a choice is missing, it asks its coordinator.

## Write the settings sheet

### 1. Choose the sheet

| Runtime | Sheet |
|---|---|
| Antigravity | `~/.gemini/config/postack.md` |
| Claude Code, all projects | `${CLAUDE_CONFIG_DIR:-~/.claude}/postack.md` |
| Claude Code, one project | `.claude/postack.md` at the repository root |
| Codex | `${CODEX_HOME:-~/.codex}/postack.md` |

On Claude Code, ask whether to change the sheet for all projects or for this project. A project sheet replaces the user sheet. The two are not combined, so the project sheet must contain every setting it needs.

Done when you have one full path, with `~` and variables replaced.

### 2. Read what is there

If the sheet exists, run `sh scripts/read-sheet.sh <sheet>` from this folder and show the user the result. If the command fails, show the error and ask before you replace the file. Keep lines you do not recognize.

Done when you know each current setting, or know that the file does not exist.

### 3. Ask for the choices

Use `AskUserQuestion`.

- `session hook` is `on` or `off`. The default is `on`.
- Each routing line is optional. With no line, the default in [routing](../po-mode/references/routing.md) applies.

| Sheet key | Allowed values | Default |
|---|---|---|
| `chief` | `agy`, `claude`, `codex` | `agy` |
| `blind-video-review` | `agy`, `claude`, `codex` | `agy` |
| `authoring` | `agy`, `claude`, `codex` | `claude` |
| `reflection` | `agy`, `claude`, `codex` | `claude` |
| `defensive-verification` | `agy`, `claude`, `codex` | `codex` |

The keys are the role `id` values in the plugin's `models.json`. There is no key for hardware commands. They always stay with the chief, and the operator must be present.

If the user picks the same runtime for authoring and verification, explain that two separate sessions are still required. The chosen blind reviewer must be able to view frames.

Done when the user has chosen each changed line.

### 4. Write and check

Show the final text before you save it. Use one `key: value` per line, with no bullet or code fence:

```text
# postack settings

session hook: on
authoring: claude
defensive-verification: codex
```

Save the file as UTF-8. Then run the reader again and check that each line comes back unchanged.

Done when the reader exits 0 and prints every chosen line.

### 5. Say what takes effect

- The hook reads the sheet when a session starts, so tell the user to open a new session.
- The hook reads only the `session hook` line. Agents read the routing lines when they follow `po-mode`. No program enforces those lines.
- Setting `POSTACK_SESSION_HOOK=off` in the environment turns the hook off, whatever the sheet says. Use it, or a committed Claude project sheet, for a cloud session that starts with an empty home folder.
- An unreadable sheet leaves the hook on.
- Turning the hook off does not turn off any safety rule. It only removes the startup message.

## Start a station profile

### 1. Choose the robot repo

Confirm the robot repo and the station with the user. Find the repo root with `git rev-parse --show-toplevel`. Do not put a profile in the postack repo.

If `.postack/station.yaml` exists, do not replace it. Read it, list its null fields, and ask which ones to fill.

Done when you have the repo root and know whether the profile exists.

### 2. Copy the template

For a new profile, copy only the YAML block from [the template](references/station-profile-template.md) to `.postack/station.yaml`. Leave every value null.

Done when the file parses as YAML.

### 3. Fill in known facts

Ask for the device list and the vendor documents. Fill in a value only when you can cite one of these:

- a vendor document, with its revision and page
- a saved measurement, with its file and date
- a fact the operator states about the station, such as a serial number or cable name

The operator's memory is not a source for a limit, speed, brake, unit, or direction. Ask for the document. Do not scan a live bus or start a driver to find a value.

Done when every filled number has a source, and every unknown value is still null.

### 4. Report what is missing

List each null field, the device it belongs to, and the document or measurement that would fill it. Put brake type, joint limits, speed limits, and park pose first. A playbook that needs a null value stops there.

Done when the user has the list. Leave committing the file to the user.
