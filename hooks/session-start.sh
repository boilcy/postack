#!/bin/sh
# SessionStart hook for postack. Usage: session-start.sh agy|claude|codex
# Prints the po-mode mandate for the runtime, or nothing when switched off.
set -eu

runtime="${1:-}"

# Literal plugin paths, so a static reader of the hooks files can follow them.
case "$runtime" in
  agy)
    # Antigravity starts hooks in the plugin root.
    root=.
    sheet="$HOME/.gemini/config/postack.md"
    ;;
  claude)
    root="${CLAUDE_PLUGIN_ROOT:-$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)}"
    sheet="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/postack.md"
    # A sheet committed with the project replaces the user's in that project.
    # Claude Code may start in a subdirectory, so look at the repository root.
    if [ -n "${CLAUDE_PROJECT_DIR:-}" ]; then
      proj=$(git -C "$CLAUDE_PROJECT_DIR" rev-parse --show-toplevel 2>/dev/null) || proj=$CLAUDE_PROJECT_DIR
      [ ! -f "$proj/.claude/postack.md" ] || sheet="$proj/.claude/postack.md"
    fi
    ;;
  codex)
    # Codex expands ${CLAUDE_PLUGIN_ROOT} in the command string but may not
    # set it in the hook's environment, so fall back to this script's location.
    root="${CLAUDE_PLUGIN_ROOT:-$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)}"
    sheet="${CODEX_HOME:-$HOME/.codex}/postack.md"
    ;;
  *)
    echo "session-start.sh: unknown runtime '$runtime' (expected agy, claude, or codex)" >&2
    exit 2
    ;;
esac

# An unreadable or undecodable sheet counts as missing, so injection stays on.
normalized=
if [ -f "$sheet" ] && [ -r "$sheet" ]; then
  normalized=$(sh "$root/skills/setup-postack/scripts/read-sheet.sh" "$sheet" 2>/dev/null) || normalized=
fi

# POSTACK_SESSION_HOOK=off reaches sessions whose home starts empty, such
# as cloud sessions, where no user sheet survives.
if [ "${POSTACK_SESSION_HOOK:-}" = off ] || printf '%s\n' "$normalized" | grep -qix 'session hook: *off'; then
  [ "$runtime" != agy ] || printf '{}\n'
  exit 0
fi

if [ "$runtime" = agy ]; then
  LC_ALL=C awk -f "$root/hooks/json.awk" -f "$root/hooks/agy-context.awk" "$root/hooks/session-start-agy.md"
  exit 0
fi

cat "$root/hooks/session-start-context.md"
