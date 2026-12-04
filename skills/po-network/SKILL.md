---
name: po-network
description: Layered robotics networking diagnosis and solve-and-explain repair. Use when desktop Codex or an IDE proxy (~/.codex/.env) fails external APIs, Clash/Mihomo TUN breaks intranet, robot LAN, SSH, or Docker, robot Ethernet kills internet on a multi-NIC host, ROS 2 DDS nodes or topics vanish across hosts or containers, high-rate camera, LiDAR, or teleop UDP drops frames, policy servers fail on bind address or clock skew, or mesh VPNs (Tailscale, ZeroTier, EasyTier) and SSH tunnels lag or hijack DNS.
---

# Robotics networking

Network bugs on a robot host look like SDK timeouts, empty `ros2 topic list`, dropped camera frames, or dead coding agents. Fix every defect at the lowest broken layer (Law 2: Conserve boundaries in [po-mode](../po-mode/SKILL.md)) instead of stacking proxy toggles or DDS workarounds on top.

## Core method: solve and explain

Follow a solve-and-explain ("边解决边说明") cadence from first probe to final check:

1. **Never toggle blindly.** Do not ask the user to flip TUN, restart NetworkManager, or swap cables before proving which layer broke.
2. **Teach while probing.** For every diagnostic command, state in 1-2 plain sentences (a) which layer we are probing and why, and (b) what the raw output means in plain terms so the operator builds the mental model while fixing it.
3. **Read-only diagnosis first; explain every edit.** Prove the failing layer with read-only commands first. Before editing any config (`~/.codex/.env`, Clash/Mihomo YAML, Netplan/NetworkManager, CycloneDDS/FastDDS XML, firewall, Docker), show the exact diff and explain each line. Never print secrets or tokens from env files.
4. **Robot safety rule.** Never bounce, restart, or reconfigure a robot-facing NIC, switch, or firewall while physical hardware is armed, moving, or unparked. Follow [postack-physical-robot-safety.md](../../rules/postack-physical-robot-safety.md); L3 hardware transport sign-off stays in [bringup-preflight](../po-mode/playbooks/bringup-preflight.md).
5. **Verify both sides.** Never declare done until both paths pass together (for example external API and intranet/robot LAN, or DDS discovery and internet).
6. **Close with a 3-bullet recap:** `What broke`, `Why it happened`, and `What changed so it stays fixed`.

## Symptom to starting layer

Match the symptom to its starting layer, then walk downward if the probe implicates a lower layer.

| Symptom | Start here | Next if clean |
|---|---|---|
| Desktop Codex or GUI agent cannot reach external API, or Clash/Mihomo TUN breaks intranet, robot LAN, SSH, or Docker | Layer 3.5 (proxy, TUN, fake-ip DNS) | Layer 3 (routes) |
| Plugging in robot Ethernet kills internet, or robot IP is unreachable on a multi-NIC host | Layer 3 (routes, metric, `rp_filter`) | Layer 1-2 (link, MTU) |
| ROS 2 nodes or topics are invisible across machines or containers (`ros2 topic list` empty or partial) | Layer 5 (DDS pin, domain, Docker) | Layer 3.5 / Layer 4 |
| High-rate camera, LiDAR, or teleop UDP stream drops frames or spikes latency | Layer 4 (UDP drops, buffers) | Layer 1-2 (speed, MTU, Wi-Fi) |
| Policy server or inference host (`127.0.0.1` vs NIC IP) fails with connection refused, timeout, or clock-skew rejection | Layer 4 (bind address, firewall) | Layer 5 (clocks) |
| Remote lab access or mesh VPN (Tailscale, ZeroTier, EasyTier) is slow (relay), hijacks DNS, or fails over SSH | Layer 6 (mesh direct vs relay, SSH) | Layer 3.5 (TUN, DNS) |

## Six-layer read-only bisection

Run only the probes for the suspected layer and below. Stop climbing as soon as a layer fails; fix it and re-probe.

### Layer 1-2: physical and link

