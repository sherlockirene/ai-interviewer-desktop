# STT 服务商接入方案（JS 端通用化）

## 目标
- 让不同 STT 服务商只影响适配层，不影响业务/UI。
- 保证 partial/final 语义一致，避免累计文本带来的显示异常。
- 便于扩展配置（语言、音频格式、silenceMs 等）。

## 核心思路
分层：Provider Adapter -> Normalizer -> Controller/Flow -> UI。

### 1) 统一事件协议
所有服务商事件先转成统一格式：

```
{
  kind: 'partial' | 'final' | 'error' | 'status',
  text?: string,
  isCumulative?: boolean,
  providerMeta?: { providerId: string; raw?: unknown }
}
```

约定：
- `partial`/`final` 的 `text` 代表“新增片段”，而不是累计全文。
- 如果服务商只提供累计文本，设置 `isCumulative = true`，由 Normalizer 处理差量。

### 2) Provider Adapter 层
每个服务商实现同一接口：

- `start(config)`
- `stop()`
- `updateConfig(config)`
- `onEvent(cb)`

Adapter 的职责：
- 将各家 SDK/IPC 的回调转换为统一事件协议。
- 填写 `providerMeta`，不直接改业务状态。

### 3) Normalizer（归一化层）
职责：
- 对 `isCumulative` 的文本做差量截取。
- 处理重复前缀/空白归一化，确保 UI 看到的都是“新片段”。
- 统一错误语义（例如权限、可重试错误）。

建议逻辑：
- 维护 `lastProviderFinalText` 与 `lastProviderPartialText`。
- 当 `isCumulative = true` 时，输出 `current - lastFinalPrefix` 作为增量。

### 4) Controller/Flow
Controller 只接收归一化后的事件：
- `setPartialText` 与 `setFinalText` 始终表示“新增片段”。
- Flow 负责启动/停止/重试与状态同步。

### 5) 统一配置
统一配置结构，在 Adapter 内部做映射：

```
{
  language?: string,
  silenceMs?: number,
  audio: { sampleRate: number; channels: number; bitDepth: number },
  providerSpecific?: Record<string, unknown>
}
```

## 模块边界建议
- `renderer/application/services/stt/adapter/*`：各服务商适配器。
- `renderer/application/services/stt/normalizer/*`：差量与文本归一化。
- `renderer/application/controllers/SttSessionController.ts`：状态控制（不知晓 provider）。
- `renderer/application/flows/sttFlow.ts`：流程与状态边界。

## 当前落地位置
- 统一事件/配置类型：`src/renderer/facade/sttProviderTypes.ts`
- Provider Adapter：`src/renderer/facade/sttProviderAdapter.ts`
- Normalizer：`src/renderer/facade/sttProviderEventNormalizer.ts`
- 预加载桥接入口：`src/renderer/facade/PreloadInterviewFacade.ts`

## Auto-commit Silence 设置影响路径
- 设置存储：`src/renderer/store/useSettingsStore.ts`（`sttAutoCommitSilenceMs`）
- 运行时同步：`src/renderer/application/runtime/interviewRuntime.ts`
  - `applySettingsToRuntime` -> `service.setSttAutoCommitConfig`
- STT 启动使用：`src/renderer/application/flows/sttFlow.ts`
  - `handleSttStart` -> `sttFacade.startListening({ autoCommitSilenceMs })`
- 运行中更新：`src/renderer/application/services/coordinator/interviewSttCoordinator.ts`
  - `updateSttConfig` -> `sttFacade.updateConfig`

## 迁移建议（高层步骤）
1. 抽出统一事件协议与配置结构。
2. 为现有 macOS STT 实现 adapter，输出统一事件格式。
3. 新增 normalizer，对累计文本做差量处理。
4. Controller/Flow 接入 normalizer 输出，保持 UI 不变。
5. 添加 adapter 单元测试与 normalizer 行为测试（partial/final/重复前缀）。

## 测试要点
- 累计文本 -> 差量输出。
- partial/final 交替更新时的稳定性。
- stop/reset 后的状态清理。
- 多 provider 事件不会影响 ViewState 结构。
