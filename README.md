<p align="center">
  <img src="assets/postack-icon.svg" width="88" alt="postack">
</p>

<p align="center">
  <strong>中文</strong> · <a href="README.en.md">English</a>
</p>

# postack

面向真机机器人团队的 Agent 插件，同时支持 **Antigravity**、**Claude Code** 和 **Codex**。它把真实工位踩过的坑沉淀成 4 条元规律、1 套 L0–L5 部署阶梯、14 个关卡 Playbook、6 条编码原则、1 条物理安全规则和 3 份代表性 Pitfall 清单：解决那些"所有 mock 全过但一上真机就炸"、"急停根本没传到电机"、"碰了一下外参就悄悄飘了"的问题。

插件在会话启动时自动加载；普通开发任务下保持静默，只有当任务涉及控制、配置、标定、部署或调试机器人时，才自动通过 `po-mode` 路由到对应关卡。

涵盖范围：

- 上电前自检（bringup）、厂商驱动封装、实时控制器、坐标系与标定、运动安全门、遥操作与现场运行排障。
- 仿真引擎无关的 Sim2Real 迭代与对齐检查（支持 MuJoCo、Isaac Sim/Lab、Genesis、Sapien/ManiSkill、Newton、Gazebo 或自研引擎）。
- 六层分离的运动规划与逆解设计（[po-motion-planning](skills/po-motion-planning/SKILL.md)），从全局规划到时间参数化各司其职，避免把所有问题塞进同一个求解器。
- Python 与 ROS 2 实时控制防阻塞架构（[po-robot-arch](skills/po-robot-arch/SKILL.md)）：把推理、感知、录包与控制循环做进程隔离，纯 Python 提供按目录隔离与 AST 导入检查，ROS 2 优先独立节点与标准消息。
- 机器人分层网络排障与边解决边说明（[po-network](skills/po-network/SKILL.md)）：覆盖桌面端 Codex 代理与 Clash/Mihomo TUN 冲突、多网卡机器人以太网路由、ROS 2 DDS/Docker 发现、高码率 UDP 丢包与时钟同步、SSH 隧道与组网 VPN。
- 策略（VLA / Diffusion / RL）在重训之前先做视角/输入消融与线性探针定位瓶颈。
- 结构化故障日志：必须带底层设备错误码、序列号或接口、代码位置（`file:line`）、状态阶段与单调时钟，禁止吞异常。

## 安装、更新与卸载

### 默认项目级安装（推荐，`npx`，需要 Node 20+）

在你的机器人项目根目录执行，默认只写入当前项目，不触碰 `~/.gemini/`、`~/.claude/`、`~/.codex/` 等用户全局配置：

```sh
# 安装到当前项目（Antigravity -> ./.agents/plugins/postack，Claude Code -> --scope project / .claude/settings.json）
npx -y github:boilcy/postack

# 更新当前项目的安装
npx -y github:boilcy/postack --update

# 卸载当前项目的安装（保留你的 postack.md 配置与仓库内的工位配置）
npx -y github:boilcy/postack --uninstall

# 如需全局用户级安装（含 Codex），显式传 --scope user
npx -y github:boilcy/postack --scope user
```

加 `--runtime agy|claude|codex` 可只操作单个客户端，加 `--dry-run` 可先预览执行计划。安装器绝不会覆盖或删除非它创建的路径。`.agents/plugins/postack` 可按个人习惯加入 `.gitignore`，也可以直接提交进仓库供团队共享。

### 原生 CLI 命令（不依赖 Node）

Claude Code（在项目根目录执行，项目级安装，不改全局配置；如需全局将 `--scope project` 改为 `--scope user`）：

```sh
# 安装
claude plugin marketplace add boilcy/postack --scope project && claude plugin install postack@postack --scope project
# 更新
claude plugin marketplace update postack && claude plugin update postack@postack --scope project
# 卸载
claude plugin uninstall postack@postack --scope project && claude plugin marketplace remove postack --scope project
```

Codex（Codex 原生插件 CLI 仅支持用户全局 `CODEX_HOME`，即 `--scope user`；若只想在当前项目使用 skill 且不碰全局配置，请使用下面的 `npx skills add boilcy/postack`）：

```sh
# 安装（用户全局）
codex plugin marketplace add boilcy/postack && codex plugin add postack@postack
# 更新（用户全局）
codex plugin marketplace upgrade postack && codex plugin remove postack@postack && codex plugin add postack@postack
# 卸载（用户全局）
codex plugin remove postack@postack && codex plugin marketplace remove postack
```

