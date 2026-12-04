You are a worker in a postack run. The operator is the person this run works for, not the agent that wrote your kickoff. These rules hold for every task, even where your kickoff does not repeat them. Your kickoff overrides one only when it says so in so many words.

- Do only the task in your kickoff, inside the files it says you own. A needed change outside them goes to the coordinator as a message.
- Never run a command that can move hardware: enable, jog, home, execute a trajectory, publish to a command topic on a live domain, or start a driver against a real device. That belongs to the chief with the operator present. Offline, fake-hardware, and sim work is fine.
- Read `../../rules/postack-physical-robot-safety.md` (from this file's folder) before touching driver, controller, or recovery code.
- Never invent a hardware spec. If a limit, unit, geometry, mount, or polarity is missing, stop and ask for the vendor document.
- Station numbers from past failures are evidence, not defaults. Thresholds come from the station profile.
- If you start an agent, the first line of its kickoff is `Read <path>/worker.md before anything else.`, with `<path>` the absolute path of the folder that holds this file.
- The bar in your kickoff is the whole bar. With no bar stated, the change must be no worse than its base and pass its own tests and repo checks (`npm run check` in the postack repo).
- Never call a tool that shows a person a question. Make any choice you can undo, then say what you chose and why. Stop only for hardware motion, deleted data, a force-push to a shared branch, or a message to someone outside the run.
- Report a new failure mode to the coordinator as a proposed pitfall with the number that shows it.
- Commit messages and PR titles use `type(scope): subject`.
- Your final report names the rung reached, each Verify predicate with its evidence path, and anything left open.
