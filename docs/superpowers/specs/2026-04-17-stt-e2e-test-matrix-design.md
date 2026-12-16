# STT E2E 测试矩阵设计

## Context

STT（语音转文字）涉及 3 个 provider（macOS、OpenAI、Tencent ASR）、VAD 管线、Silero Refine、Cloud Track、状态机等多个子系统。当前有 50+ 单元测试，但 **0 个 E2E 测试**。

### 现有 Mock 机制

- `TENCENT_EGRESS_AUTH_MODE=mock` 时，后端返回 mock 凭证（`TMPID_/TMPKEY_/TMPTOKEN_` 前缀）
- 前端检测到 mock 凭证 → 直接返回 `MOCK_RESULT_TEXTS` 预设文本，**不调用腾讯 API，零费用**
- 每次 transcribe 返回不同文本（cursor 递增），适合验证连续性
- mock 只跳过 transcribe 的网络调用，**不绕过 reserve/settle 链路**，计费流程仍然完整执行

### 目标

验证 STT 从录音→识别→提交→生成问题的**完整业务链路**在 E2E 层面正常工作。

### 约束

- **不修改任何 production 代码**
- **不验证转录质量**：mock 文本固定，无实际语音输入
- **不依赖具体文本内容**：断言精确匹配已知 mock 文本

---

## 设计决策

### E2E 测试框架选择

使用 **Playwright**（项目已安装 `playwright: ^1.53.1`），而非 Vitest + jsdom。

理由：
- jsdom 无真实 DOM 渲染能力，无法验证交互状态切换
- 项目已有 `__tests__` 目录下的单元测试使用 jsdom，E2E 应分离
- Playwright 支持 Electron 应用自动化

### 选择器稳定性策略

本项目有 i18n 多语言支持（zh-CN / en），所有 `aria-label` 通过 `i18n.t()` 动态解析。

| 优先级 | 策略 | 说明 |
|--------|------|------|
| **P0** | `data-testid` | 最高优先级，不受 i18n 影响 |
| **P1** | 结构性 `data-*` 属性 | `data-stt-provider-id`、`data-preset-id` 等程序内部标识 |
| **P2** | `role` + 模糊匹配 | 降低 i18n 敏感度 |
| **P3** | CSS 结构定位 | 依赖 DOM 层级结构 |
| **P4** | 键盘操作 | 不依赖任何选择器 |
| **P5** | `aria-label` 精确匹配 | **避免使用** |

### STT 状态观测策略

STT 按钮是 toggle 按钮，不使用 aria-label 文本判断状态：

- **Capturing**：`[data-testid="stt-button"]` 内包含 `[data-testid="pending-stt-stop-glyph"]` 子元素
- **Idle**：`[data-testid="stt-button"]` 内**不**包含 `pending-stt-stop-glyph`

### Settings 关闭策略

使用 `Escape` 键盘事件，不使用 `aria-label="Close dialog"`（受 i18n 影响）。

### 音频流 Mock 策略

`TencentAsrSentenceProvider.transcribe()` 在 mock 模式下忽略音频内容，但仍需要音频管线产生数据流经 transcribe() 入口。

E2E 测试中通过 `page.evaluate()` 注入一个振荡器产生的 `MediaStream` 到 `navigator.mediaDevices.getUserMedia`，使音频管线启动。音频内容本身无关紧要。

**auto-commit 场景需要间歇性音频**（振荡器 on/off 交替），因为 auto-commit 触发条件是检测到一段静默期。持续振荡器永远不会触发 auto-commit。

### macOS 本地 provider 差异

macOS 使用 `continuous_stream` 模式（`streamingController`），无 VAD、无 buffer、无 commit 流程。UI 上 **不显示** `[data-testid="pending-stt-capture-panel"]`。文本通过 `setPartialText` / `setFinalText` 增量追加，与 tencent-asr 的 `sentence_window_commit` 路径不同。

### commit 按钮不存在于 UI 中

