<p align="center"><img src="src/resources/public/logo.png" width="88" alt="面试舱"></p>
<h1 align="center">面试舱 · AI 面试助手</h1>
<p align="center"><strong>AI Interview Assistant &amp; Interview Copilot</strong><br>
用简历和岗位要求准备模拟面试，实时转写对话，把没答好的问题变成下一次练习。</p>

<p align="center">
  <a href="https://github.com/sherlockirene/ai-interviewer-desktop/releases/latest"><img alt="下载最新版" src="https://img.shields.io/github/v/release/sherlockirene/ai-interviewer-desktop?label=下载最新版&amp;color=18745e"></a>
  <a href="https://github.com/sherlockirene/ai-interviewer-desktop/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sherlockirene/ai-interviewer-desktop"></a>
  <a href="LICENSE"><img alt="个人非商业许可" src="https://img.shields.io/badge/license-Personal_Noncommercial-blue"></a>
</p>
<p align="center"><strong><a href="https://github.com/sherlockirene/ai-interviewer-desktop/releases/latest">下载 Windows / macOS 版</a></strong> · <a href="https://www.simpleloop.cn/">官网备用下载</a> · <a href="#下载安装">安装指南</a> · <a href="#开发者专区">从源码运行</a></p>

## 功能介绍

**面试准备与实时辅助**　对照简历和岗位要求准备模拟面试，实时转写对话，结合个人知识库获取 AI 回答建议。

<p align="center">
  <a href="assets/screenshots/01-interview-preparation.png"><img src="assets/screenshots/01-interview-preparation.png" width="32%" alt="面试主界面，简历与岗位要求"></a>
  <a href="assets/screenshots/02-live-transcription.png"><img src="assets/screenshots/02-live-transcription.png" width="32%" alt="实时语音转写"></a>
  <a href="assets/screenshots/03-ai-answer-cards.png"><img src="assets/screenshots/03-ai-answer-cards.png" width="32%" alt="AI 回答卡片"></a>
</p>

**面试复盘**　回看每道题的回答，结合能力分析和整场报告，找出需要补充的细节。

<p align="center">
  <a href="assets/screenshots/04-question-review.png"><img src="assets/screenshots/04-question-review.png" width="32%" alt="单题复盘"></a>
  <a href="assets/screenshots/05-review-analysis.png"><img src="assets/screenshots/05-review-analysis.png" width="32%" alt="能力分析"></a>
  <a href="assets/screenshots/06-session-report.png"><img src="assets/screenshots/06-session-report.png" width="32%" alt="整场面试报告"></a>
</p>

**持续练习**　把难题加入复习计划，先独立作答，再对照参考答案查看进步。

<p align="center">
  <a href="assets/screenshots/07-review-plan.png"><img src="assets/screenshots/07-review-plan.png" width="32%" alt="复习计划"></a>
  <a href="assets/screenshots/08-practice-answer.png"><img src="assets/screenshots/08-practice-answer.png" width="32%" alt="独立作答"></a>
  <a href="assets/screenshots/09-reveal-answer.png"><img src="assets/screenshots/09-reveal-answer.png" width="32%" alt="参考答案与练习记录"></a>
</p>

## 下载安装

打开 [GitHub Releases 最新版](https://github.com/sherlockirene/ai-interviewer-desktop/releases/latest)，在 **Assets** 中按文件名末尾选择安装包。访问较慢时可从[官网](https://www.simpleloop.cn/)下载。

| 设备 | 文件名末尾 | 安装方式 |
| --- | --- | --- |
| Mac · M 系列芯片 | `mac-arm64.dmg` | 打开 DMG，将面试舱拖入「应用程序」 |
| Mac · Intel 处理器 | `mac-x64.dmg` | 打开 DMG，将面试舱拖入「应用程序」 |
| Windows 64 位 x64 | `windows-x64-setup.exe` | 运行安装程序，按提示完成安装 |

Mac 用户可在苹果菜单的「关于本机」查看芯片或处理器。首次打开时若 macOS 提示无法验证开发者，请先核实安装包来自上方官方渠道，再到「系统设置 → 隐私与安全性」中找到面试舱，选择「仍要打开」。

## 首次使用

1. [注册账号](https://www.simpleloop.cn/register)并登录桌面客户端。
2. 在设置中选择官方 AI 服务、自带 API Key（BYOK）或 Ollama 本地模型。官方服务按账号权益和用量计费。
3. 新建面试，添加简历和岗位要求，选择音频输入设备。先试说一句话，确认能看到转写。
4. 结束后打开复盘报告，选一道想改进的问题加入复习计划。

[常见问题与更新方法](docs/FAQ.md) · [使用文档](https://www.simpleloop.cn/docs) · [联系支持](mailto:support@simpleloop.cn)

## 开发者专区

桌面端使用 Electron、React、TypeScript 和 Vite。准备好 Node.js 20 和 pnpm 后，在仓库根目录运行以下命令。

```bash
pnpm install
pnpm dev
```

**默认连接官方服务**，无需自行部署后端。登录、支付和云端用量关联真实账号，可能产生费用。开发时请使用虚拟资料。

[开发环境与本地后端](docs/DEVELOPMENT.md) · [项目架构](docs/ARCHITECTURE.md) · [测试与调试](docs/TESTING.md) · [发布流程](docs/DESKTOP_RELEASE.md)

## 许可与联系方式

[源码许可](LICENSE)允许个人非商业修改、编译和求职自用。未经另行授权不得商用或分发安装包。自行编译的客户端使用官方服务时仍适用账号、额度和计费规则。商业授权请联系 [support@simpleloop.cn](mailto:support@simpleloop.cn)。

[官方发行版协议](EULA.md) · [贡献授权](CONTRIBUTING.md) · [第三方声明](THIRD_PARTY_NOTICES.md)
