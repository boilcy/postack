# Process boundary check

This reference provides a stdlib-only Python AST checker for [multiprocess-architecture](../playbooks/multiprocess-architecture.md). Drop it into a robot repository as `<repo>/scripts/check_process_boundaries.py` and run it in CI to enforce:

- One OS process per directory under `procs/` (`procs/control/`, `procs/drivers/`, `procs/policy/`, `procs/perception/`, `procs/recorder/`), with zero cross-process `procs.*`, escaping relative, or dynamic (`__import__`, `importlib`) imports.
- Zero ML, video, network, subprocess, interactive input, or synchronous file-write imports and calls (including aliased symbols) inside real-time directories (`procs/control/` and `procs/drivers/`).
- Pure-data `contracts/` schemas using only stdlib data types, `typing`, and `numpy` (zero vendor SDK, ML, dynamic import, or I/O imports).

## Scope

Static single-file AST analysis verifies direct imports, aliased forbidden symbols, and dynamic-import calls (`__import__`, `importlib`) across `contracts/` and `procs/`. Transitive third-party imports inside helper libraries are caught at runtime with a `sys.modules` assertion on control-process startup plus the 500 ms stall-isolation test in [multiprocess-architecture](../playbooks/multiprocess-architecture.md).

## Starter verifier script

Save the following script as `<repo>/scripts/check_process_boundaries.py`:

