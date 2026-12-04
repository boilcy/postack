# Robotics networking fix recipes

Each recipe pairs a minimal fix with why each line matters. Diagnose read-only first via [SKILL.md](../SKILL.md), show the exact diff before editing, and verify both sides afterward. Example IPs use RFC 5737 doc ranges (`192.0.2.x`, `198.51.100.x`, `203.0.113.x`) or placeholders.

## 1. Desktop Codex / GUI agent proxy vs Clash/Mihomo TUN

Terminal shells load proxy variables from `~/.bashrc` or `~/.zshrc`. Desktop apps (Codex Desktop, IDEs) launch from the window manager or systemd user session, so they never read shell rc files. Enabling Clash/Mihomo TUN forces all apps through a virtual NIC and RFC 2544 `fake-ip` DNS, which breaks intranet hosts, robot LAN peers, ROS 2 DDS discovery, and Docker builds.

### 2x2 curl truth table

Probe an external API URL and an intranet/robot URL with both `curl --noproxy '*'` (direct) and default `curl` (env proxy):

| Direct (`--noproxy '*'`) | Default `curl` | Root cause |
|---|---|---|
| External fails, LAN works | External works, LAN works | Proxy env and `NO_PROXY` are healthy; GUI app only lacks `$HOME/.codex/.env`. |
| External fails, LAN works | External works, LAN fails | `NO_PROXY` omits `<intranet-domain-suffix>` or `<robot-subnet-cidr>`. |
| External works, LAN fails | External works, LAN fails | Clash TUN or a virtual NIC default route hijacks LAN routes or fake-ip DNS. |
| External fails, LAN fails | External fails, LAN fails | Lower-layer break: check Layer 3 routes, Layer 1-2 link, or local proxy listener. |

### Preferred fix (TUN OFF): `$HOME/.codex/.env`

Keep Clash/Mihomo in local-port mode with TUN OFF and configure `$HOME/.codex/.env` (never echo existing secrets):

```dotenv
HTTP_PROXY=http://127.0.0.1:<proxy-port>
HTTPS_PROXY=http://127.0.0.1:<proxy-port>
ALL_PROXY=socks5h://127.0.0.1:<proxy-port>
NO_PROXY=127.0.0.1,localhost,::1,<intranet-domain-suffix>,<robot-subnet-cidr>,<mesh-cidr>
```

- `HTTP_PROXY` / `HTTPS_PROXY`: routes Codex API HTTPS calls to the local proxy port without altering OS routes.
- `ALL_PROXY=socks5h://...`: the `h` resolves external DNS through the proxy.
- `NO_PROXY`: keeps loopback, intranet (`*.example.com` / `<intranet-domain-suffix>`), `<robot-subnet-cidr>`, and `<mesh-cidr>` direct.
- Quit and restart Codex Desktop so it reloads `$HOME/.codex/.env`, then verify both external API and direct intranet/robot access.

### Fallback when TUN must stay ON: 3-layer bypass

Bypassing only one layer still fails (rules fail if fake-ip already poisoned DNS; fake-ip-filter fails if TUN still captures the CIDR). Set all three in Mihomo/Clash YAML:

```yaml
dns:
  fake-ip-filter:
    - "+.<intranet-domain-suffix>"
    - "+.example.com"
tun:
  route-exclude-address:
    - "<robot-subnet-cidr>"
    - "<intranet-cidr>"
    - "<mesh-cidr>"
rules: # place above MATCH
  - IP-CIDR,<robot-subnet-cidr>,DIRECT,no-resolve
  - IP-CIDR,<intranet-cidr>,DIRECT,no-resolve
  - IP-CIDR,<mesh-cidr>,DIRECT,no-resolve
  - DOMAIN-SUFFIX,<intranet-domain-suffix>,DIRECT
```

- `dns.fake-ip-filter`: returns real records instead of RFC 2544 fake-ip answers for intranet domains.
- `tun.route-exclude-address`: keeps robot, intranet, and RFC 6598 CGNAT mesh CIDRs off the TUN interface entirely.
- `rules` with `no-resolve`: skips extra DNS resolution on raw IPs and matches `DIRECT` before `MATCH`.

## 2. Multi-NIC robot Ethernet, default route, and `rp_filter`

### Prevent default-route theft

- **NetworkManager:** `nmcli connection modify "<robot-conn>" ipv4.never-default yes ipv6.never-default yes && nmcli connection up "<robot-conn>"`. Keeps the robot subnet on `<robot-nic>` without installing a default gateway.
- **Netplan:** set static `addresses: [198.51.100.10/24]` on `<robot-nic>` and omit default routes (or set `metric: 600` above uplink `metric: 100`).
- **Verify both sides:** `ip route get 203.0.113.10` exits via uplink; `ip route get 198.51.100.20` exits via `<robot-nic>`.

### Fix strict `rp_filter` on multi-homed sensor hosts

Strict `rp_filter=1` silently drops UDP arriving on `<robot-nic>` when the reverse route points elsewhere (even while `tcpdump` sees it). Set loose mode (`2`) on both `all` and `<robot-nic>` because Linux enforces `max(all, iface)`:

```ini
# /etc/sysctl.d/99-robot-rp-filter.conf
net.ipv4.conf.all.rp_filter = 2
net.ipv4.conf.<robot-nic>.rp_filter = 2
```

Apply with `sudo sysctl --system` while hardware is parked and disarmed.

### Match MTU and disable USB-Ethernet autosuspend

- Align MTU across host NIC, switch, and camera/controller (all `1500` or all `9000`). Probe with `ping -M do -s 1472 <robot-ip>` (or `-s 8972` for 9000 MTU).
- Stop USB NIC sleep mid-run with `/etc/udev/rules.d/99-usb-nic-nosuspend.rules`:
  ```udev
  ACTION=="add", SUBSYSTEM=="usb", ATTR{idVendor}=="<vid>", ATTR{idProduct}=="<pid>", ATTR{power/control}="on"
  ```

## 3. ROS 2 DDS discovery and Docker

### Pin DDS to the physical robot NIC

Without interface pinning, DDS announces `utun`, Docker bridges, and mesh VPN NICs, stranding peers.

- **CycloneDDS** (`export CYCLONEDDS_URI=file://$HOME/.config/ros2/cyclonedds.xml`):
  ```xml
  <CycloneDDS xmlns="https://cdds.io/config">
    <Domain id="any"><General><Interfaces>
      <NetworkInterface name="<robot-nic>" priority="default" multicast="default" />
    </Interfaces></General></Domain>
  </CycloneDDS>
  ```
- **FastDDS** (`export FASTRTPS_DEFAULT_PROFILES_FILE=$HOME/.config/ros2/fastdds.xml`):
  ```xml
  <profiles xmlns="http://www.eprosima.com/XMLSchemas/fastRTPS_Profiles">
    <transport_descriptors><transport_descriptor>
      <transport_id>robot_udp</transport_id><type>UDPv4</type>
      <interfaceWhiteList><address>198.51.100.10</address></interfaceWhiteList>
    </transport_descriptor></transport_descriptors>
    <participant profile_name="robot_default" is_default_profile="true"><rtps>
      <useBuiltinTransports>false</useBuiltinTransports>
      <userTransports><transport_id>robot_udp</transport_id></userTransports>
    </rtps></participant>
  </profiles>
  ```
  `useBuiltinTransports=false` prevents FastDDS from still binding virtual interfaces alongside the whitelist.

### Multicast-blocked switches and Docker

- If `ros2 multicast send` / `receive` fails while `ping` works, disable multicast and list explicit unicast peers (`<AllowMulticast>false</AllowMulticast>` + `<Discovery><Peers><Peer address="198.51.100.20" /></Peers></Discovery>` in CycloneDDS, or `initialPeersList` in FastDDS).
- Run robot containers with `--network host --ipc host`, matching `ROS_DOMAIN_ID`, and the DDS XML mounted read-only: `--network host` avoids Docker NAT blocking discovery, and `--ipc host` shares `/dev/shm` for local DDS zero-copy transport.

## 4. High-rate UDP, camera/control jitter, and clock sync

- Rising `UdpRcvbufErrors` (`nstat -az UdpInErrors UdpRcvbufErrors`) means kernel socket receive buffers overflowed. Rising `dropped` / `rx_missed_errors` (`ip -s link`, `ethtool -S <robot-nic>`) means NIC hardware rings overflowed.
- Raise kernel buffers when hardware is disarmed (`/etc/sysctl.d/99-robot-udp.conf` + `sudo sysctl --system`):
  ```ini
  net.core.rmem_max = 67108864
  net.core.rmem_default = 16777216
  net.core.netdev_max_backlog = 16384
  ```
  Check NIC ring headroom with `ethtool -g <robot-nic>` and raise with `sudo ethtool -G <robot-nic> rx <max>`.
- **Wi-Fi jitter:** disable power save (`sudo iw dev <wifi-nic> set power_save off`) on non-RT laptops; keep hard real-time control loops on wired Ethernet because Wi-Fi contention and beacon intervals inject multi-millisecond jitter.
- **Clocks:** check `chronyc tracking` (or `pmc` / `ptp4l` on PTP links) on both policy server and robot PC before blaming inference latency or TF extrapolation errors on the model.

## 5. Mesh VPN (Tailscale, ZeroTier, EasyTier) and SSH remote access

- Check `tailscale status` (or ZeroTier/EasyTier peer table): `relay` adds tens to hundreds of milliseconds of jitter compared to `direct`; allow UDP hole-punching rather than blaming the robot stack.
- Exclude `<mesh-cidr>` (RFC 6598 CGNAT range) from Clash TUN and `NO_PROXY`, keep mesh DNS off robot hostnames, and do not bridge real-time robot LAN subnets onto a shared team mesh.
- Keep viewers, policy dashboards, and bridges bound to `127.0.0.1` on the lab host and forward locally over SSH instead of exposing `0.0.0.0`:
  ```sh
  ssh -N -L 127.0.0.1:<local-port>:127.0.0.1:<remote-port> -J <bastion> <lab-host>
  ```
  `-N` opens a tunnel-only session, `-L` binds only to local loopback, and `-J` traverses a bastion without copying private keys onto it.