`[data-testid="pending-stt-action-group"]` 内只包含 auto-commit toggle 和 Clear 按钮，没有可见的 commit 按钮。commit 操作通过其他 UI 交互触发（如 "Commit and send" 按钮）或直接调用 API。`commitInFlight` 防护在状态机层面实现，不可通过 UI 按钮 disabled 属性观测。

### Clear 按钮行为

Capture panel 的 Clear 按钮仅清空 transcript UI 和 preview 状态，**不清音频 buffer**，不停止录音。与 `clearWindowNow()`（清空 buffer）是不同的操作。

### 计费 unit

默认 `onesentence` 模式下，reserve/settle 的 usage unit 为 `call`，quantity 为 `1`。`long_session` 模式下 unit 为 `second`，quantity 为音频时长秒数。billing 验证需根据 operation 模式区分断言。

### 可观测状态汇总

| 状态 | 观测方式 |
|------|----------|
| listening / idle | `pending-stt-stop-glyph` 存在性 |
| finalText | `[data-testid="pending-question-textarea"]` 的 value |
| commitInFlight | 通过连续操作验证（第二次操作不产生额外 commit 记录） |
| commitFailed | commit 按钮的错误状态样式 |
| refineState | `[data-testid="pending-stt-refine-indicator"]` 的 `data-refine-state` 属性 |
| windowBufferedSec | `[data-testid="pending-stt-status-window"]` 的文本内容 |
| 当前 preset | `button[data-preset-id][data-selected="true"]` |
| 当前 provider | `[data-stt-provider-id]` 卡片内 `button[aria-pressed="true"]` 的父级 |

---

## 场景矩阵

### 基础场景

#### S1: 正常录音→手动提交→停止

**前置**：设备已选择，STT provider 为 tencent-asr（mock 模式，server 模式非 BYOK）

**流程**：开始录音 → 等待音频进入 buffer → 手动 commit（仍在录音中）→ 验证 finalText → 停止录音

**断言**：
- commit 后 finalText 精确等于 `MOCK_RESULT_TEXTS[0]`
- STT 状态从 listening 回到 idle（stop-glyph 消失）
- capture panel 在停止后消失
- **计费**：reserve API 被调用，生成 `usageIntentId`；settle API 被调用，usage unit 为 `call`（`onesentence` 默认模式），quantity 为 `1`，`finishReason: 'success'`

#### S2: 连续 3 次录音提交

**前置**：同 S1

**流程**：开始录音 → 等待 audio buffer 积累 → commit → 等待新 buffer 积累 → commit → 等待新 buffer 积累 → commit → 停止录音

**断言**：
- 每次 commit 后，commit 返回的文本依次为 `MOCK_RESULT_TEXTS[0]`、`MOCK_RESULT_TEXTS[1]`、`MOCK_RESULT_TEXTS[2]`（每次 commit 返回独立文本，非 textarea 累积值）
- 每次 commit 后 capture panel buffer 重置（windowBufferedSec 归零）但录音不停止（stop-glyph 仍可见）
- 最终停止录音后状态干净
- **计费**：3 次 commit 各触发一次 reserve→settle 循环，共 3 对 reserve/settle 调用，每次 `usageIntentId` 不同

#### S3: macOS 本地 provider 文本追加

**前置**：STT provider 切换为 `macos`，macOS 环境或 mock 可用

**流程**：开始录音 → 等待 native speech 产生 partial → 等待 partial 转为 final → 停止录音

**断言**：
- capture panel **不显示**（macOS 为 transcript-only 模式）
- partialText 非空，通过 `setPartialText` 增量更新
- finalText 非空，通过 `setFinalText` 增量追加
- 权限检查使用 `microphone` 而非 `screen`

#### S4: Clear 按钮重置 transcript UI

**前置**：同 S1

**流程**：开始录音 → 等待 buffer → 点击 Clear 按钮 → 停止录音

**断言**：
- Clear 后 transcript overlay 文本被清空
- 录音状态仍在（stop-glyph 仍可见，Clear 不停止录音）
- 音频 buffer 未被清空（`windowBufferedSec` 不归零，Clear 不清 buffer）

