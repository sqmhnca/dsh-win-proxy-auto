# 代理开关（自用）· Proxy Switch (self-use)

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![platform: Windows](https://img.shields.io/badge/platform-Windows-blue.svg)](#支持的代理软件)
![self-use](https://img.shields.io/badge/自用-self--use-8a2be2)

> 基于 [Mowendao/dsh-win-proxy](https://github.com/Mowendao/dsh-win-proxy)（MIT）改写的自用版本：代理改为全自动管理，不再提供手动开关；支持任意本机 HTTP 代理客户端。

## 用途

DSH 的很多能力（网页抓取、文献检索、由模型调起的 git / npm / pip 等命令）默认直接连接，不会采用系统里那个代理开关。这个插件在联网工具执行前，把三处设置统一切到配置的本机 HTTP 代理，执行完再还原：

1. Windows 系统代理（当前用户注册表 + WinINET 刷新）
2. 当前用户的 npm、pip、git 代理配置
3. DSH 进程内出站请求的代理（通过 DSH 自带的 `@deepseek-ai/dsh-http-proxy` 安装 undici dispatcher）

## 自动模式

- **触发条件**：`web_search` / `web_fetch`、`auto_cite` / `sci_draw`、`search_*` / `get_semantic_*` / `get_pubmed_*` / `download_*` / `read_*_paper` 等联网工具；`pwsh` / `bash` / `powershell` / `cmd` 中包含 git、npm/pnpm/yarn/bun、pip/conda/uv、curl/wget/Invoke-WebRequest、ssh/scp/rsync、docker、winget、gh 等联网命令时
- **端口未就绪**：按配置启动代理软件，或在开始菜单中识别常见代理客户端快捷方式，轮询直到端口可连（默认 45 秒）。仍不可用则跳过这次开启并在日志中警告，工具照常执行
- **并发**：同时有多个联网工具在跑时，等全部结束再关闭
- **关闭条件**：只有代理原本是关闭状态、由插件本次打开时才会自动关闭；如果用户自己已开着代理，插件不会擅自关掉
- **关闭动作**：系统代理只关 `ProxyEnable`，保留地址和绕过列表；删除 npm/pip/git 中的代理键；恢复 DSH 原来的 dispatcher 与进程环境变量
- **不结束进程**：代理软件本身不会被插件关闭

## 支持的代理软件

任何在本机提供 **HTTP(S) 代理端口**的代理软件都可以，把 `proxyServer` 指向那个端口（默认 `127.0.0.1:7890`）：

- Clash 系客户端（Clash、Clash Verge、FlClash 等）的 HTTP 或混合端口
- v2rayN 的 HTTP / 混合端口
- sing-box 的 HTTP inbound
- Shadowsocks 等客户端自带的本地 HTTP 端口
- 其他标准 HTTP 代理端点

限制：

- 只支持 HTTP(S) 代理端点。SOCKS-only、PAC、纯 TUN 模式不支持；纯 TUN 模式本来就不需要系统代理，可直接把 `autoEnable` 设为 `false`
- 自动启动只负责**启动 exe** 和**等端口可连**，不会点击客户端界面里的“启动”，也不会修改客户端配置；客户端需在启动后自行运行核心并监听端口
- 非回环地址（如 `192.168.1.2:7890`）不探测端口、不自动启动，只切换设置

自动启动的查找顺序：

1. `proxyAppPath` 指定的 exe（存在即用）
2. 开始菜单（当前用户与公共）中名称匹配常见代理客户端的 `.lnk` 快捷方式（clash / mihomo / v2ray / sing-box / shadowsocks / verge / neko / karing / hiddify 等）
3. 按 `appImage` 在常见安装目录兜底

判断“是否已在运行”用 `appImage`；留空时取解析到的 exe 文件名。

## 安装

```sh
dsh plugin --profile web add github:sqmhnca/dsh-win-proxy-auto
```

- 桌面端在 **设置 → 插件 → 添加** 中填入 `github:sqmhnca/dsh-win-proxy-auto`，或等待插件市场收录后直接搜索安装
- 装完刷新页面或重启 DSH；设置页入口为 **设置 → 代理开关（自用）**
- 本机未安装 git 时可用本地目录安装：把仓库 clone/下载到本地后，用 `dsh plugin add <本地目录>`

## 使用

- 正常使用即可，自动化不需要额外操作
- **设置 → 代理开关（自用）** 可查看系统代理、git、npm、pip、DSH 自身请求的当前状态与本地监听端口，修改代理地址与作用目标
- `/proxy status`：不经过模型，查看状态；`/proxy on`、`/proxy off` 已移除
- 模型工具 `proxy_switch` 仅保留 `action: status`

## 配置

在 profile 的 `cordis.patch.yml` 中覆盖 `dsh-win-proxy-auto` 行即可，例如：

```yaml
- id: dsh-win-proxy-auto
  name: 'dsh-win-proxy-auto'
  config:
    proxyServer: "127.0.0.1:7890"
    targets: ["system", "git", "npm", "pip"]
```

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `proxyServer` | `127.0.0.1:7890` | 代理地址，`host:port`、完整 URL 或 WinINET 的 `http=…;https=…` 形式 |
| `targets` | `system / git / npm / pip` | 自动开关作用于哪些目标 |
| `bypass` | 留空 | 为空时不动已有的 `ProxyOverride`；填了才会覆盖（分号分隔） |
| `probePorts` | 常见端口列表 | 状态页里检查哪些端口在监听 |
| `autoEnable` | `true` | 自动模式总开关；设为 `false` 后只剩状态查询 |
| `autoOff` | `true` | 结束后自动关闭；设为 `false` 则只开不关 |
| `autoStart` | `true` | 端口未监听时自动启动代理软件 |
| `proxyAppPath` | 留空 | 代理软件 exe 完整路径；留空时走开始菜单识别 |
| `appImage` | 留空 | 进程名（如 `v2rayN.exe`）；留空时按 exe 文件名判断 |
| `autoTools` | `web_search` / `web_fetch` / `auto_cite` / `sci_draw` | 命中这些工具名即视为联网 |
| `autoPatterns` | `^search_` / `^get_semantic_` / `^get_pubmed_` / `^download_` / `^read_(by_doi\|…_paper)$` / `^mcp` | 工具名正则，可用字符串数组补充其他工具 |
| `shellTools` | `pwsh / bash / powershell / cmd` | 需要检查命令文本的 shell 工具 |
| `networkCommandPattern` | git / npm / pip / curl / ssh / docker 等命令的正则 | 决定 shell 命令是否算联网 |
| `startTimeoutMs` | `45000` | 等代理端口就绪的最长时间（毫秒） |
| `pollIntervalMs` | `400` | 端口轮询间隔（毫秒） |
| `coverHost` | `true` | 打开期间同时接管 DSH 自身的 Node fetch（含 web 搜索/抓取与 MCP） |
| `noProxy` | 本机 + 常用国内服务域名 | 接管 DSH 自身请求时的绕过列表 |

## 权限说明

**不需要管理员权限，不提权，不弹 UAC。** 插件以运行 DSH 的当前 Windows 用户身份操作本地设置：

| 操作 | 位置 | 权限 |
| --- | --- | --- |
| 开关系统代理 | `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings`（`ProxyEnable` / `ProxyServer`；`ProxyOverride` 仅在配置了 `bypass` 时改） | 当前用户 HKCU 写权限 |
| 通知 WinINET | `wininet.dll` 的 `InternetSetOption`（经 PowerShell） | 无需管理员 |
| npm 代理键 | `%USERPROFILE%\.npmrc` 或 `npm_config_userconfig` 指定文件 | 该文件写权限 |
| pip 代理键 | `%APPDATA%\pip\pip.ini` 或 `PIP_CONFIG_FILE` 指定文件 | 该文件写权限 |
| git 代理键 | `git config --global http.proxy / https.proxy`（`%USERPROFILE%\.gitconfig`） | 本机有 git 才可用，否则该项显示「不可用」并跳过 |
| DSH 自身请求 | 进程内 undici dispatcher + 进程环境变量（`http_proxy` / `https_proxy` / `no_proxy`） | 进程内操作，无需系统权限；关闭时恢复原状 |
| 自动启动 | 启动 exe；`tasklist.exe` 查进程；`powershell.exe` 解析 `.lnk` | 当前用户权限；PowerShell 仅该条命令带 `-ExecutionPolicy Bypass`，不改系统策略 |

其他：

- **运行身份**：作用的是运行 DSH 的 Windows 用户的设置；用哪个账号启动 DSH，就改哪个账号的 HKCU 与用户级配置文件
- **客户端权限**：代理软件自身需要管理员时（如 TUN 模式驱动），请单独以管理员启动它；插件不会代为提权
- **组策略**：若代理被组策略锁定，HKCU 写入可能无效或被系统覆盖
- **不联网**：插件不下载、不安装依赖，只读写本机设置并启动你配置的本地程序

## 已知限制

- Windows 系统代理目标仅支持 Windows；git / npm / pip 的设置在其他系统也能改
- 自动触发只认已知工具名与命令模式；其他自定义工具可通过 `autoTools` / `autoPatterns` 补充
- 端口启动后若 45 秒内仍不可连，本次不会开启代理
- 不改动客户端配置；若客户端启动后不会自动运行核心，需要你自己在客户端里设置开机自启核心/自动运行

## 文件结构

```
lib/index.js        工具、/proxy 命令、设置页后端
lib/auto.js         tools/pre-execute 与 tools/result 钩子
lib/app.js          代理软件启动、端口等待
lib/host-policy.js  DSH 自身请求的代理层
lib/wininet.js      Windows 系统代理读写
lib/app-proxy.js    npm / pip / git 代理配置
lib/netprobe.js     本地端口探测
lib/config.js       配置解析
client.js           设置页（浏览器端）
cordis.patch.yml    bundle 入口
```

## 许可与致谢

[MIT](LICENSE)。原始实现来自 [Mowendao/dsh-win-proxy](https://github.com/Mowendao/dsh-win-proxy)，本仓库在其基础上增加了自动代理模式、代理软件自动启动、DSH 自身请求接管，并移除了手动开关。
