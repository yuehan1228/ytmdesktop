# YouTube Music Desktop App (中文增强 & Linux 流畅优化版)

![YouTube Music Desktop App](.github/images/readme_main_app.png)

[![GitHub license][license-img]][license-url]
[![GitHub release][release-img]][release-url]
[![Download][download-img]][download-url]

本仓库基于开源项目 [ytmdesktop/ytmdesktop](https://github.com/ytmdesktop/ytmdesktop) `v2.1.0` 进行二次开发，重点解决**中英文界面统一与语言切换**、**Ubuntu / Linux 流畅度优化**以及 **Linux 桌面图标与打包细节问题**。

---

## ✨ 二次开发特性与改进

### 1. 中英双语支持与实时自由切换
- **新增界面语言设置**：在 **设置 → 常规 → 界面语言** 中新增语言选项，支持：
  - `跟随系统 (Auto)`
  - `简体中文`
  - `English`
- **全界面与主进程覆盖**：覆盖设置窗口、标题栏、加载/无响应遮罩层、迷你播放器、伴侣设备授权弹窗、自动更新窗口、更新日志窗口、系统托盘菜单、页面右键菜单及系统弹窗提示，切换后**无需重启**即刻生效。
- **中文字体回退**：为应用壳层与标题栏补充 `Noto Sans CJK SC` / `WenQuanYi Micro Hei` / `PingFang SC` / `Microsoft YaHei` 等中文字体回退。

### 2. Ubuntu / Linux 流畅度与启动优化
- **解除原型劫持与紧轮询**：在捕获 YouTube Music 内部 `PLAYER_CONTROLLER_TOKEN` 与 `STATE_STORE_TOKEN` 后立即恢复原始 `Map.prototype.set`，并移除 `0ms` 定时轮询。
- **消除队列跨进程序列化风暴**：在页面 `ytmStore` 订阅中对播放队列引用与音频状态做变更去重，避免每次 UI Redux 更新都将完整队列克隆跨进程发送。
- **消除设置页连环写盘与 Keyring 阻塞**：修改设置时仅写入发生变化的字段，且仅当加密凭据实际变动时才调用 `safeStorage.decryptString`，避免在 Ubuntu GNOME Keyring 下产生高频 D-Bus 阻塞。
- **降低主进程标题栏与任务栏刷新开销**：缓存主窗口/迷你播放器标题，仅变化时更新；`TaskbarManager` 预加载控制按钮图标，将任务栏进度更新节流到 1% 步进并跳过非 Windows 平台的 `setThumbarButtons`。
- **优化同步歌词与播放器栏订阅**：缓存解析后的歌词时间轴与高亮索引，减少进度更新时的 DOM 遍历；修复无歌词 Tab 越界及重复重建歌词容器导致掉帧的问题。
- **Linux 图形加速与启动提速**：在未禁用硬件加速的前提下，为 Linux 自动启用 `ozone-platform-hint=auto`、`ignore-gpu-blocklist`、`enable-gpu-rasterization`、`enable-zero-copy` 与 VA-API 视频解码特性；并在自动更新不可用时跳过无效的 Updater 启动窗与等待延时。

### 3. 桌面集成与遗留 Bug 修复
- **修复 Ubuntu `.deb` 图标与 Dock 匹配**：通过自定义桌面入口模板将 `StartupWMClass` 修正为 `youtube-music-desktop-app`，修复包内应用图标被回退为默认 Electron 图标及 Dock 图标匹配失效的问题。
- **修复多项代码缺陷**：
  - 修复标题栏最大化/还原按钮判断条件、孤立模板字符、`isMainWindow` 类型及全屏状态同步；
  - 修复迷你播放器空缩略图/除零保护、可选链与全局事件清理；
  - 修复 `WatchDog` 日志 URL 脱敏类型判断与事件注销、`Last.fm` 事件监听泄漏及多处 TypeScript 类型问题；
  - 修复非 Windows/macOS 下无意义调用 `setLoginItemSettings` 的问题。

---

## ⬇️ 下载与安装（Ubuntu / Debian）

可前往本仓库 [Releases 页面](https://github.com/yuehan1228/ytmdesktop/releases) 下载最新构建的 `.deb` 安装包（`youtube-music-desktop-app_2.1.0_amd64.deb`）。

### 安装命令

```sh
sudo dpkg -i youtube-music-desktop-app_2.1.0_amd64.deb
```

或使用 `apt` 自动处理依赖：

```sh
sudo apt install ./youtube-music-desktop-app_2.1.0_amd64.deb
```

> **提示**：若将 `.deb` 放在个人主目录并使用 `sudo apt install` 安装，终端可能会输出 `N: 由于文件'...'无法被用户'_apt'访问，已脱离沙盒并提权为根用户来进行下载`，这是 `apt` 读取个人目录本地文件时的正常提示，不影响安装结果。

---

## 🛠️ 本地开发与打包

仓库已全面使用 **Node.js (v20+)** 与 **pnpm**：

```sh
# 克隆仓库
git clone git@github.com:yuehan1228/ytmdesktop.git
cd ytmdesktop

# 安装依赖
pnpm install

# 启动开发环境
pnpm start

# 类型检查
pnpm typecheck
```

### 构建 Ubuntu `.deb` 安装包

构建 Debian/Ubuntu 包需要先安装 `fakeroot` 和 `dpkg`：

```sh
pnpm exec electron-forge make --targets=deb
```

构建完成后，`.deb` 安装包位于 `out/make/deb/x64/` 目录下；如需构建全部配置平台目标可运行 `pnpm make`（在 Linux 上需额外安装 `rpm` / `rpm-build`）。

---

## 🙏 致谢与开源协议

- 感谢上游项目 **[ytmdesktop/ytmdesktop](https://github.com/ytmdesktop/ytmdesktop)** 及所有贡献者的工作。
- 本项目继续遵循 **[GPL-3.0](LICENSE)** 开源协议发布。

### 上游项目主要贡献者

[<img alt="adlerluiz" src="https://avatars.githubusercontent.com/u/2112638?v=4&s=240" width="120" height="120">](https://github.com/adlerluiz)
[<img alt="NovusTheory" src="https://avatars.githubusercontent.com/u/3434404?v=4&s=240" width="120" height="120">](https://github.com/NovusTheory)
[<img alt="mingjun97" src="https://avatars.githubusercontent.com/u/15214491?v=4&s=240" width="120" height="120">](https://github.com/mingjun97)
[<img alt="rickpalmeira" src="https://avatars.githubusercontent.com/u/4140033?v=4&s=240" width="120" height="120">](https://github.com/rickpalmeira)
[<img alt="Alipoodle" src="https://avatars.githubusercontent.com/u/17199186?v=4&s=240" width="120" height="120">](https://github.com/Alipoodle)
[<img alt="flleeppyy" src="https://avatars.githubusercontent.com/u/18307183?v=4&s=240" width="120" height="120">](https://github.com/flleeppyy)
[<img alt="zagoruev" src="https://avatars.githubusercontent.com/u/986243?v=4&s=240" width="120" height="120">](https://github.com/zagoruev)
[<img alt="Venipa" src="https://avatars.githubusercontent.com/u/17952364?v=4&s=240" width="120" height="120">](https://github.com/Venipa)
[<img alt="serjan-nasredin" src="https://avatars.githubusercontent.com/u/67647968?v=4&s=240" width="120" height="120">](https://github.com/serjan-nasredin)
[<img alt="TotalChris" src="https://avatars.githubusercontent.com/u/41809916?v=4&s=240" width="120" height="120">](https://github.com/TotalChris)
[<img alt="ArnyminerZ" src="https://avatars.githubusercontent.com/u/12086466?v=4&s=240" width="120" height="120">](https://github.com/ArnyminerZ)
[<img alt="TotallyNotInUse" src="https://avatars.githubusercontent.com/u/56458705?v=4&s=240" width="120" height="120">](https://github.com/TotallyNotInUse)
[<img alt="ddarkr" src="https://avatars.githubusercontent.com/u/6638675?v=4&s=240" width="120" height="120">](https://github.com/ddarkr)
[<img alt="pinkiesky" src="https://avatars.githubusercontent.com/u/7098424?v=4&s=240" width="120" height="120">](https://github.com/pinkiesky)
[<img alt="NNowakowski" src="https://avatars.githubusercontent.com/u/16933892?v=4&s=240" width="120" height="120">](https://github.com/NNowakowski)
[<img alt="dm3ch" src="https://avatars.githubusercontent.com/u/5025313?v=4&s=240" width="120" height="120">](https://github.com/dm3ch)
[<img alt="Vistaus" src="https://avatars.githubusercontent.com/u/1716229?v=4&s=240" width="120" height="120">](https://github.com/Vistaus)
[<img alt="smarquespt" src="https://avatars.githubusercontent.com/u/1302668?v=4&s=240" width="120" height="120">](https://github.com/smarquespt)
[<img alt="peter9811" src="https://avatars.githubusercontent.com/u/22783445?v=4&s=240" width="120" height="120">](https://github.com/peter9811)
[<img alt="KageRyo" src="https://avatars.githubusercontent.com/u/36478298?v=4&s=240" width="120" height="120">](https://github.com/KageRyo)
[<img alt="andrew000" src="https://avatars.githubusercontent.com/u/11490628?v=4&s=240" width="120" height="120">](https://github.com/andrew000)
[<img alt="danparidae" src="https://avatars.githubusercontent.com/u/7272087?v=4&s=240" width="120" height="120">](https://github.com/danparidae)
[<img alt="tbvjaos510" src="https://avatars.githubusercontent.com/u/32216112?v=4&s=240" width="120" height="120">](https://github.com/tbvjaos510)
[<img alt="andia89" src="https://avatars.githubusercontent.com/u/6475757?v=4&s=240" width="120" height="120">](https://github.com/andia89)
[<img alt="nils-kt" src="https://avatars.githubusercontent.com/u/34674720?v=4&s=240" width="120" height="120">](https://github.com/nils-kt)
[<img alt="Nerogar" src="https://avatars.githubusercontent.com/u/3390934?v=4&s=240" width="120" height="120">](https://github.com/Nerogar)
[<img alt="nattadasu" src="https://avatars.githubusercontent.com/u/49780229?v=4&s=240" width="120" height="120">](https://github.com/nattadasu)
[<img alt="mkotb" src="https://avatars.githubusercontent.com/u/6364146?v=4&s=240" width="120" height="120">](https://github.com/mkotb)
[<img alt="chaoky" src="https://avatars.githubusercontent.com/u/9826702?v=4&s=240" width="120" height="120">](https://github.com/chaoky)
[<img alt="ElectricalBoy" src="https://avatars.githubusercontent.com/u/15651807?v=4&s=240" width="120" height="120">](https://github.com/ElectricalBoy)

[license-img]: https://img.shields.io/github/license/yuehan1228/ytmdesktop.svg?style=for-the-badge&logo=librarything
[license-url]: https://github.com/yuehan1228/ytmdesktop/blob/development/LICENSE
[release-img]: https://img.shields.io/github/v/release/yuehan1228/ytmdesktop.svg?style=for-the-badge&logo=flattr
[release-url]: https://github.com/yuehan1228/ytmdesktop/releases/
[download-img]: https://img.shields.io/github/downloads/yuehan1228/ytmdesktop/total.svg?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyBhcmlhLWhpZGRlbj0idHJ1ZSIgZGF0YS1wcmVmaXg9ImZhcyIgZGF0YS1pY29uPSJjbG91ZC1kb3dubG9hZC1hbHQiIGNsYXNzPSJzdmctaW5saW5lLS1mYSBmYS1jbG91ZC1kb3dubG9hZC1hbHQgZmEtdy0yMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB2aWV3Qm94PSIwIDAgNjQwIDUxMiI+PHBhdGggZmlsbD0iI0ZGRiIgZD0iTTUzOCAyMjdjNC0xMSA2LTIzIDYtMzVhOTYgOTYgMCAwMC0xNDktODAgMTYwIDE2MCAwIDAwLTI5OSA4OCAxNDQgMTQ0IDAgMDA0OCAyODBoMzY4YTEyOCAxMjggMCAwMDI2LTI1M3ptLTEzMyA4OEwyOTkgNDIxYy02IDYtMTYgNi0yMiAwTDE3MSAzMTVjLTEwLTEwLTMtMjcgMTItMjdoNjVWMTc2YzAtOSA3LTE2IDE2LTE2aDQ4YzkgMCAxNiA3IDE2IDE2djExMmg2NWMxNSAwIDIyIDE3IDEyIDI3eiIvPjwvc3ZnPg==
[download-url]: https://github.com/yuehan1228/ytmdesktop/releases/
