# Install postack

## Quick install and update (`npx`)

Requires Node 20 or later. No clone needed. Run from your robot project root.

By default `--scope project` is active. The installer writes Antigravity to `./.agents/plugins/postack` and Claude Code to project scope (`.claude/settings.json`), leaving `~/.gemini/`, `~/.claude/`, and `~/.codex/` untouched.

```sh
# Install into the current project (Antigravity and Claude Code)
npx -y github:boilcy/postack

# Update the current project install
npx -y github:boilcy/postack --update

# Uninstall from the current project
npx -y github:boilcy/postack --uninstall

# Install globally for your user (Antigravity, Claude Code, and Codex)
npx -y github:boilcy/postack --scope user
```

Add `.agents/plugins/postack` to `.gitignore` if each developer installs locally, or commit it if the team wants it checked in.

Add `--dry-run` to any command to print the plan without changing files or running CLI mutations. Pass `--runtime agy|claude|codex|all` to target specific runtimes instead of auto-detecting.

When `--runtime` is omitted, the installer checks `PATH` and user config folders (`~/.gemini/config`, `~/.claude`). In default `project` scope, if `codex` is on `PATH`, the installer prints a note explaining that Codex plugins only install globally (`--scope user`) and continues with Antigravity and Claude Code. If no runtime can install for the requested scope, it exits with status 1.

## Native CLI install and update (no Node needed)

### Claude Code

Run these inside your project root to keep the install scoped to the project. Change `--scope project` to `--scope user` if you want a global install. Always keep `--scope` on `marketplace remove`, because omitting `--scope` removes the marketplace from every scope.

```sh
# Install (project scope)
claude plugin marketplace add boilcy/postack --scope project
claude plugin install postack@postack --scope project

# Update (project scope)
claude plugin marketplace update postack
claude plugin update postack@postack --scope project

# Uninstall (project scope)
claude plugin uninstall postack@postack --scope project
claude plugin marketplace remove postack --scope project
```

If `claude` is not on `PATH` when running `npx -y github:boilcy/postack --runtime claude`, the installer prints both the scoped `claude plugin` CLI commands and the `/plugin` slash commands to paste inside a Claude Code session.

Verify: start a new session in the project and run `/po-help`.

### Codex

Codex plugins install per user only (`CODEX_HOME`, default `~/.codex`). There is no project-scoped Codex plugin install, so running `npx -y github:boilcy/postack --runtime codex` in default `project` scope exits with status 2.

- For project-only Codex skills without touching global config, run `npx skills add boilcy/postack` (without `-g`).
- For the full user-global Codex plugin, pass `--runtime codex --scope user` or run the native CLI:

```sh
# Install (user-global)
codex plugin marketplace add boilcy/postack
codex plugin add postack@postack

# Update (user-global)
codex plugin marketplace upgrade postack
codex plugin remove postack@postack
codex plugin add postack@postack

# Uninstall (user-global)
codex plugin remove postack@postack
codex plugin marketplace remove postack
```

Verify: `codex plugin marketplace list` shows `postack`, and a new Codex session prints the postack mandate. If the mandate is missing, check `/hooks` for a hook awaiting approval.

### Antigravity

When invoked via `npx`, the installer places a managed copy at `<target>/.agents/plugins/postack` (default `--scope project`) or `~/.gemini/config/plugins/postack` (`--scope user`), marked with `.postack-managed.json`. It never symlinks into npm's ephemeral `_npx` cache.

Verify: start a new Antigravity session in the project; its first step shows the postack mandate.

## How updates work per runtime

- **Antigravity (managed copy).** `npx -y github:boilcy/postack --update` runs a shallow `git clone --depth 1` of `https://github.com/boilcy/postack.git` into a temporary directory, stages the fresh plugin payload with `.postack-managed.json`, and swaps it into place. Fetching directly from GitHub bypasses stale `~/.npm/_npx` caches.
- **Antigravity (symlinked clone).** `--update` prints the checkout path and tells you to run `git pull` there; the symlink already points to the working tree.
- **Claude Code.** Runs `claude plugin marketplace update postack` (or `marketplace add --scope <scope>` if absent from that scope) followed by `claude plugin update postack@postack --scope <scope>` (or `install --scope <scope>` if absent).
- **Codex (`--scope user`).** Runs `codex plugin marketplace upgrade postack`, then removes and re-adds `postack@postack` because Codex executes from a cached copy.

