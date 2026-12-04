# Codex tool mapping

postack skills use Claude Code tool names. On Codex, use this page to find the matching tool. Tool names differ between Codex versions. If your session lists a different name, use the one in your session.

## Tools

| Claude Code name or action | On Codex |
|---|---|
| Read or search files | `shell` with `cat`, `sed`, or `rg` |
| Create or edit a file | `apply_patch` |
| Run a shell command | `shell` |
| `Skill`, or `/skill-name` | Follow the skill that Codex loads. If it does not load, read its `SKILL.md` in full. |
| `Agent` | `spawn_agent`, if the session has it |
| Wait for an agent | `wait_agent` |
| Todo list | `update_plan` |
| `AskUserQuestion` | Ask in plain text and wait |
| Worker in another runtime | `shell` with `orca orchestration` |

Run `codex features list` to see whether multi-agent features are on. If `spawn_agent` is missing, use `orca orchestration worker-start` as shown in [routing](routing.md). If neither works, do writing work yourself, and leave any required independent check open.

## Agents

Codex does not load the plugin's agent files. To use one, start an agent that reads the file first:

- [postack-deploy-auditor](../../../agents/postack-deploy-auditor.md) checks a change against one playbook.
- [postack-blind-video-reviewer](../../../agents/postack-blind-video-reviewer.md) judges a run from video or frames. Use it only if the session can view images.

Start every kickoff with the line from [routing](routing.md). Tell read-only agents not to edit files. Give each writing agent its own worktree. No worker or spawned agent runs a hardware command at L3 to L5.

## Check a change without editing it

Codex checks work by default. Follow these steps when you did not write the change:

1. Record the base commit and the commit you are checking. Use a clean worktree at that commit.
2. Read the diff and the gate playbook. Do not read the author's conclusion.
3. In the postack repo, run `npm run check` (and plugin validation when available). In a robot repo, run the commands in the playbook's Verify section that need no hardware. Save the output and exit codes.
4. For each Verify item, look for a command, a measured value, or a file. Mark the item as pass, fail, or unverifiable.
5. Look for a way to make it fail: a stop that errors, a late message, a missing joint, a NaN, or a reconnect. Use fake hardware or sim only.
6. Report each problem with its file, line, evidence, and the input that causes it. Do not fix it. The author fixes it, and you check again.

An item that needs live hardware is checked from evidence the chief saved. With no saved evidence, it is unverifiable, and the rung does not pass.

## Update the installed plugin

Codex runs a copy in `$CODEX_HOME/plugins/cache`, so edits in the repo do not reach it. Never edit the copy. From the repo root, run:

```sh
node bin/postack.mjs --runtime codex --uninstall
node bin/postack.mjs --runtime codex --local
```

Then start a new session.

## Hook, sheet, and safety rule

- The session hook prints a short message that points to `po-mode`. If no message appears, check whether Codex is waiting for you to approve the hook in `/hooks`.
- The sheet is `${CODEX_HOME:-~/.codex}/postack.md`. The line `session hook: off` stops the message.
- Codex does not load plugin rules. Read the [physical robot safety rule](../../../rules/postack-physical-robot-safety.md) in full before any step that can move hardware.
- A standing instruction goes in `AGENTS.md`.
