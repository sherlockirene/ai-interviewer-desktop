# macOS 长连接 STT Pending 直写与去重设计

## 背景与目标

当用户选择 macOS 语音识别并持续监听远端音频时，当前界面会在 Pending 编辑器上方展示独立的实时转写浮层。用户还要选择「覆盖／合并／忽略／撤销」才能将识别结果写入草稿，垂直占用明显且不符合持续转写的工作方式。

同时，macOS Speech 会不断返回累计且可能改写的识别结果。当前原生 Swift、Renderer 事件归并器、`SttSessionController` 与 Pending 管理器都尝试处理累计文本或重叠文本，边界不统一；在标点改写、回退重识别或重复回调时，可能向 Pending 写入大段重复文字。

本次目标：

- macOS 长连接 STT 直接将确认文本写入 Pending 编辑器，不再展示独立转写浮层。
- 为 macOS STT 建立唯一、可测试的累计文本归并边界，防止重复或遗漏。
- 提供仅开发态、无转写原文的关联诊断，确定重复产生于原生回调还是客户端归并。
- 不修改 OpenAI 与腾讯 ASR 的按次提交音频采集、VAD、试听、计费或采集面板。

## 范围与非目标

### 范围

- `macos` provider 的 `continuous_stream` 路径。
- Pending 编辑器内的临时 partial 显示与 final 落盘。
- macOS 原生回调到 Renderer 的事件语义和开发态诊断。
- 与上述行为直接相关的单元测试、组件测试及 Storybook 状态。

### 非目标

- 不调整 `openai`、`tencent-asr` 的 `sentence_window_commit` 或批次提交语义。
- 不记录音频、完整转写文本、密钥或用户输入内容。
- 不改变 STT 权限、签名、原生构建、设备路由和音频采集实现。
- 不重新设计 Pending 编辑器的其他工具栏功能。

## 已确认的交互

选择 macOS 语音识别后：

1. macOS 路径不再渲染 `PendingQuestionTranscriptOverlay`，也不提供覆盖、合并、忽略、撤销等浮层操作；按次 provider 保留既有浮层与采集面板。
2. 编辑器本体是唯一转写承载区域。轻量「正在聆听」状态可复用既有 STT 启停按钮状态，不新增独立卡片或额外垂直区块。
3. partial 仅用于编辑器末尾的临时组合显示，不更新 Pending 草稿真值。
4. final 经归并后直接追加到 Pending 草稿真值；随后 partial 从显示中移除。
5. 停止、清空、发送均移除尚未确认的 partial，已确认 final 保留。
6. 用户已有手动输入时，final 按既有 Pending 合并规则追加，绝不覆盖手输内容。

## 架构与数据流

```text
macOS Speech 原始累计回调
  → Main / IPC / Preload（保留事件种类与会话顺序）
  → macOS 专用累计归并器（唯一真源）
  → partial：仅编辑器临时显示
  → final 增量：InterviewPendingQuestionManager.appendFromStt
  → Pending 编辑器草稿
```

### 唯一归并边界

macOS Speech 的 `formattedString` 定义为原始累计结果；原生层不再承担业务层的增量拼接决策。macOS 专用归并器维护同一监听会话的已确认 final 基线，并输出：

- partial：最新未确认的临时尾部；允许覆盖和回退，不写 Pending。
- final：相对「已确认 final 基线」的唯一新增文本；空增量不下发 Pending。

final 不以 partial 作为去重基线。这样首次 final 即使与此前 partial 相同，也会被确认写入 Pending；后续 final 才与已确认 final 比较。归并器必须处理：相同回调、前缀扩展、尾首重叠、标点差异、短暂回退和无法安全判断的改写。

对于无法安全判定为新增的改写，优先不写入 Pending，并在开发态输出关系类型；不得猜测性追加导致重复。下一次可判定 final 可继续正常推进。

### 客户端职责收敛

- 原生运行时：采集、调用 Speech、按会话顺序传递原始 partial/final。
- `createMacosSttProviderAdapter`：明确 macOS 文本事件的累计语义。
- macOS 专用归并器：唯一产出可追加的 final 增量与可显示的 partial。
- `SttSessionController`：只保存已归并结果，不再对 macOS 累计文本进行第二次业务归并。
- `InterviewPendingQuestionManager`：保留通用最终合并与用户编辑保护；不得重新解释 macOS 的累计语义。

按次 provider 维持现有适配器、采集面板与调用链，不接入该 macOS 专用归并状态。

## 隐私安全诊断

当前 `pnpm dev:macos-stt` 的应用标准输出和错误输出为：

```bash
tail -F native-build/macos-stt-logs/app.stdout.log \
  native-build/macos-stt-logs/app.stderr.log
```

启用项目 Logger 的开发态文件输出：

```bash
APP_LOG_LEVEL=debug \
AI_DEV_LOG_FILE="$PWD/native-build/macos-stt-logs/stt-diagnostic.ndjson" \
pnpm dev:macos-stt
```

本次新增 `macosSttDiagnostic` 模块，负责生成和写出诊断事件；它不参与归并决策，也不能改变 STT 生命周期。只要注入项目 `Logger` 即建立诊断链，是否实际写入文件由 `APP_LOG_LEVEL=debug` 控制；Renderer 不读取不可靠的 Node 环境变量。日志通过项目 `Logger` 写入 `AI_DEV_LOG_FILE`。每条记录包含：会话序号、事件序号、事件种类、字符数、不可逆短哈希、与前一基线的关系（`same`、`extends`、`overlap`、`rewrite`）、归并结果长度、是否写入 Pending。不得记录任何文本、音频、设备名称、令牌或原始错误上下文。

