# postack docs

postack helps coding agents work on robots in safe, checked steps. Choose a page by what you need.

| You want to | Read |
|---|---|
| Install, check, update, or remove the plugin | [Install](install.md) |
| Understand how the plugin works and why | [Architecture](architecture.md) |
| Look up a field in a station profile | [Station profile](station-profile.md) |
| Add a playbook, principle, skill, or pitfall | [Contributing](contributing.md) |
| See the recurring failure modes behind the rules | [Pitfall sheets](../skills/po-mode/references/pitfalls/) |

The plugin has four meta-level laws, fourteen playbooks, six principles, and three curated pitfall sheets. They cover simulator-agnostic sim-to-real work, motion planning and IK in six layers, one directory per Python process, probing a learned policy before retraining it, and structured failure logs that name the device, code, and origin.

To start work on a robot, ask your agent for `/po-help`. To see the six rungs a change climbs, read the [deploy ladder](../skills/po-mode/SKILL.md#deploy-ladder).