## Local development from a git clone

Clone the repo and install with `--link --local` so Antigravity symlinks directly to your working tree and Claude Code / Codex point their marketplace at your clone:

```sh
# Antigravity into a target project (symlink is the default inside a .git checkout)
node bin/postack.mjs --runtime agy --link --target <repo>

# Antigravity for your user globally
node bin/postack.mjs --runtime agy --link --scope user

# Claude Code in a target project against your local clone
node bin/postack.mjs --runtime claude --local --target <repo>

# Codex (user-global) against your local clone
node bin/postack.mjs --runtime codex --scope user --local
```

After editing the plugin in a local clone:

- **Antigravity (symlink).** Start a new session.
- **Antigravity (managed copy).** Run `node bin/postack.mjs --runtime agy --update --local --target <repo>`.
- **Claude Code.** Run `node bin/postack.mjs --runtime claude --update --local --target <repo>`.
- **Codex.** Run `node bin/postack.mjs --runtime codex --scope user --update --local` to refresh Codex's cached copy.

## Single skills only (`npx skills`)

If you only want individual skills such as `po-motion-planning` or `po-robot-arch`, or want project-only skills for Codex without touching global config:

```sh
npx skills add boilcy/postack
```

Without `-g`, `npx skills add` installs into the current project and leaves global config untouched. `skills.sh` installs individual skills only. It does not install plugin-level rules (`postack-physical-robot-safety.md`), `SessionStart` hooks, or agents.

## Turn the startup message off

Run `setup-postack` and set `session hook: off`, or set `POSTACK_SESSION_HOOK=off` in the environment (which overrides the sheet). Safety rules still apply.

## Installer flags

| Flag | Meaning |
|---|---|
| `--runtime agy\|claude\|codex\|all` | Runtime(s) to target. Omit to auto-detect installed runtimes. |
| `--scope project\|user` | Install into the current project (`project`, default; `repo` is accepted as an alias) or globally for your user (`user`). Codex only supports `user`. |
| `--target <dir>` | Target project directory for `--scope project`. Defaults to the current directory. |
| `--home <dir>` | Override home directory. Also sets `CODEX_HOME` (`<dir>/.codex`) and `CLAUDE_CONFIG_DIR` (`<dir>/.claude`) for isolated runs. |
| `--copy` | Force a managed copy for Antigravity even inside a `.git` checkout. Mutually exclusive with `--link`. |
| `--link` | Force a symlink for Antigravity. Mutually exclusive with `--copy`. |
| `--local` | Use the local checkout path for Claude/Codex marketplaces and `agy --update` instead of GitHub (`boilcy/postack`). |
| `--source <dir>` | Local directory override for `agy --update` (useful for offline updates or testing). |
| `--update` | Update installed plugin(s). Mutually exclusive with `--uninstall`. |
| `--uninstall` | Remove what the installer added. Leaves `postack.md` settings and station profiles in place. |
| `--dry-run` | Print the plan without writing files or running mutating CLI commands. |
| `-h`, `--help` | Print usage text and exit 0. |

Usage errors exit with status 2. Other failures exit with status 1.

## Fix a refused install

The Antigravity installer only replaces or removes a symlink to this checkout or a directory containing `.postack-managed.json` with `"managedBy": "postack"`. If it says `refusing to replace` or `refusing to remove`, inspect the path, move it aside if unneeded, and rerun.

If Claude Code or Codex reports that marketplace `postack` points elsewhere, remove the stale entry (`claude plugin marketplace remove postack --scope project` or `codex plugin marketplace remove postack`) and rerun.
