# 安全存储、STT 诊断与整轮复盘进度设计

**日期：** 2026-07-13  
**状态：** 已确认，待编写实现计划  
**范围：** `ai-interviewer` 桌面端

## 背景与根因

### 重复钥匙串提示

Electron `safeStorage` 在 macOS 上通过钥匙串访问名为“面试舱SafeStorage”的加密密钥。
现有启动流程存在两条独立读取路径：认证运行时自动恢复会话调用
`secureStore.get()`，认证设置区读取最近账号调用
`secureStore.getRecentCredentials()`。两者都会解密同一个
`auth-session.secure` 文件，因此可能连续触发两次钥匙串授权提示。

这不是 macOS Speech STT 或其签名路径造成的。

### STT 诊断刷屏

开发环境 Logger 默认级别为 `debug`。五层 macOS STT 诊断直接调用
`logger.debug()`，未要求 `MACOS_STT_DIAGNOSTIC=1`，所以普通
`pnpm dev:macos-stt` 会输出高频 `[stt:macos:diag]` 日志。

### 整轮复盘/评分缺少过程反馈

既有批处理会依次补齐缺失卡片并生成整轮结果，且已经维护
`reviewStatus` 和 `{ completed, total }`。UI 仅在按钮中显示数字，未公开当前阶段，
也没有阻断处理期间的详情区操作，用户无法知道当前处理内容或安全取消。

## 目标

1. 一个启动周期内，会话恢复与最近账号读取共用一次安全解密结果。
2. 只有显式开启 `MACOS_STT_DIAGNOSTIC=1` 时，输出五层高频 STT 诊断。
3. 整轮复盘与面试官整轮评分均显示全局进度遮罩：补齐卡片阶段、汇总阶段、取消与失败。
4. 取消后停止未开始的工作，保留已完成卡片结果。

## 非目标

- 不更换 Electron `safeStorage`，不修改钥匙串项名称、签名、权限或加密文件格式。
- 不延迟或移除启动时会话恢复。
- 不修改单卡复盘/单卡评分的现有交互。
- 不记录转写文本、音频或凭据到诊断日志。

## 设计

### 1. 启动安全快照

在主进程认证安全存储 IPC 中增加一个读取完整安全快照的操作。它只读取并解密一次
`auth-session.secure`，返回：

- 可用于恢复的持久会话；
- 最近账号列表。

Preload 创建共享的启动快照 Promise：认证自动恢复和认证设置区均从该 Promise 取得数据。
写入、清除、删除最近账号等改变持久文件的成功操作必须使该 Promise 失效；下一次读取重新
建立快照。读取失败保持现有降级：匿名会话与空最近账号，且不得阻塞主窗口。

关键结构必须以中文注释说明“启动周期共享、写后失效”的语义。

### 2. STT 诊断开关

增加集中函数，例如 `isMacosSttDiagnosticEnabled()`，只在环境变量精确等于 `'1'` 时为真。
五层诊断在调用 Logger 前统一经过该函数：

`native-emitted → ipc-forwarded → renderer-received → projection-applied → pending-applied`

普通 `APP_LOG_LEVEL=debug` 仍保留非高频 debug 日志；它本身不再开启 STT 逐事件诊断。
`AI_DEV_LOG_FILE` 继续仅负责开发日志落盘，不隐式开启诊断。

完整诊断命令：

```bash
APP_LOG_LEVEL=debug \
MACOS_STT_DIAGNOSTIC=1 \
AI_DEV_LOG_FILE="$PWD/native-build/macos-stt-logs/stt-diagnostic.ndjson" \
pnpm dev:macos-stt
```

诊断字段只保留既有脱敏关联元数据：会话 ID、分段 ID、revision、事件类型、文本长度与处理决定。

### 3. 整轮复盘/评分进度模型

扩展现有整轮批处理状态，提供 UI 所需的显示模型，而不让 UI 推断业务进度。

```ts
/** 中文注释：整轮批处理的可见阶段，供遮罩展示且不携带业务原文。 */
type SessionReviewProgressPhase = 'reviewing_cards' | 'generating_session';

/** 中文注释：整轮复盘或评分的可见进度；completed 仅统计已成功完成的卡片。 */
type SessionReviewProgressState = {
  phase: SessionReviewProgressPhase;
  completed: number;
  total: number;
  currentCardIndex?: number;
};
```

- **补齐卡片：** 显示“正在补齐本轮复盘”或“正在补齐本轮评分”、`completed / total`，以及正在处理的卡片序号。
- **汇总整轮：** 显示“正在汇总本轮复盘”或“正在汇总本轮评分”，进度为 `total / total`。
- **取消：** 调用既有批处理取消机制；未开始的卡片不再执行；已经成功写入的卡片保留；遮罩关闭。
- **失败：** 遮罩关闭，保留已完成结果，沿用既有错误态和重试入口。
- **完成：** 遮罩关闭并展示整轮结果。

`ReviewBatchRunner` 仍严格串行。每完成一个卡片，应用层更新可见进度；开始整轮汇总前切换到
`generating_session`。面试者复盘与面试官评分复用同一显示模型，仅由模式决定文案与实际生成器。

### 4. UI 与可访问性

在整轮复盘详情区域渲染 B 方案的全局遮罩：半透明背景、居中紧凑面板、阶段标题、进度条、
进度说明与取消按钮。遮罩存在期间拦截详情区指针操作并禁用相关动作，避免用户在卡片正在
更新时修改、删除或重复发起复盘。

遮罩须含 `role="status"`、`aria-live="polite"`，取消按钮保留可访问名称。UI 文案放入既有 i18n
文本映射，禁止在 JSX 条件中拼接字符串。

## 错误处理

- 安全快照读取异常：返回空快照，保持匿名态；不重试循环、不额外调用钥匙串。
- 安全快照写操作失败：保持原有结构化错误；仅成功写入后失效缓存。
- 卡片生成失败：终止当前批次，保留先前成功卡片，进入已有错误态。
- 取消发生在当前卡处理中：runner 不启动后续卡片；当前调用依赖既有取消边界，不回滚已持久化结果。

## 测试与验收

所有测试必须串行运行，禁止并行启动测试。

1. 主进程与 Preload：并发或连续消费启动快照时仅发生一次解密；写后缓存失效；读取失败返回空快照。
2. 诊断：环境变量关闭时五层诊断均不调用 Logger；精确设为 `'1'` 时分别记录五层事件；不记录原文。
3. 批处理：逐卡更新进度，汇总前切换阶段，取消后不启动未开始卡片并保留已完成结果。
4. UI：遮罩的 idle/补齐/汇总/失败状态、交互阻断、取消动作和中英文文案。
5. Storybook：补齐卡片、汇总整轮、失败三个状态（正常 idle 已由既有详情故事覆盖）。
6. 验证命令：受影响测试、`pnpm typecheck`、`pnpm compile:app`；最终 `pnpm test` 使用
   `--maxWorkers=1 --no-file-parallelism`。

## 验收标准

- 正常启动只对安全会话文件执行一次解密读取；用户不再因自动恢复与最近账号预取看到两次钥匙串提示。
- 普通 `pnpm dev:macos-stt` 无 `[stt:macos:diag]` 高频日志。
- 只有显式三变量命令才在终端和 ndjson 文件得到详细 STT 诊断。
- 整轮复盘与整轮评分过程始终可见当前阶段和卡片进度，且遮罩期间不能误操作。
- 取消后已完成卡片仍可见，未开始卡片不执行。
