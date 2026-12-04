# Contribute to postack

Use these steps to change the plugin. Work on a branch.

## Guided session-end flow

Run `/po-jiayou` (no prompt needed) at the end of a robotics session to mine friction, enforce the meta-level, task-level, and device-level split, run `npm run check` (and plugin validation when available) in an isolated clone, and open a filtered PR or Issue to `boilcy/postack`. First-time sightings that still need second-station corroboration go through a de-identified Issue instead of bloating a playbook or pitfall sheet.

## Two tiers: playbooks and pitfalls

postack keeps two kinds of content apart.

- **Playbooks stay universal and meta-level.** Each is 25 to 45 lines and applies the four laws in `po-mode` to one kind of work. It holds no historical stories, station numbers, or incident lists.
- **Pitfalls are recurring, cross-station failure modes.** Only a failure mode that has recurred and applies beyond one station earns one line in a sheet under `skills/po-mode/references/pitfalls/`. Each sheet stays at or under 5,000 bytes. A one-off story stays in the team repo.

## Report a new failure mode

1. Write what failed, the number that shows it, and the layer whose contract broke.
2. Remove names, private addresses, home folders, conversation IDs, and links to private documents.
3. Send it to the chief as a proposed pitfall. The chief decides whether it recurs across stations and earns a line.

The owner is the playbook for the lowest layer whose contract broke, in this order: transport and bringup, vendor driver and SDK, RT controller, frames and motion, teleop and policy, app and data. A downstream playbook does not re-check an upstream contract. Its **When.** line names the upstream Verify items as a precondition, for example "each hand driver passes vendor-driver V13 and V14".

## Add a pitfall

1. Pick the sheet for its domain: `hardware-and-middleware`, `control-and-motion`, or `sim2real-and-policy`.
2. Add one table row: `Failure mode | What breaks | Check`. Use role nouns such as brakeless arm, depth camera, vendor SDK, or embedded robot PC. Never use a product or model name, SDK version, interface name, joint name, station number, or internal project or task name. Those belong only in the team repo's `.agents/playbooks/` and `.postack/station.yaml`.
3. If the row duplicates an existing archetype, sharpen that row instead. If the sheet would pass 5,000 bytes, merge or drop the weakest row.

## Change a playbook

1. Name the law in `po-mode` the change applies and the agent action it changes.
2. Add a step and a Verify item that would catch the failure mode.
3. Make the Verify item a pass/fail predicate: a command with its expected exit or output, or a measured value compared with a named station-profile bound or an exact count (for example, 0 NaN). "Report", "record", or "list X" with no bound is evidence capture. Put it in a numbered step, not in Verify. If the item checks a direction, sign, frame, or guard, add a case showing it fails on known-bad input. `teleop-retarget` V2 ("Probe can fail") is the model.
4. Take limits from the station profile. Never copy a number from a past failure.

A playbook has no frontmatter. It starts with a `###` heading and keeps this order: **When.**, optional **Invariants.**, **Verify.**, **Hard stops.**, the numbered steps, **Pitfalls.** (one line pointing to `references/pitfalls/<domain>.md`), then **Reply:**. Keep the Verify items and the action steps in separate blocks.

## Add a playbook or principle

1. Name the agent action it changes that no existing playbook, Hard stop, safety rule, or `po-mode` Non-negotiable already forces. If it fits in one sentence, add it to the `po-mode` Non-negotiables instead. Never aim for a count or copy another plugin's layout.
2. Agree on the name with the chief.
3. Add the file. A principle goes in `skills/<name>/SKILL.md`, needs `user-invocable: false`, and has a limit of 2,000 bytes.
4. Add it to the indexes in both `po-mode` and `po-help`.

Playbooks for one robot belong in that team's repo, in `.agents/playbooks/`. They can add to a bundled playbook, but they cannot remove a Hard stop.

## Change a copied skill or rule

Files named `postack-*` come from the robotics plugin. Keep their license headers and the "Adapted from" line. Record changes in `NOTICE.md`, and keep the installed copy of that file identical.

## Change agent roles

Change `models.json` and the routing table together. The role names must match exactly. Do not move hardware commands away from the chief.

## Write clearly

Use short sentences and plain words. Start with what the reader needs to do. Use sentence case for headings, straight quotes, and no long dashes or emoji. Keep each page to one purpose.

Never include a private address, email, home path, conversation ID, or secret. Never invent a hardware value.

## Write from a source

Keep the concept the reader needs and drop the tutorial. A tool gets one line: the problem it solves and a link to its official docs. Do not include install commands, flags, or setup recipes. Do not copy single-purpose scripts or code from a source. Link the pinned upstream file instead. Vendoring a `postack-*` skill needs chief approval and a `NOTICE.md` entry, and it must fit the team's stack.

## Check your change

1. Run syntax and CLI checks:

   ```sh
   npm run check
   ```

2. Validate plugin manifests and components with the installed CLIs:

   ```sh
   claude plugin validate .
   agy plugin validate .
   ```

   GitHub Actions CI also runs syntax, JSON, session-hook smoke, and privacy/secret checks on every PR.

3. Fix every finding.
4. Commit with `type(scope): subject`.
5. Ask a different agent or person to check the change. The reviewer checks every formula, feasibility claim, and guarantee against a cited source or a small numeric boundary case (a joint at its limit, previous velocity at the acceleration cap), and every command target against the tool's docs. A curve shape or symptom is a diagnostic lead, never a proven cause.

Do not test a change by moving a robot. The chief does that through the ladder, with the operator present.