```python
#!/usr/bin/env python3
"""CI AST check: enforce one-directory-per-process and real-time import boundaries."""
from __future__ import annotations
import ast, pathlib, sys

RT_PROCS = {"control", "drivers"}
DYNAMIC_IMPORT_ROOTS = {"importlib"}
DYNAMIC_IMPORT_CALLS = {"__import__", "import_module"}
RT_BANNED_ROOTS = {
    "torch", "onnxruntime", "jax", "tensorflow", "transformers",
    "cv2", "av", "imageio", "requests", "httpx", "urllib", "aiohttp", "subprocess", "importlib",
}
RT_BANNED_SYMBOLS = {"FileHandler", "RotatingFileHandler", "VideoWriter", "Manager"}
RT_BANNED_CALLS = {"input", "write_text", "write_bytes"} | RT_BANNED_SYMBOLS | DYNAMIC_IMPORT_CALLS
CONTRACTS_ALLOWED = {"__future__", "array", "collections", "ctypes", "dataclasses", "enum", "math", "numbers", "struct", "types", "typing", "numpy", "contracts"}


def iter_imports(tree: ast.AST, depth: int) -> list[tuple[int, str, str]]:
    found: list[tuple[int, str, str]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found.extend((node.lineno, alias.name, "") for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.level > 0:
                if node.level >= depth:
                    found.append((node.lineno, "." * node.level + (node.module or ""), ""))
            elif node.module in {"procs", "multiprocessing"}:
                found.extend((node.lineno, f"{node.module}.{a.name}", a.name) for a in node.names)
            elif node.module:
                found.extend((node.lineno, node.module, a.name) for a in node.names)
    return found


def collect_aliases(tree: ast.AST) -> dict[str, str]:
    aliases: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                aliases[a.asname or a.name.split(".")[0]] = a.name
        elif isinstance(node, ast.ImportFrom):
            for a in node.names:
                aliases[a.asname or a.name] = a.name
    changed = True
    while changed:
        changed = False
        for node in ast.walk(tree):
            if not isinstance(node, ast.Assign):
                continue
            rhs = node.value
            sym = aliases.get(rhs.id, rhs.id) if isinstance(rhs, ast.Name) else (rhs.attr if isinstance(rhs, ast.Attribute) else "")
            if not sym:
                continue
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and aliases.get(tgt.id) != sym:
                    aliases[tgt.id] = sym
                    changed = True
    return aliases


def check_calls(rel: pathlib.Path, tree: ast.AST, aliases: dict[str, str], is_rt: bool, fix_hint: str) -> list[str]:
    errs: list[str] = []
    banned_calls = RT_BANNED_CALLS if is_rt else DYNAMIC_IMPORT_CALLS
    banned_refs = (RT_BANNED_SYMBOLS | DYNAMIC_IMPORT_CALLS) if is_rt else DYNAMIC_IMPORT_CALLS
    call_funcs = {node.func for node in ast.walk(tree) if isinstance(node, ast.Call)}
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            fn = node.func
            raw = fn.id if isinstance(fn, ast.Name) else (fn.attr if isinstance(fn, ast.Attribute) else "")
            name = aliases.get(raw, raw) if isinstance(fn, ast.Name) else raw
            if name in banned_calls:
                detail = f"{raw} -> {name}" if raw != name else name
                errs.append(f"BOUNDARY_ERROR {rel}:{node.lineno} forbidden call '{detail}()' -> {fix_hint}")
            elif is_rt and name == "open":
                is_builtin = isinstance(fn, ast.Name) or (
                    isinstance(fn, ast.Attribute) and isinstance(fn.value, ast.Name) and aliases.get(fn.value.id, fn.value.id) == "builtins"
                )
                pos = node.args[1] if is_builtin and len(node.args) > 1 else (node.args[0] if not is_builtin and node.args else None)
                mode = next((kw.value for kw in node.keywords if kw.arg == "mode"), pos)
                if isinstance(mode, ast.Constant) and isinstance(mode.value, str) and any(c in mode.value for c in "wax+"):
                    errs.append(f"BOUNDARY_ERROR {rel}:{node.lineno} forbidden call 'open(..., {mode.value!r})' -> move file writes to procs/recorder/ via contracts/")
        elif node not in call_funcs and isinstance(node, ast.Name) and node.id in aliases and aliases[node.id] in banned_refs:
            errs.append(f"BOUNDARY_ERROR {rel}:{node.lineno} forbidden symbol alias '{node.id} -> {aliases[node.id]}' -> {fix_hint}")
        elif node not in call_funcs and isinstance(node, ast.Attribute) and node.attr in banned_refs:
            errs.append(f"BOUNDARY_ERROR {rel}:{node.lineno} forbidden symbol reference '{node.attr}' -> {fix_hint}")
    return errs


def check_file(root: pathlib.Path, path: pathlib.Path) -> list[str]:
    rel, parts = path.relative_to(root), path.relative_to(root).parts
    if not parts or parts[0] not in {"contracts", "procs"}:
        return []
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(rel))
    aliases = collect_aliases(tree)
    errs: list[str] = []
    if parts[0] == "contracts":
        hint = "keep contracts/ pure data (stdlib/numpy/typing) and move logic to procs/"
        for line, mod, sym in iter_imports(tree, len(parts)):
            if mod.startswith(".") or mod.split(".")[0] not in CONTRACTS_ALLOWED or sym in DYNAMIC_IMPORT_CALLS:
                errs.append(f"BOUNDARY_ERROR {rel}:{line} forbidden import '{mod}' -> {hint}")
        return list(dict.fromkeys(errs + check_calls(rel, tree, aliases, False, hint)))
    if len(parts) < 3:
        return []
    proc, is_rt = parts[1], parts[1] in RT_PROCS
    hint = "move to procs/policy/ or communicate via contracts/" if is_rt else "use static imports within the same process or communicate via contracts/"
    for line, mod, sym in iter_imports(tree, len(parts) - 1):
        segs = mod.split(".")
        target = mod if not sym or mod.endswith(f".{sym}") else f"{mod}.{sym}"
        if mod.startswith(".") or (segs[0] == "procs" and (len(segs) == 1 or segs[1] != proc)):
            errs.append(f"BOUNDARY_ERROR {rel}:{line} forbidden import '{mod}' -> {hint}")
        elif segs[0] in DYNAMIC_IMPORT_ROOTS or sym in DYNAMIC_IMPORT_CALLS:
            errs.append(f"BOUNDARY_ERROR {rel}:{line} forbidden dynamic import '{target}' -> {hint}")
        elif is_rt and (segs[0] in RT_BANNED_ROOTS or mod.startswith(("multiprocessing.Manager", "multiprocessing.managers")) or sym in RT_BANNED_SYMBOLS):
            errs.append(f"BOUNDARY_ERROR {rel}:{line} forbidden import '{target}' -> {hint}")
    return list(dict.fromkeys(errs + check_calls(rel, tree, aliases, is_rt, hint)))


def main(argv: list[str]) -> int:
    root = pathlib.Path(argv[1] if len(argv) > 1 else ".").resolve()
    errors = [e for b in ("contracts", "procs") if (root / b).is_dir() for py in sorted((root / b).rglob("*.py")) for e in check_file(root, py)]
    if errors:
        print("\n".join(errors))
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

## Expected failure format

When the verifier rejects a file, every error line names the file, line, offending import or call, and the required structural fix so an agent or developer can resolve it without guessing:

```text
BOUNDARY_ERROR procs/control/loop.py:3 forbidden import 'torch' -> move to procs/policy/ or communicate via contracts/
BOUNDARY_ERROR procs/control/loop.py:4 forbidden import 'procs.policy' -> move to procs/policy/ or communicate via contracts/
BOUNDARY_ERROR contracts/state.py:2 forbidden import 'requests' -> keep contracts/ pure data (stdlib/numpy/typing) and move logic to procs/
```

## Usage and seeded-failure check

Run the checker in CI, and verify the gate is live with a temporary seeded violation:

```bash
python3 scripts/check_process_boundaries.py .
printf 'import torch\nimport procs.policy\n' > procs/control/_boundary_probe.py
python3 scripts/check_process_boundaries.py . && { echo "GATE BROKEN"; rm -f procs/control/_boundary_probe.py; exit 1; }
rm -f procs/control/_boundary_probe.py
python3 scripts/check_process_boundaries.py .
```

If your repository names the shared schema directory `ipc/` instead of `contracts/`, replace `"contracts"` in `CONTRACTS_ALLOWED`, `check_file`, and `main`. Never add vendor SDKs, ML frameworks, or network libraries to `CONTRACTS_ALLOWED`.