### 诊断事件契约

所有事件共享 `sessionId`、`eventSeq`、`kind`、`sourceLength`、`sourceHash` 和 `relation` 字段，`sourceHash` 为进程内盐值参与的不可逆短哈希，仅用于同次进程内关联，不能跨进程追踪用户文本。

| 日志消息 | 写入位置 | 额外字段 | 用途 |
|---|---|---|---|
| `[stt:macos:diag] native-received` | 原生回调进入 Main 后 | `nativeSeq`、`generation` | 判断 Speech 是否已重复或改写回调。 |
| `[stt:macos:diag] normalized` | 唯一归并器输出后 | `outputLength`、`outputHash`、`decision` | 判断归并器是否把同一输入重复变成 final 增量。 |
| `[stt:macos:diag] pending-applied` | Pending 写入前后 | `pendingBeforeHash`、`pendingAfterHash`、`applied` | 判断 Pending 合并是否重复追加。 |

`relation` 的定义固定为：`same`（与基线相同）、`extends`（基线前缀扩展）、`overlap`（基线尾部与输入头部重叠）、`rewrite`（无法安全归类的改写）、`initial`（会话首次事件）。`decision` 固定为：`display_partial`、`append_final`、`suppress_duplicate`、`suppress_rewrite`、`reset`。

### 大段重复的定位规程

1. 启动前删除或改名旧诊断文件，避免混入其他会话；以同一命令启动：

   ```bash
   APP_LOG_LEVEL=debug \
   AI_DEV_LOG_FILE="$PWD/native-build/macos-stt-logs/stt-diagnostic.ndjson" \
   pnpm dev:macos-stt
   ```

2. 复现一次重复后，按会话查看三层事件：

   ```bash
   rg 'stt:macos:diag' native-build/macos-stt-logs/stt-diagnostic.ndjson
   ```

3. 用最后一条 `pending-applied` 的 `sessionId` 过滤同会话，并按 `eventSeq` 对齐 `native-received → normalized → pending-applied`。日志不展示原文；相同 `sourceHash` 表示同一进程内的同一文本。

4. 依据矩阵归因：

   | 观察结果 | 归因 | 后续处理 |
   |---|---|---|
   | `native-received` 已连续出现相同 `sourceHash`，`normalized` 为 `suppress_duplicate` | macOS Speech 回调重复，但客户端已保护 | 记录原生行为，不修 Pending。 |
   | `native-received` 只有一次，`normalized` 多次 `append_final` 且 `outputHash` 相同 | 客户端归并缺陷 | 修复归并器并补回归测试。 |
   | `normalized` 仅一次 `append_final`，却有多次 `pending-applied` 且 `pendingAfterHash` 持续变化 | Pending 合并缺陷 | 修复 Pending 写入幂等性并补回归测试。 |
   | `relation=rewrite` 后发生追加 | 不安全改写被错误接纳 | 调整为 `suppress_rewrite`，确认后才推进基线。 |

5. 诊断结束后恢复日志级别并删除本地诊断文件；它只用于开发排障。

## 错误与边界行为

- 原生识别错误、权限错误和会话停止保持既有错误路径；诊断不能影响识别生命周期。
- 停止后到达的旧会话事件由已有 generation 隔离，不能修改 Pending。
- 清空、发送、切换 provider 和新建监听会话必须重置 macOS 临时 partial 与归并基线。
- 用户输入与 STT final 同时发生时，以用户已存在草稿为基底调用既有合并规则；不重放或覆盖用户内容。

## 测试与验收

严格 TDD：先新增失败测试，再实现最小逻辑，最后重构；所有测试串行运行。

1. macOS 归并器单测：首次 final、相同 final、累计扩展、尾首重叠、标点变化、回退、改写、会话重置。
2. `SttSessionController` 与 Coordinator 单测：macOS final 只追加一次，partial 不写 Pending，按次 provider 行为不变。
3. Pending 组件测试：macOS 不渲染浮层；partial 以内联临时尾部显示；final 直接写入编辑器；清空、停止、发送移除临时尾部。
4. Storybook：macOS 空闲、聆听但无文字、带临时 partial、带已确认 final；原按次采集面板故事保持存在。
5. 日志单测：诊断字段不含原始文本、音频或敏感键；禁用开关时没有诊断输出。
6. 验证命令按顺序执行：目标测试、关联测试、`pnpm typecheck`、完整串行测试。不得并行运行测试或启动应用。

## 文件边界

- 保留：`PendingQuestionTranscriptOverlay.tsx` 继续服务按次 provider；macOS 条件分支不得渲染该组件。
- 修改：macOS 适配器、归并器、`SttSessionController`／Coordinator、Pending 草稿 Hook、`PendingQuestionPanel` 与同级测试和 stories。
- 新增：专注于 macOS 增量归并与开发态诊断的小型模块；核心数据结构使用中文注释。

`PendingQuestionPanel.tsx` 已承担较多 UI 协调职责，本次不向其添加归并规则；内联 partial 的展示逻辑应置于现有草稿 Hook 或专用纯函数，组件只传递 View State 与回调。

## 成功标准

- macOS 监听时不再出现独立转写浮层或额外的大块 UI。
- 已确认的文本无需额外操作即直接出现在 Pending 编辑器中。
- 同一 macOS Speech 累计片段无论重复回调多少次，Pending 只保留一份。
- 原生改写无法安全归并时不重复写入，并可从无文本诊断日志定位层级。
- OpenAI 与腾讯 ASR 的按次采集体验与自动化测试不回归。
