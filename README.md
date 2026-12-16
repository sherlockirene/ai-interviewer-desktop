[![License](https://img.shields.io/badge/license-Personal_Noncommercial-blue)](LICENSE)
[![Stars](https://img.shields.io/github/stars/sherlockirene/ai-interviewer-desktop?style=flat)](https://github.com/sherlockirene/ai-interviewer-desktop/stargazers)

# 面试舱

源码可见，允许个人修改、编译和求职自用。未经另行授权不得商用或分发安装包。自编译客户端使用官方服务时仍适用账号、额度和计费规则。

[源码许可](LICENSE) · [官方发行版协议](EULA.md) · [贡献授权](CONTRIBUTING.md) · [第三方声明](THIRD_PARTY_NOTICES.md)

[下载最新版 · GitHub Releases](https://github.com/sherlockirene/ai-interviewer-desktop/releases/latest) · [官网备用下载](https://www.simpleloop.cn/)

一款为真实面试场景设计的桌面级辅助工具。  

> 它不会打断会议，也不会替你“代答”，  
> 不会替你做决定，也不会声称知道所有答案；  

**但它让你在关键时刻，能更快走到答案的边缘。**

---

## 它可能适合你，如果你…

### 🧑‍💻 作为用户（User / Interviewee）

- 需要在技术 / 产品 / 行为面试中快速理解复杂问题  
- 希望在远程会议中，迅速抓住重点，整理思路，给出答案，而不是低头查资料  
- 面对多轮追问或即兴提问时，希望有辅助思路提示  
- 面试结束后需要快速生成回顾摘要或复盘材料  
- 想把会议语音、问题、建议统一整理、存档并可重访

### 👨‍🔧 作为开发者（Developer / Contributor）

- 对“工程质量比炫技更重要”的工具有偏好  
- 想参与一个边界清晰、结构克制的 Electron 项目  
- 期待参与一个与 AI 深度协作的工程化实践，让 AI 在文档、提示与内容生成中成为高效的生产力伙伴。

如果以上描述让你点了下头，那你大概来对地方了。

---

## 我们希望做到：

- 🎙 **实时语音转写**  
  把现场语音实时转成文字，让你专注听懂问题而不再费力记录。

- 🔔 **关键词唤醒触发 AI**  
  通过特定关键词自动唤醒 AI 参考回答，让系统在关键时刻更贴心，而不是每次都打断你的思路。

- 🧠 **记忆与智能检索**
  支持跨会话的**短期与长期记忆**能力，**RAG搜索**，允许接入**自定义知识库**。  
  给软件装上“记忆 + 大脑”：不只是记住重点，还能翻阅历史线索，让 AI 给出贴近上下文的建议。

- 📦 **定制知识库接入**  
  支持把自己的知识库扩展到体系中，让参考回答更贴合你的场景与习惯。

- 🤖 **AI 参考回答**  
  把全球的 AI 当作你的外接大脑，帮你丰富思路，但不替你做决定。

- 🖥 **桌面级运行**  
  始终独立于会议软件之外，随时隐藏，只在需要时伸出援手。

- 🧩 **清晰的应用层架构**  
  结构分明，便于实验、调试和扩展，而不是一坨看不懂的业务堆栈。

我们更关心它在关键时刻是否可靠，  
而不是功能列表是否热闹。

---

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

## **我们怎么测试？**

- `pnpm test:billing` 运行支付、套餐和计费相关的本地测试。使用模拟响应，不需要支付宝商户号、私钥或沙箱账号。周期订阅会话刷新同样使用模拟响应，不启用真实订阅。
- `pnpm test` 运行默认测试集，需要 Electron、Node 原生模块和浏览器等运行依赖。在干净环境中请先完成依赖安装，测试命令会自动同步 VAD 资源并生成页面测试使用的样式。
- `pnpm vitest` 进入本地监听模式。连接真实服务的专项验收请单独配置，切勿把支付密钥写入客户端或提交到仓库。

- `pnpm dev:ui`
  启动一个带有开发专用测试页面的模式。
  **更像一张实验台，方便观察和验证一些交互与边缘行为。**

- `pnpm dev:stt`
  显式强制使用 macOS STT provider，但最终仍复用 `pnpm dev`。
  **主要用于排查平台相关差异，而不是日常必需命令。**

- `pnpm storybook`  
  启动带着 Tailwind watch 的 Storybook。
  **就像给组件开了个“小试衣间”，  让你在隔离环境下快速看看 UI 长什么样，是不是能用。**

我们倾向于：
**在变更前有测试，在变更后有反馈。**
不激进，但认真对待质量。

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

## 项目结构

- `src/main`  
  Electron 主进程与系统级能力入口。  
  **稳定层：大多数功能开发不发生在这里。**

- `src/preload`  
  Renderer 与系统能力之间的安全边界。  
  **安全敏感层：只做桥接，不承载业务逻辑。**

- `src/renderer`  
  应用的主要工作区：UI、应用层编排、状态流转。  
  **如果你要改功能，这里是第一站。**

- `src/lib` / `src/shared`  
  与 Electron / UI 解耦的可复用逻辑与类型。  
  **可测试、可复用、适合长期维护。**

## 技术概览

Electron · React · TypeScript · Vite  
Vitest · Storybook · Tailwind CSS · Pino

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
[`docs/DESKTOP_RELEASE.md`](docs/DESKTOP_RELEASE.md)。

当前 release 链会在 macOS 打包前自动构建 `SpeechSttHelper`，并把 helper 一并带入应用包。
因此 macOS release 产物不再依赖外部手工注入 `MAC_SPEECH_STT_BINARY`。

更新器的本地 generic feed 验收方式见
[`docs/product/release-macos.md`](docs/product/release-macos.md)。

更详细的技术与架构说明，请参见 `TECHNOLOGY.md` 与 `docs/ARCHITECTURE.md`。

本项目仍在持续演进中，
重点放在**工程质量、边界清晰与真实可用性**。

如果你对这些价值观有共鸣，
欢迎使用、交流，或参与改进。
