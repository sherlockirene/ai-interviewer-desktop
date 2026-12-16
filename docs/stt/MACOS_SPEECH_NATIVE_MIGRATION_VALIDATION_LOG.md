# macOS Speech 原生模块迁移验收记录

## 验收环境

- 日期：2026-07-11
- 硬件架构：`arm64`（`uname -m`）
- Node 架构：`arm64`（`process.arch`）
- Node 版本：`24.2.0`
- Electron 版本：`34.5.8`
- Python：`3.11.14`
- 分支：`codex/macos-stt-helper-cleanup`

## 自动验证

所有 Vitest 均使用 `--maxWorkers=1 --no-file-parallelism`，未并行运行测试。

```text
Test Files  15 passed (15)
Tests       58 passed (58)
```

覆盖范围包括：

- 原生 Adapter 的事件转发、generation 隔离和幂等生命周期；
- arm64/x64 架构选择、Rosetta 拒绝和构建契约；
- Node/Electron 缓存与 Loader ABI 校验；
- 权限查询与用户主动授权边界；
- CoreAudio 输入设备委托；
- Swift 串行队列、计时器、资源清理与 ThreadSafeFunction 契约；
- Main Service、AuthorizationCenter 和 Preload IPC 回归；
- Helper 清理、开发启动和发布命令契约；
- 发布包结构、架构、用途描述和签名身份门禁。

其他命令：

- `pnpm typecheck`：通过；
- `pnpm test`：严格串行执行，`746` 个测试文件通过、`2` 个跳过，`4831` 个测试
  通过、`5` 个跳过；
- `pnpm compile:app`：Main、Preload、Renderer 均构建成功；
- `pnpm lint`：退出码为 0，但仓库现有命令输出为 `Checked 0 files`，不将其作为
  已检查全部源文件的证据；
- `git diff --check`：通过。

## 原生构建证据

相同的 `auto-native` 入口分别生成 Node 与 Electron 运行时缓存：

```text
native-build/node/mac-speech/macSpeechNative.node:
Mach-O 64-bit bundle arm64

native-build/electron/mac-speech/macSpeechNative.node:
Mach-O 64-bit bundle arm64
```

Swift 静态核心、Objective-C++ N-API 桥和 Electron headers 构建均实际执行成功。
原生权限查询实际返回结构化麦克风与语音识别状态，CoreAudio 实际枚举到 2 个输入设备。

## ad-hoc 发布包

执行：

```bash
PYTHON=python3.11 pnpm package:prod:mac:adhoc
pnpm run verify:mac-speech-native-package -- \
  "dist/v0.0.37/mac-arm64/面试舱.app" arm64
```

结果：

- App、ZIP 和 DMG 构建完成；
- `codesign --verify --deep --strict --verbose=2` 通过；
- 包内 `macSpeechNative.node` 为 arm64；
- App 与 `.node` 均为 ad-hoc 身份，`TeamIdentifier=not set`；
- `NSMicrophoneUsageDescription` 存在；
- `NSSpeechRecognitionUsageDescription` 存在；
- 包内没有旧 Speech STT Helper Bundle、可执行文件或 Bundle ID；
- 手工再次执行发布门禁通过。

## 未在当前环境执行的验收

### Developer ID

当前执行未使用 Developer ID 发布证书，因此未执行 Developer ID 签名、公证及正式
Team ID 验收。发布流程已经接入 `afterSign` 门禁；需要在具备证书的发布环境运行
`pnpm package:prod:mac:developerid` 后补充证据。

### Intel x64

当前机器为 Apple Silicon，未执行 Intel 真机运行验收。x64 架构选择和拒绝交叉编译
规则已有自动测试，但不能替代 Intel 真机的编译、权限和识别验证。

### 用户交互

自动验证不会主动触发 macOS TCC 弹窗。首次授权显示名称、真实语音 partial/final、
一键隐藏和退出后麦克风指示释放，需要从生成的 ad-hoc App 由用户主动操作验收。