- **Probes:** `ip -br link`, `ethtool <nic>` (Linux) or `ifconfig <nic>` (macOS). Check carrier (`LOWER_UP`), negotiated speed/duplex, and MTU (1500 vs jumbo).
- **Catches:** dead link, wrong switch port, MTU mismatch (large packets silently drop), or USB-Ethernet autosuspend dropping an adapter mid-run.

### Layer 3: IP, multi-NIC routing, and subnets

- **Probes:** `ip -br addr`, `ip route show`, `ip route get <ip>` (Linux); `ifconfig`, `route -n get <ip>` (macOS); `sysctl net.ipv4.conf.all.rp_filter net.ipv4.conf.<nic>.rp_filter`.
- **Catches:** default-route theft (robot NIC or TUN stealing `default`), overlapping RFC 1918 private subnets across NICs, or strict `rp_filter=1` silently dropping multi-homed sensor UDP.

### Layer 3.5: proxy env, Clash/Mihomo TUN, and fake-ip DNS

- **Probes:** `env | grep -iE 'proxy|codex'`; `test -f ~/.codex/.env && echo exists` (never print secret values); listening proxy port via `ss -lntp` (Linux) or `lsof -nP -iTCP -sTCP:LISTEN` (macOS); active TUN/mesh NICs (`utun*`, `Meta`, `Mihomo`, `tun0`, `tailscale0`, `zt*`); DNS via `getent ahosts <host>` or `dig +short <host>` (an answer in the RFC 2544 fake-ip benchmark range proves fake-ip interception); 2x2 `curl --noproxy '*'` vs default `curl` against both an external URL and an intranet/robot URL.
- **Catches:** GUI Codex missing shell proxy env, or Clash TUN hijacking intranet/robot/mesh routes and poisoning DNS. Prefer TUN OFF plus `~/.codex/.env`; use the 3-layer TUN bypass only when TUN must stay ON.

### Layer 4: transport, bind address, firewall, and UDP buffers

- **Probes:** `ss -lunpt` (`127.0.0.1` vs NIC IP / `0.0.0.0`), `nc -vz -w 3 <ip> <port>`, `ufw status verbose` / `nft list ruleset` / `iptables -S`, `ip -s link show dev <nic>`, `nstat -az UdpInErrors UdpRcvbufErrors`, `sysctl net.core.rmem_max`.
- **Catches:** service bound only to `127.0.0.1`, firewall blocking DDS/gRPC ports, or kernel socket/NIC ring buffer overflows on camera bursts.

### Layer 5: middleware, DDS, Docker, and clocks

- **Probes:** `env | grep -E 'ROS_|RMW_|CYCLONE|FASTRTPS'`, `ros2 multicast send` / `receive`, `docker inspect <cid> --format '{{.HostConfig.NetworkMode}} {{.HostConfig.IpcMode}}'`, `chronyc tracking` / `timedatectl` (or PTP status).
- **Catches:** mismatched `ROS_DOMAIN_ID` or `ROS_AUTOMATIC_DISCOVERY_RANGE`, DDS binding to TUN/mesh/Docker bridges instead of `<robot-nic>`, blocked multicast, Docker missing `--network host --ipc host`, or clock skew rejecting policy timestamps.

### Layer 6: mesh VPN and remote tunnels

- **Probes:** `tailscale status` (or ZeroTier/EasyTier peer table) for direct vs relay and RTT; `ssh -G <host> | grep -E 'proxyjump|localforward|hostname'`.
- **Catches:** relayed mesh links adding jitter, Clash TUN swallowing the RFC 6598 CGNAT mesh range, mesh DNS hijacking robot names, or services exposed on `0.0.0.0` instead of SSH `-L` / `ProxyJump`.

## Where to read next

- Concrete fix templates, line-by-line config explanations, and the 2x2 curl truth table: [references/scenarios.md](references/scenarios.md).
- L3 hardware transport sign-off before opening a robot driver: [bringup-preflight](../po-mode/playbooks/bringup-preflight.md).
- Deploy ladder, four laws, and safety routing: [po-mode](../po-mode/SKILL.md).