#### S5: 快速连续 commit 防重入

**前置**：同 S1

**流程**：开始录音 → 等待 buffer → 快速连续触发两次 commit

**断言**：
- 第一次 commit 成功触发
- 第二次 commit 被状态机 guard 拦截（`commitInFlight` 为 true 时 `canCommitWindow` 返回 false）
- 最终只有一条 commit 记录产生
- 验证方式：通过 commit 返回次数或 reserve 调用次数判断，非 UI 按钮状态

---

## 已排除的场景及原因

| 原场景 | 排除原因 |
|--------|----------|
| 静音 auto-commit | 麦克风永远有环境噪音，无法区分"静音"与"有音频" |
| 多次 auto-commit | 需要间歇性音频输入（振荡器 on/off），无法在 mock 音频下可靠触发 |
| Silero Refine Patch | 需要真实语音波形注入，E2E 无法实现 |
| Refine 降级 | 健康环境 Silero 不会失败，需注入故障 |
| Commit 失败/重试 | mock 凭证完全不走网络，Node.js https 无法被 Playwright 拦截 |
| low-latency preset 对比 | 24 vs 60 是 buffer 容量，实际 VAD 差异仅 sub-second 级别，mock 下不可测 |

---

## 文件结构

```
test/e2e/
├── stt/
│   ├── stt-continuous.e2e.spec.ts    # S1-S5 场景
│   └── stt-helpers.ts                # E2E helpers
└── (复用 fixtures.ts、helpers/ 等)
```

## 文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `test/e2e/stt/stt-helpers.ts` | **新增** | 设备选择、Settings 操作、STT 控制、状态等待、状态读取、计费验证等 helper |
| `test/e2e/stt/stt-continuous.e2e.spec.ts` | **新增** | S1-S5 场景实现 |

**不修改任何 production 代码。**

## Helper 需求

### 设备选择
- `selectAudioDevice` — 选择音频设备
- `refreshAudioDevices` — 刷新设备列表

### Settings 操作
- `openSettings` / `closeSettings` — 打开/关闭 Settings 弹窗
- `switchSttProvider` — 切换 STT 提供商
- `setSttTuningPreset` — 切换调优预设
- `setSttAutoCommitSilenceMs` — 设置 auto-commit 静默时间
- `setSttVadEngine` — 切换 VAD 引擎

### STT 控制
- `startSttRecording` / `stopSttRecording` — 开始/停止录音
- `commitSttWindow` — 手动提交窗口（通过 API 调用，无可见 commit 按钮）
- `clearSttTranscript` — 清空 transcript UI

### 等待
- `waitForSttFinalText` — 等待 finalText 出现
- `waitForListeningState` — 等待录音状态切换
- `waitForCommitResult` — 等待 commit 完成并返回文本

### 状态读取
- `getSttFinalText` — 读取 finalText
- `isListening` — 判断是否在录音（通过 stop-glyph 存在性）
- `isCommitFailed` / `isCommitInFlight` — commit 状态
- `getRefineState` — refine 状态
- `getSttWindowBufferedSec` — buffer 时长
- `getCurrentPreset` / `getCurrentProvider` — 当前配置

### 计费验证
- `verifySttBilling` — 验证 reserve→settle 调用链完整，usage unit/quantity/finishReason 正确
  - 与 AI 问答共用同一套 reserve/settle 端点和 idempotency 机制，可共享底层查询 helper
  - 差异仅在于 STT 使用 `providerType: 'STT'`、`providerId: 'real-tencent-asr'`、unit 为 `call`（onesentence 默认）或 `second`（long_session）

### 音频 Mock
- `injectFakeMediaStream` — 通过 page.evaluate 注入振荡器 MediaStream，包含 start/stop 接口
- `toggleAudioStream` — 控制振荡器 on/off，用于模拟静默期（auto-commit 场景需要）

---

## 执行方式

```bash
# 单场景
ONLY_RUN=S1 pnpm test:e2e:run -- --grep '连续化 STT'

# 全量
pnpm test:e2e:run -- --grep '连续化 STT'
```
