# 代理开关（自用）· Proxy Switch Auto

**自用修改版**：基于 [Mowendao/dsh-win-proxy](https://github.com/Mowendao/dsh-win-proxy)（MIT），新增自动代理模式——在需要联网的时候自动开，用完自动关，不需要手动开/关代理。

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![platform: Windows](https://img.shields.io/badge/platform-Windows-blue.svg)](#支持的代理软件)
![self-use](https://img.shields.io/badge/自用-self--use-8a2be2)

## 这个插件解决什么问题

代理软件（比如 Clash）打开「系统代理」以后，浏览器能上网了。可你在 DSH 里让它帮你拉代码、装依赖，它还是连不上。

原因有两个：

- DSH 自己有另一套上网方式，不看你系统里那个代理开关
- 它替你运行的 git、npm、pip，也各自记着自己的代理设置，同样不看系统代理

于是就出现那种别扭的情况：**代理明明是开着的，DSH 里就是拉不动代码、装不上包。**

这个插件把这几处设置放进同一个开关：**开，全开；关，全关。** DSH 里执行的命令马上就能用。

## 自动模式

默认开启自动模式：**要用网络时才开，用完就关。**

- 在执行联网工具之前（`web_search` / `web_fetch`、`search_*` / `get_*` / `download_*` 等学术工具、以及 `pwsh` / `bash` 里的 `git`、`npm`、`pip`、`curl`、`wget` 等命令），插件自动把代理打开
- 代理端口没在监听时，自动启动代理客户端并等端口就绪（默认只认 FlClash；其他客户端要配 `proxyAppPath` / `appImage`）
- 这些联网调用全部结束后，自动把代理关回原状（只有插件自己打开的情况才会关）
- 打开期间，DSH 自己的 `web_search` / `web_fetch` / MCP 请求也走这份代理；关闭后恢复直连

自动模式可以关掉：在 profile 的 `cordis.patch.yml` 里给 `dsh-win-proxy-auto` 行加
`autoEnable: false`（或 `autoOff: false` 保留开启状态、`autoStart: false` 禁止自动启动 FlClash）。

## 能做什么

- **自动开关**：联网工具执行前自动开、结束后自动关，不用手动操作
- **自动拉起代理软件**：端口没监听时启动 FlClash 并等端口就绪
- **马上生效**：浏览器这类程序不用重启
- **设置页只读状态 + 配置地址**：不再有手动开关
- **只改自己那几项**：git、npm、pip 的设置文件里，其它内容原样保留
- **不用管理员权限**
- **不联网**：只读写这台电脑上的设置

## 安装

### 从插件市场安装（推荐）

打开 DSH 的 **设置 → 插件**，搜索 `Proxy Switch Auto`，点安装。

### 从 GitHub 安装

```sh
dsh plugin --profile web add github:sqmhnca/dsh-win-proxy-auto
```

### 你的 profile 不叫 web

把 `--profile web` 换成你自己的：

```sh
dsh plugin --profile <profile> add github:sqmhnca/dsh-win-proxy-auto
```

### 在桌面端安装

DSH Desktop 的插件由应用自己安装：**设置 → 插件 → 安装**。
桌面端的 profile 不能用命令管理，命令行会直接拒绝。

装好以后重启一次 DSH（或者刷新页面），设置页才会出现。

## 使用

### 自动模式

无需手动操作：联网工具执行前插件会自动打开代理，全部结束后自动关闭。
代理地址、作用目标在 **设置 → 代理开关（自用）** 里配置。

### `/proxy status`

手动开关（`/proxy on`、`/proxy off`、对话里的「开代理/关代理」）已移除，只保留查看状态：

```sh
/proxy status   # 只看状态
```

### 设置页

**设置 → 代理开关（自用）**：

- 当前状态（系统代理、git、npm、pip、DSH 自身请求）和本地监听端口
- 代理地址可以直接改，保存后重启也还在
- 也可以只勾选其中几项，例如只让 git 走代理

## 配置

设置页里改的代理地址和「管哪几项」会存回插件配置，重启仍然生效。也可以直接改配置文件：

```yaml
- id: dsh-win-proxy-auto
  name: 'dsh-win-proxy-auto'
  config:
    proxyServer: "127.0.0.1:7890"
    targets: ["system", "git", "npm", "pip"]
```

| 设置项 | 默认 | 说明 |
| --- | --- | --- |
| 代理地址 | `127.0.0.1:7890` | 你的代理软件在本机监听的地址，Clash 这类软件默认就是 7890 |
| 不走代理的名单 | 留空 | 留空表示不动你系统里已有的名单；填了才会覆盖 |
| 管哪几项 | 全部 | 系统代理、git、npm、pip，可以只留其中几个 |
| 检查哪些端口 | 常见端口 | 看状态时顺便看看这些端口有没有程序在监听 |
| 自动模式 | 开 | 联网工具执行前自动开、结束后自动关 |
| 用完自动关闭 | 开 | 关闭自动模式时无影响；关了就只开不关 |
| 自动启动代理程序 | 开 | 端口没监听时启动 FlClash 并等端口就绪 |
| 代理程序路径 `proxyAppPath` | 留空 | 客户端 exe 的完整路径；留空时从开始菜单里名字含 clash/flclash/mihomo 的快捷方式自动找 |
| 进程名 `appImage` | `FlClash.exe` | 用 `tasklist` 判断客户端是否已在运行，以及兜底找程序用；换成其他客户端时改成它的 exe 文件名 |
| DSH 自身请求也走代理 | 开 | 打开期间接管 DSH 自己的 Node fetch（web 搜索/抓取等） |

## 它会改哪些设置

| 位置 | 打开代理时 | 关掉代理时 |
| --- | --- | --- |
| Windows 系统代理 | 打开，并填上代理地址（就是你平时在系统设置里点的那个开关） | 只关掉开关，地址留着 |
| git | 记下代理地址 | 删掉 |
| npm | 在它自己的设置文件里记下代理地址 | 删掉 |
| pip | 同上 | 删掉 |

关掉系统代理后地址还留着，是 Windows 自己的做法，下次打开不用重填。
git / npm / pip 没有这种开关，所以关掉时会把设置删掉，再打开时以插件里填的地址为准。

## 支持的代理软件

自动开关对**任何在本机提供 HTTP(S) 代理端口**的客户端都有效（Clash / Clash Verge / FlClash / v2rayN 的 HTTP 或混合端口 / sing-box 的 HTTP inbound / Shadowsocks 客户端自带的 HTTP 端口等）。把 `proxyServer` 配成那个端口（默认 `127.0.0.1:7890`）即可。

- **只支持 HTTP(S) 代理端点**：Windows 系统代理写入的是 `host:port`（按 HTTP 代理解释），git / npm / pip 与 DSH 自身请求也按 HTTP 代理连接。**SOCKS-only 端口、PAC、仅 TUN 模式不支持**；纯 TUN 模式本身不需要系统代理，直接把 `autoEnable` 关掉或改成只记配置即可。
- **自动启动默认只认 FlClash**：开始菜单里名字含 `flclash` / `clash` / `mihomo` 的快捷方式，或 `FlClash.exe`。其他客户端请配置 `proxyAppPath`（exe 路径）和 `appImage`（进程文件名，例如 `v2rayN.exe`、`Clash Verge.exe`）。
- 自动启动只做两件事：**进程没在运行时启动 exe**、**轮询端口直到能连上**（默认最多 45 秒）。它**不会**替你点客户端界面里的“启动”、也不会改客户端的配置；所以客户端需要在启动后自动运行核心并监听端口（FlClash 里对应设置「自动运行」；本机已经手动把它设为 true）。如果端口一直起不来，插件会跳过这次开启并在宿主日志里警告，工具照常执行。
- 非回环地址（例如 `192.168.1.2:7890`）不做端口探测、也不会自动启动客户端，只负责切换设置。
- 「系统代理」目标只支持 Windows；git / npm / pip 的设置在其他系统也能改。

## 权限说明

**不需要管理员权限、不会提权、不会弹 UAC。** 插件全部以运行 DSH 的当前 Windows 用户身份操作本地设置：

| 操作 | 位置 | 权限 |
| --- | --- | --- |
| 开关系统代理 | `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings` 的 `ProxyEnable` / `ProxyServer`（`ProxyOverride` 仅在配置了 `bypass` 时才改） | 当前用户 HKCU 写权限 |
| 通知 WinINET 重载 | `wininet.dll` 的 `InternetSetOption`（经 PowerShell 调用） | 不需要管理员 |
| npm 代理键 | `%USERPROFILE%\.npmrc`（或 `npm_config_userconfig` 指定的文件） | 该文件的写权限 |
| pip 代理键 | `%APPDATA%\pip\pip.ini`（或 `PIP_CONFIG_FILE` 指定的文件） | 该文件的写权限 |
| git 代理键 | `git config --global http.proxy / https.proxy`（即 `%USERPROFILE%\.gitconfig`） | 本机装了 git 才可用；没装时该项显示「不可用」并跳过 |
| DSH 自身请求接管 | 进程内 undici dispatcher（通过 DSH 自带的 `@deepseek-ai/dsh-http-proxy`）；同时写进程环境变量 `http_proxy` / `https_proxy` / `no_proxy` | 进程内操作，不需系统权限；关闭时恢复原 dispatcher 与环境变量 |
| 自动启动客户端 | 启动 `proxyAppPath` 或开始菜单快捷方式指向的 exe；`tasklist.exe` 判断进程；`powershell.exe` 解析 `.lnk` | 当前用户权限；PowerShell 仅对这条命令用 `-ExecutionPolicy Bypass`，不改系统策略 |

其他注意：

- **运行身份**：插件的调用跟随 DSH 进程所在的 Windows 用户。请用日常登录的账号运行 DSH；如果 DSH 由另一个管理员账号启动，改的是那个账号的 HKCU 与配置文件。
- **客户端自身权限**：若客户端需要管理员（例如 TUN 模式驱动），需要单独以管理员启动它；插件不会替你提权。插件只启动 exe，不弹 UAC 自动化。
- **组策略/系统策略**：如果机器的代理设置被组策略强制（`ProxySettingsPerUser=0` 或组策略锁定），HKCU 写入可能不生效或被系统覆盖；这不是插件能绕过的。
- **不会结束进程**：自动关闭只恢复代理设置，不会关闭 FlClash 或其他客户端。
- 插件本身不联网、不下载、不装依赖；只读写本机设置并启动你配置的本地程序。

## 常见问题

**开了代理，浏览器却完全打不开网页？**
多半是代理软件没启动，或者端口填错了。打开「设置 → 代理开关（自用）」看一眼「本地监听端口」：那里是空的，就说明没有程序在监听你填的那个端口。

**安装完，设置里找不到「代理开关（自用）」？**
这个插件的页面要等安装完成后才加载。重启一次 DSH，或者刷新一下页面，它就会出现在设置的左侧列表里。

**会覆盖我自己加的「不走代理」名单吗？**
不会。那一项默认留空，插件不碰你已有的名单。

**关掉后，之前填的代理地址为什么还在？**
这是 Windows 自己的做法：关代理只是把开关拨到关，地址留着，下次打开不用重填。

**为什么 git / npm / pip 显示「不可用」？**
说明这台电脑上没装对应的程序。其它装了程序的项目不受影响。

**支持 Mac 和 Linux 吗？**
「系统代理」这一项只支持 Windows；git / npm / pip 这几项在其它系统上也能用。

## 开发

```
lib/index.js        工具、命令、设置页后端
lib/auto.js         自动模式（tools/pre-execute / tools/result 钩子）
lib/app.js          代理客户端自动启动与端口等待
lib/host-policy.js  DSH 自身请求的代理层
lib/wininet.js      Windows 系统代理的读写
lib/app-proxy.js    git / npm / pip
lib/netprobe.js     本机端口检查
client.js           设置页（纯浏览器代码，不用构建）
```

设置页通过插件自带的几个本机接口与它通信，写操作只接受本页面发来的请求。

## 卸载

```sh
dsh plugin --profile web remove dsh-win-proxy-auto
```

桌面端：**设置 → 插件 → 卸载**。

## 许可

[MIT](LICENSE)

本插件基于 [Mowendao/dsh-win-proxy](https://github.com/Mowendao/dsh-win-proxy)（MIT）修改，新增自动代理模式、FlClash 自动启动与 DSH 自身请求代理接管。
