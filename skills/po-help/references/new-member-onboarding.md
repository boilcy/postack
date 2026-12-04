# New member orientation

## Hardware and transport

A station has multi-DoF arms, dexterous hands or grippers, and RGB-D cameras. Name the transport before any SDK call.

USB devices are pinned by a udev rule (serial or hardware id) to a stable path. Never trust `/dev/ttyUSB*` or plug order. Match each camera by serial.

Ethernet uses a dedicated robot subnet. Record the switch, port, and address plan in the station profile. A dark switch or a cable in the wrong station looks like an SDK failure.

A fault light is a stop. Lamp meaning is vendor-specific. An arm with no brakes can fall. Recovery: [field-run-recovery](../../po-mode/playbooks/field-run-recovery.md).

Next: [bringup-preflight](../../po-mode/playbooks/bringup-preflight.md) before the first process opens a transport.

## Calibration scope

Calibrate only the quantity the task uses, in this order. Redo a row when its trigger is true. Tolerances come from the station profile.

| Step | Quantity | Redo when |
|---|---|---|
| 1 | Joint homing, so encoder zero matches the model | Lost zero, a joint fault, or the arm will not enable |
| 2 | Flange and TCP offset, with nothing touching | New tool or fingers, or samples taken under contact |
| 3 | Camera intrinsics for that serial and resolution | New camera, new resolution, or the serial does not match |
| 4 | Hand-eye extrinsics, camera versus flange or base | Camera or mount moved, or the URDF mount changed |
| 5 | Tactile or force-torque tare, unloaded | Before a force-using run, after a remount, or after drift |

A fit from gravity alone does not give yaw. A one-camera workspace cache is not per-arm hand-eye.

Next: [frames-and-calibration](../../po-mode/playbooks/frames-and-calibration.md). The one-camera cache is [postack-workspace-calibration](../../postack-workspace-calibration/SKILL.md). Moving capture is L3c: chief only, operator at the E-stop.

## Dev workflow and tools

A shared tmux session stays visible after SSH drops ([bringup-preflight](../../po-mode/playbooks/bringup-preflight.md), [tmux](https://github.com/tmux/tmux/wiki)). direnv loads each repo env ([direnv](https://direnv.net/)); a proxy or the wrong `ROS_DOMAIN_ID` sends DDS off the robot LAN. x-cmd is CLI utilities without sudo ([x-cmd](https://x-cmd.com/)). Git worktrees keep a live checkout put; bags, checkpoints, and secrets stay out of git ([Git](https://git-scm.com/doc)). Debug from plotted MCAP and overlays, not printed numbers ([visual-and-timeline-debug](../../po-mode/references/visual-and-timeline-debug.md)); check data before training ([data-collection-gate](../../po-mode/playbooks/data-collection-gate.md)).

## Network, proxy and remote

Clash TUN forces traffic through a virtual NIC. Fake-ip answers DNS inside the proxy. Bypass every robot subnet and mesh VPN range, or the robot LAN, ROS 2 DDS, and Docker builds miss their peers.

Tailscale, ZeroTier, and EasyTier reach a lab host from another site. Exclude the mesh range from TUN, and keep mesh DNS off robot names. Keep the mesh off the robot LAN.

Next: [po-network](../../po-network/SKILL.md) for layered, solve-and-explain diagnosis of desktop proxy vs Clash TUN, multi-NIC robot Ethernet, ROS 2 DDS, Docker, UDP drops, clocks, and mesh VPNs.

Tools: [Mihomo](https://github.com/MetaCubeX/mihomo), [Tailscale](https://tailscale.com/kb/), [ZeroTier](https://docs.zerotier.com/), [EasyTier](https://github.com/EasyTier/EasyTier).