### 仅安装单个 Skill（`npx skills`）

`skills/` 直接位于仓库顶层。`npx skills add boilcy/postack` 不加 `-g` 时默认只安装到当前项目，不会改动全局配置（也适用于只想在 Codex 中做项目级安装的情况）：

```sh
npx skills add boilcy/postack     # 默认安装到当前项目，交互勾选需要的 skill
npx skills update                 # 更新已安装的 skill
```

> 注意：`skills.sh` 只安装 `SKILL.md`，**不包含**插件级安全规则（`postack-physical-robot-safety.md`）、`SessionStart` 路由 hook 和只读审查 agent。团队真机部署请使用上面的 `npx -y github:boilcy/postack` 或客户端原生插件命令。

各客户端细节、更新原理、本地 clone 软链开发（`--link --local`）及全部参数见 [docs/install.md](docs/install.md)。

## 日常使用

安装后新开一个会话即可生效，涉及机器人的任务会自动按 `po-mode` 走阶梯与关卡。

- **不知道从哪开始**：直接输入 `/po-help`，或者直接描述任务：
  - "帮我做今天跑真机前的 station preflight。"
  - "把这个 checkpoint 按部署阶梯推到真机验证。"
  - "排查一下为什么右手没动。"
- **工位与 Hook 配置**：输入 `/setup-postack` 生成 `.postack/station.yaml` 或开关启动提示（也可以通过环境变量 `POSTACK_SESSION_HOOK=off` 关闭启动注入）。

## 会话后反哺进化（`/po-jiayou`）

每次跑完一场有波折或有新发现的真机/仿真调试会话，在会话结尾直接输入：

```text
/po-jiayou
```

**无需附加任何 prompt。** `/po-jiayou` 会自动复盘本次会话中 `postack` 漏拦的坑、路由偏差或缺失的验证条件，并按三层严格分流，防止具体工位 issue 日积月累把 skill 变成垃圾堆：

| 层级 | 界定标准 | 去向 |
|---|---|---|
| **Meta-level（上游核心）** | 去掉具体机型、SDK 版本、关节名、工位号后，半年后换一台机器人依然成立的规律、可证伪 `Verify` 谓词、`Hard stop`、脱敏故障原型或触发词修正 | 向上游 `boilcy/postack` 提 **PR**（清晰小改动，隔离 clone 自动跑检）或提 **Issue**（首次踩坑待第二个工位复现确认，或结构落位讨论） |
| **Task-level** | 仅适用于某类特定任务族的经验 | 上游最多只在现有领域 reference 中补一行索引或简短综述；其余留在团队仓库 |
| **Device-level** | 绑定具体机型、夹爪、相机、SDK 版本、标定数值、关节限位或工位编号 | **绝不进上游。** 直接生成可粘贴进团队仓库 `.postack/station.yaml` 或 `.agents/playbooks/` 的本地片段 |

`/po-jiayou` 在动 git 或 GitHub 之前一定会先展示分流预览表、过一遍脱敏与篇幅预算，由你确认或指定 `pr` / `issue` / `local`。提 PR 时在临时目录独立 clone，不污染你当前工作的机器人仓库或插件缓存。

## 工作原理

所有改动按部署阶梯逐级推进，不跳级、每级留证据：L0 离线契约 → L1 假硬件集成 → L2 仿真与回放对齐 → L3 只读真机 → L3c 标定与首录 → L4 Shadow 空跑 → L5 有界接管。凡是可能让真机运动的命令，一律只留在主协调会话、在操作员手握急停时执行。

- [docs/architecture.md](docs/architecture.md)：目录结构、Hook 契约与多 Agent 分工。
- [Pitfall 清单](skills/po-mode/references/pitfalls/)：各领域高频真机故障模式速查。
- [docs/station-profile.md](docs/station-profile.md)：团队仓库如何声明设备、限位与相机参数。
- [docs/contributing.md](docs/contributing.md)：手动维护 Playbook、Pitfall 与原则的规范。

## 本地开发检查

```sh
npm run check              # Shell 与 CLI 语法检查
claude plugin validate .   # 校验 Claude Code 插件清单与组件
agy plugin validate .      # 校验 Antigravity 插件清单与组件
```

## License

原创内容采用 MIT 协议（[LICENSE](LICENSE)）。其中 5 个 `postack-*` skills 与 1 条物理安全规则改编自 Google LLC 的 robotics 插件，采用 Apache 2.0 协议（[LICENSE-APACHE-2.0](LICENSE-APACHE-2.0)），完整归属见 [NOTICE.md](NOTICE.md)。
