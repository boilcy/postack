# Antigravity tool mapping

postack skills use Claude Code tool names. On Antigravity, use this page to find the matching tool. If your session lists a different tool name, use the one in your session.

## Tools

| Claude Code name or action | On Antigravity |
|---|---|
| Read a file | `read_file` |
| Create a file | `write_file` |
| Edit a file | `edit_file` |
| Run a shell command | `run_command`. Use `manage_task` to check, send input to, or stop a background command. |
| Search files | `run_command` with `rg` |
| `Skill`, or `/skill-name` | `read_file` on the skill's `SKILL.md`, using the path in the skills list. Read all of it. |
| `Agent` | `invoke_subagent` |
| Several agents at once | Several `invoke_subagent` calls in one response |
| Wait for an agent | End your turn. The session resumes when the agent reports. |
| `SendMessage` | `send_message` |
| List or stop agents | `manage_subagents` |
| `AskUserQuestion` | `ask_question` |
| Todo list | A `todo.md` file that is not committed |
| Worker in another runtime | `run_command` with `orca orchestration` |

## Choose an agent type

Antigravity loads a plugin agent as read-only when its file has no `tools:` list. Both postack agents are read-only on purpose. They cannot edit files or run commands.

| Job | How to start it |
|---|---|
| Judge a run from video | `TypeName: "postack-blind-video-reviewer"`. Pass only video or frames and the stated goal. |
| Check a change against a playbook | `TypeName: "postack-deploy-auditor"`. Pass the diff, the playbook path, and the saved evidence. |
| Read and report | `TypeName: "research"` |
| Write files or run commands | `TypeName: "self"`, with the file list in the prompt |
| Work in Claude or Codex | `orca orchestration worker-start`, as shown in [routing](routing.md) |

A read-only agent cannot run `npm run check` or `agy plugin validate .`. Have a different session run them and save the output. Then pass that file to the auditor. Use `TypeName: "self"` or a Codex worker for that session, and tell it not to edit files.

`self` and Orca workers can run shell commands, so the hardware rule matters most there. Tell them to use only offline, fake-hardware, or sim commands. The chief runs anything at L3 to L5.

For a writing agent, set `Workspace` to `"branch"` or `"share"`, or name a git worktree in the prompt. Start every kickoff with the line from [routing](routing.md), and expand `~` to the full path first.

## Hook, sheet, and safety rule

- The session hook runs when a session starts. It adds a short message that points to `po-mode`.
- The sheet is `~/.gemini/config/postack.md`. The line `session hook: off` stops the message.
- The [physical robot safety rule](../../../rules/postack-physical-robot-safety.md) loads as a plugin rule. Still read it in full before any step that can move hardware.
- A standing instruction goes in `AGENTS.md` or `GEMINI.md` in the workspace.
