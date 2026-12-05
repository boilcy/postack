# Agent routing

Use this table to choose which agent does each job. It lists the same roles as the plugin's `models.json`. A role is a job, and a runtime is the tool that does it: `agy` is Antigravity, `claude` is Claude Code, and `codex` is Codex. `chief` is the session that coordinates the run, with the operator (the person in charge of the robot) present.

| Role | Default runtime | Why | Orca start |
|---|---|---|---|
| Chief coordinator, ladder owner, operator contact | agy | multimodal; holds the run; reads video and images | the coordinator session |
| Blind video review (postack-blind-video-reviewer) | agy | needs video input; gets only frames or video, no code | `invoke_subagent` read-only plugin agent |
| Authoring: playbooks, skills, drivers, controllers, adapters | claude | coding and prose | `orca orchestration worker-start --agent claude --worktree <wt>` |
| Reflection: incident write-up, new principle, playbook update | claude | judgment and prose | `orca orchestration worker-start --agent claude --worktree <wt>` |
| Adversarial review: read-only, high-recall issue discovery, fault-injection review, predicate audit (postack-deploy-auditor) | codex | adversarial and independent of the author; reports evidenced findings without editing while chief filters noise | `orca orchestration worker-start --agent codex` |
| Hardware-touching command (anything at L3 to L5) | chief | the operator holds the E-stop | never delegated |

## Rules that never change

1. **Hardware stays with the chief.** Only the chief runs a command at L3 to L5 that can move hardware, with the operator at the E-stop. This includes commands at L3 and L4 that should cause no motion. No sheet, task, or fallback changes this rule.
2. **The author never checks its own work.** The reviewer must be a different session that did not write the change. The author's conclusion stays out of the reviewer's kickoff. The reviewer reports evidenced findings read-only and never edits files or expands scope; the chief triages and filters minor findings.
3. **Every kickoff starts with the same line.** Use `Read <path>/worker.md before anything else.`, where `<path>` is the absolute path of the `po-mode` skill folder.
4. **The blind reviewer sees only video or frames.** Do not give it code, logs, or the result you hope to see.
5. **Each writer gets its own worktree.** Two agents never edit the same checkout.

## Before you start a worker

1. Read your runtime's sheet, if it exists. The setup-postack skill lists the paths. A line such as `authoring: codex` replaces that row's runtime. Agents read these lines. No program enforces them.
2. Write the goal, the rung, the playbook path, and the files the worker owns.
3. Start the worker. `worker-start` also needs the task, passed with `--spec`, `--spec-file`, or `--task`:

```sh
orca orchestration worker-start --agent claude --worktree <wt> --spec-file <task-file>
```

Put the kickoff line first in the task file. Orca's name for Antigravity is `antigravity`, so use `--agent antigravity` there.

If this table and `worker-start --help` disagree on a flag, follow the help.

## When the default is not available

| Missing | Use instead |
|---|---|
| Codex, for adversarial review | A second Claude session that did no authoring. Have it follow the postack-deploy-auditor agent file. |
| Claude, for authoring or reflection | Codex writes. A session that did not write the change, in any other runtime, checks it. |
| Antigravity, for blind video review | Any runtime that can view frames, in a new session that gets only frames. If none can, a person reviews. |
| Antigravity, as chief | Any runtime with the operator present. Only one session is chief at a time. |
| Orca | Start the agent with the runtime's own tools. Keep all five rules above. |
| An independent checker | Stop. The check stays open, and the rung does not pass. |

Write each fallback and its reason in the run log.