## 用户反馈回归验证

收到两项首轮手测反馈后完成根因修复：

- `pnpm dev`：恢复为 electron-vite 默认快速开发入口，保留 HMR、终端日志和既有 E2E
  启动契约，不用于 macOS Speech/TCC 验收。
- `pnpm dev:macos-stt`：启动前执行应用编译、Electron 原生模块准备、
  `electron-builder --mac dir`、完整 ad-hoc 深度签名及发布包门禁，然后通过
  `/usr/bin/open -n -W` 交给 LaunchServices 启动生成的 `面试舱.app`；App stdout/stderr
  写入常规日志文件，并由 `tail -F` 实时输出到当前终端，避免将 LaunchServices 标准流直接
  指向伪终端设备。该路径避免 Node 直接执行 Mach-O 时将 TCC `responsibleProc` 归属到 IDE。
  `dev:stt`、`dev:stt:macos` 和 `dev:real` 已兼容转向该安全入口。
- 物理麦克风：恢复旧实现的 CoreAudio 路由条件等待，并恢复多通道逐 buffer 能量选优
  降混。Node 与 Electron 原生模块重新编译成功，更新后的 ad-hoc App、ZIP 和 DMG
  重新打包并通过严格签名检查。

由于自动化环境无法向用户选择的物理麦克风说话，真实转写文本仍需用户对更新产物
复测；BlackHole 与物理麦克风的差异路径现已与旧版行为对齐。

## Pending 直写与重复诊断

- macOS Speech 原生层改为上报累计 final，业务增量只由 Renderer 的 macOS 专用归并器生成。
- 首次 final、累计扩展、重复回调、标点差异、回退、无法安全判断的改写和会话重置均有纯函数测试。
- macOS partial 仅以内联临时尾部显示在 Pending 编辑器；final 继续由 Coordinator 自动写入 Pending。
- macOS 路径不再渲染大块转写浮层；OpenAI／腾讯 ASR 的按次浮层、VAD、试听和采集面板保留。
- `MACOS_STT_DIAGNOSTIC=1` 时输出 `native-received`、`normalized`、`pending-applied` 三阶段日志，只包含会话序号、事件序号、长度、进程内短哈希、关系和决策，不包含转写原文或音频。
- Renderer 通过 `window.App.logger` 注入日志能力，未引入 Preload 的 Node Logger；`pnpm compile:app` 验证 Main、Preload、Renderer 构建成功。

最终自动验证：

- `pnpm test`：严格单 worker、禁止文件并行；`749` 个测试文件通过、`2` 个跳过，`4848` 项测试通过、`5` 项跳过。
- `pnpm typecheck`：通过。
- `pnpm compile:app`：通过。
- 未启动应用、未触发 TCC、未执行截图；真实远端音频体验由用户后续手测。

## 结论

当前 arm64 环境已经完成代码、原生编译、应用编译、ad-hoc 打包、签名和包结构门禁。
Developer ID、Intel 真机以及需要主动操作的 TCC/真实语音体验保持为明确的外部验收项。

## 长占用识别重复回归修复

- 根因确认：旧实现的静音计时器直接把 `bestTranscription` 的可变 partial 快照上报为 final，既没有 `endAudio()`，也没有等待 Apple 的 `result.isFinal`；Renderer 再把这些快照逐次追加，形成大段重复。
- 原生层现按静音切分滚动识别段：结束当前 request 后立即建立下一段，旧段只在 Apple 返回真实 `isFinal` 时提交一次；停止时不再伪造 final。
- Renderer 将每个原生 final 视为独立分段，不再跨段做累计前缀裁剪；当前 partial 只作为 provisional 展示。
- Pending 文本框仅显示已确认内容；provisional 使用紧凑的灰色斜体行并带“正在识别”可访问标签，不写入草稿。
- 默认 `batch_only` 与 streaming 两条事件路径都接入安全诊断器；不再依赖 Renderer 中的 `process.env`。设置 `APP_LOG_LEVEL=debug` 与 `AI_DEV_LOG_FILE` 即可取得 `native-received` 和 `normalized` 事件。
- `pnpm test` 严格串行通过：`750` 个测试文件通过、`2` 个跳过，`4848` 项测试通过、`5` 项跳过；`pnpm typecheck` 与 `pnpm compile:app` 通过。
- 全程未启动应用、未播放录音、未触发 TCC；真实远端音频仍由用户手测。

