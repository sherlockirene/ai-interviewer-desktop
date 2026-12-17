# 开发指南

[返回面试舱首页](../README.md)

## Quick Start
请使用node 20
```bash
# macOS/Linux
nvm install 20
nvm use 20
node -v         # 应该显示 v20.x.x

# Windows (nvm-windows)
nvm install 20.4.0
nvm use 20.4.0
node -v
```

```bash
pnpm install
pnpm dev
```
**默认连接官方服务。** 单独运行本仓库的 `pnpm dev` 和普通生产构建默认使用 `https://api.simpleloop.cn`，无需部署后端。登录、支付和云端用量均针对真实账号，可能产生费用。请使用虚拟测试资料。

如有本地后端，可在项目根目录创建不提交的 `.env.development.local`，写入 `API_BASE_URL=http://localhost:8787`。重启 `pnpm dev` 后生效。macOS 的 `pnpm dev:real` 显式使用官方服务，优先于本机文件。开发配置不影响普通生产构建。Windows 专用测试和发布通道仍使用各自配置。

开发启动时，终端和窗口标题会显示实际 API 来源，macOS Dock 徽标显示「本地」「生产」或「自定义」。生产环境可能真实计费。切换后请重启进程。

| 命令 | 目标 |
| --- | --- |
| `pnpm dev` | 读取本机配置，无配置时使用官方服务 |
| `pnpm dev:local` | 本地 8787 端口，需要独立启动后端。不可用时不会自动切换到生产 |
| `pnpm dev:real` | 官方服务，使用 macOS 签名开发包和系统语音能力 |

在 macOS 上，`pnpm dev` 现在会自动完成以下步骤：

- 构建 `SpeechSttHelper`
- 注入 `STT_PROVIDER=macos`
- 注入 `MAC_SPEECH_STT_BINARY`

也就是说，日常开发不再需要先手动执行 `pnpm dev:stt`。

如果你在排查 macOS STT 授权问题，可显式开启详细授权日志：

```bash
pnpm dev:stt:auth-verbose
```

> 本项目需要 Python 3.11（node-gyp 依赖 distutils），不支持 Python 3.12。

如果遇到gyp报distutils缺失的错误：
```
ModuleNotFoundError: No module named 'distutils'`
```

完成以下配置：
```
pnpm config set python $(which python3.11)
python3.11 -m venv .venv
source .venv/bin/activate
python --version        # Python 3.11.x
pip install setuptools

pnpm install
pnpm exec electron-rebuild -f -w better-sqlite3
```

## 我们怎么开发？

在这个项目里，我们更看重**工程的稳健程度**，而不是单纯的“功能丰富”。
我们相信：

- **工程优先于功能**
  功能是用来实现价值的，而稳固的工程是让价值持续发挥的根基。

- **稳定优先于完整**
  与其追求一口气把所有功能塞满，我们更愿意一步一个脚印，把每个点做好、做稳，然后再继续。

在我们的日常开发中，这种文化体现在：

- 写代码前先写测试，让意图清晰可验证；
- 改动前了解风险，改动后立刻有反馈；
- 遇到复杂边界，先思考再写代码，而不是先动手再修 bug。

用一句更形象的话说：

> **我们不追求炫技的“大爆发”，
> 而是追求可预测、可理解、可维护的“稳步推进”。**

这个文化不激进，却是让改动变得可控、团队变得轻松、项目变得可持续的重要力量。
> **慢慢来，比较快！**

## AI Agent 文档约定
我们深度用了 **AI Agent 辅助开发** 的路线，
部分计划与文档由 Agent（如 Codex）参与完成。

因此，以下文件主要是**写给 Agent 看**的：

- **AGENTS.md**
- **TECHNOLOGY.md**
- **docs/ARCHITECTURE.md**

它们的存在是为了让 Agent 清楚自己在做什么。
**如果你并不确定这些文件的约束与角色，请不要随意修改它们。**

如果你也希望以类似方式协作，可以参考：
**HOW_TO_WORK_WITH_AGENT.md**

此外：
- **plan.md** 定义了项目的功能拆解与进度安排，它是一个供人类与 Agent 共读的执行计划。

## 发布打包（macOS）

- 本地 Ad-hoc 构建测试：`pnpm package:prod:mac:adhoc`
- 本地 Developer ID 构建测试：`pnpm run release:mac:developerid`
- 本地更新冒烟：`pnpm smoke:update:local`

生产包只由推送 `v*` tag 触发的 GitHub Actions 构建。三平台构建和 SHA-256
校验通过后，Actions 在本仓库创建 GitHub Release，再把同一批包镜像到 OSS。
GitHub Release 是生产包唯一真相源，OSS 仅作备用。手动 workflow_dispatch
只生成短期测试工件，不创建 Release；本地发布与上传命令已禁用。

客户端优先从 GitHub Release 检查和下载更新，仅在 GitHub 请求失败时回退 OSS。
macOS 更新下载对应架构 DMG 后在 Finder 打开；Ad-hoc 签名需要用户手动安装。
当前 CI 对 macOS 使用 Ad-hoc 签名，Windows 包未签名，尚无 Developer ID、公证
或 Windows 代码签名证书。

Actions 需在仓库 Secrets 中配置 `OSS_ACCESS_KEY_ID` 和
`OSS_ACCESS_KEY_SECRET`。发布步骤与本地测试说明见
[`docs/DESKTOP_RELEASE.md`](DESKTOP_RELEASE.md)。

当前 release 链会在 macOS 打包前自动构建 `SpeechSttHelper`，并把 helper 一并带入应用包。
因此 macOS release 产物不再依赖外部手工注入 `MAC_SPEECH_STT_BINARY`。

更新器的本地 generic feed 验收方式见
[`docs/product/release-macos.md`](product/release-macos.md)。
