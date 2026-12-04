# ROS 2 blocking and layout

`package.xml` is a build and dependency boundary, not an OS process. One executable is one process. A `ComposableNodeContainer` puts several nodes in that same process, so they share a crash, a memory stall, and, under `rclpy`, the GIL. RT control and hardware bus I/O need their own executable. Non-RT work that does not own an actuator bus, such as camera decode beside vision preprocessing, may share a container when a stall cannot miss a control deadline.

## Executors and callbacks

Do not call `spin_until_future_complete`, `future.result()`, heavy inference, or synchronous disk or network I/O inside a `SingleThreadedExecutor` timer or subscription callback. The callback holds the executor: timers starve, and a future that needs this executor deadlocks.

Separate slow callbacks from fast timers with a `MultiThreadedExecutor` and an explicit `MutuallyExclusiveCallbackGroup` or `ReentrantCallbackGroup`, or move the slow work off-thread. Prefer a separate OS process when the work is Python (the GIL still stalls in-process callbacks) or when a crash must not take down control.

## ros2_control boundary

Keep `controller_manager` and the `HardwareInterface` update in C++ and RT-clean: no allocation, no blocking lock, no log, disk, or network I/O. Bridge to a Python policy or teleop node with a topic or a latest-wins buffer. Never call `rclpy` inside the RT update.

## Messages and bringup

Use `sensor_msgs`, `geometry_msgs`, `trajectory_msgs`, `control_msgs`, and `std_msgs` first. Add a pure `*_msgs` package only when those cannot carry the contract (chunked actions with epoch and sequence, or a custom tactile array). It may depend on interface packages and rosidl or ament generators, not on a node, SDK, or ML runtime. Keep launch, QoS, and composition in a thin bringup package, not in a driver or a policy.

## Dependency DAG check

Save this stdlib script as `<repo>/scripts/check_package_dag.py`. It skips `build/`, `install/`, and `log/`. Names split on `_`. RT tokens are `control`, `controller`, `controllers`, `driver`, `drivers`, `hardware`, and `rt` (a `*_msgs` name is not RT). Slow tokens are `policy`, `ml`, `inference`, `perception`, `ui`, `gui`, `recorder`, `vla`, and `vision`. It flags an RT `depend`, `build_depend`, `build_export_depend`, or `exec_depend` on a slow package, and a `*_msgs` dependency that is not an interface package. `test_depend` is ignored.

```python
#!/usr/bin/env python3
"""Flag RT packages that depend on slow work, and *_msgs packages that depend on runtime nodes."""
from __future__ import annotations
import re, sys, xml.etree.ElementTree as ET
from pathlib import Path

# Role tokens are split on "_". A *_msgs package is an interface, never an RT package.
DEP_RE = re.compile(r"<(depend|build_depend|build_export_depend|exec_depend)(?:\s[^>]*)?>\s*([^<]+?)\s*</\1>")
IFACE_OK = {"builtin_interfaces", "rosidl_default_generators", "rosidl_default_runtime", "rosidl_cmake", "ament_cmake", "ament_cmake_ros"}
RT = {"control", "controller", "controllers", "driver", "drivers", "hardware", "rt"}
SLOW = {"policy", "ml", "inference", "perception", "ui", "gui", "recorder", "vla", "vision"}


def parts(name: str) -> set[str]:
    return set(name.strip().split("_"))


def iface(name: str) -> bool:
    return name in IFACE_OK or name.endswith(("_msgs", "_interfaces", "_srvs", "_actions"))


def main(argv: list[str]) -> int:
    root = Path(argv[1] if len(argv) > 1 else ".").resolve()
    errors: list[str] = []
    for xml in sorted(root.rglob("package.xml")):
        rel = xml.relative_to(root)
        if any(part in {"build", "install", "log"} for part in rel.parts):
            continue
        text = xml.read_text(encoding="utf-8")
        try:
            ET.fromstring(text)
        except ET.ParseError as exc:
            errors.append(f"DAG_ERROR {rel}:1 malformed package.xml ({exc})")
            continue
        hit = re.search(r"<name>\s*([^<]+?)\s*</name>", text)
        name = hit.group(1).strip() if hit else xml.parent.name
        rt = not name.endswith("_msgs") and bool(parts(name) & RT)
        for n, line in enumerate(text.splitlines(), 1):
            found = DEP_RE.search(line)
            if not found:
                continue
            dep = found.group(2).strip()
            if rt and parts(dep) & SLOW:
                errors.append(f"DAG_ERROR {rel}:{n} RT package '{name}' depends on slow package '{dep}'")
            if name.endswith("_msgs") and not iface(dep):
                errors.append(f"DAG_ERROR {rel}:{n} msgs package '{name}' depends on runtime package '{dep}'")
    if errors:
        print("\n".join(errors))
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
```

Each `DAG_ERROR` line names the manifest, the line, and the dependency. A clean tree exits 0. A seeded slow dependency exits non-zero. Delete the seed afterward.