### 确定性分段实现

- 固定 WAV A/B 探针证明 URL 与单声道 PCM 路径产生完全相同的 `31 partial → 1 final → completed(success=true)` 事件序列。
- 正式 Swift 运行时删除重叠 task：静音只调用 `endAudio()`；finishing 音频进入 5 秒 backlog；`didFinishRecognition` 提交 final，`didFinishSuccessfully` 后才创建下一段。
- 原生 ABI 2 使用 `sessionId/segmentId/revision/kind/text` 结构化事件，经 Main 和 Preload 无损转发。
- Renderer partial 使用 replace-only 投影并绕过通用 partial 累加；Pending 使用 session + segment 幂等，同段重放忽略、不同段相同文字保留。
- 诊断边界改为 `native-emitted → ipc-forwarded → renderer-received → projection-applied → pending-applied`；跨进程依赖事件 ID，不依赖文本 hash。
- 脱敏真实事件 fixture 的组合回放已验证 rewrite 不产生历史拼接，唯一 final 正确进入 Pending。
- 最终 `pnpm test` 严格使用单 worker、禁止文件并行：`756` 个测试文件通过、`2` 个跳过，`4866` 项测试通过、`5` 项跳过。
- `pnpm typecheck`、`pnpm compile:app`、`pnpm auto-native-node` 与 `git diff --check` 均通过；未启动应用、未播放录音、未触发 TCC。

## 安全存储、STT 诊断与整轮复盘进度

- 启动期认证读取改为复用一次安全快照；诊断日志证明用户反馈的两次钥匙串访问分别来自
  读取已保存会话和刷新后写回令牌。由于当前 Electron 版本不具备可安全替换的异步
  `safeStorage` API，未改变钥匙串访问行为。
- macOS STT 的高频诊断仅在 `MACOS_STT_DIAGNOSTIC=1` 时输出。普通
  `pnpm dev:macos-stt` 不输出 `[stt:macos:diag]`；需同时设置 `APP_LOG_LEVEL=debug`、
  `MACOS_STT_DIAGNOSTIC=1` 与 `AI_DEV_LOG_FILE` 才记录诊断 NDJSON。
- 整轮复盘和整轮评分在逐卡补齐、整轮汇总阶段均显示全局进度遮罩。普通复盘可取消：
  串行执行器停止尚未开始的卡片并保留已完成结果；面试官评分没有可取消的领域用例，
  因而遮罩不展示无效取消操作。
- 进度遮罩提供中英文文案、无障碍状态播报、单卡进度与当前卡片序号；Storybook 覆盖
  逐卡、整轮汇总与失败三种状态。

本轮自动验证：

- 组件与详情集成测试：`17` 项通过；Storybook 测试退出码为 `0`。
- `pnpm typecheck`：通过。
- `pnpm compile:app`：通过；仅保留既有动态／静态 import 分包提示。
- `pnpm test`：严格单 worker、禁止文件并行；`759` 个测试文件通过、`2` 个跳过，
  `4877` 项测试通过、`5` 项跳过，耗时 `173.55 s`。
- `git diff --check`：在文档更新后重新执行。

未执行的用户手测：不启动应用、不触发 TCC 或钥匙串弹窗。请手测两种整轮模式的遮罩、
普通复盘取消后的已完成结果保留，以及显式 STT 诊断开关。钥匙串二次弹窗的行为按当前
决策保持不变。
