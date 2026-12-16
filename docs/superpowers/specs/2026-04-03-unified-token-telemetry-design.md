# 统一Token Telemetry架构设计

## 目标

实现AI请求Token使用的**单一真相源**架构：
1. **实时Token预估累加**：统一通过 `createStreamTelemetryProcessor`，所有AI请求自动获得
2. **Final Token落卡**：通过 `normalizeFinalUsage` 统一接口，保证金融级精度

## 背景

当前系统存在Token Telemetry显示不一致问题：
- AI问答链：实时显示正常，Final Token显示正常
- 简历/岗位提取链：实时显示异常，Final Token未显示

根本原因是提取链没有复用问答链的telemetry基础设施。

## 现有架构分析

### 已有的统一基础设施（无需新建）

| 文件 | 功能 |
|------|------|
| `src/preload/ai/request/aiStreamTelemetryProcessor.ts` | `createStreamTelemetryProcessor` - 流式telemetry处理器 |
| `src/preload/ai/request/aiTokenTelemetryStore.ts` | `createAiTokenTelemetryStore` - 全局store，支持groupId分组 |
| `src/preload/ai/request/aiGenerateAnswerExecutionTelemetry.ts` | 问答链的telemetry集成 |
| `src/renderer/features/interview/hooks/useAiTokenTelemetryState.ts` | React hook订阅telemetry |

### 问答链数据流（已正常工作）

```
aiGenerateAnswerExecution
  └── createGenerateAnswerExecutionTelemetry
        └── createStreamTelemetryProcessor  ← 统一累加实现
              └── publish to aiTokenTelemetryStore
                        └── useAiTokenTelemetryState
                                  └── ThinkingHeader (实时显示)
  └── normalizeFinalUsage  ← 统一落卡接口
        └── usage in AiAnswer
                  └── InterviewViewModelAssembler.toAnswerPayload
                            └── AnswerAreaResult底部 (Final显示)
```

### 提取链现状（需要修复）

```
InterviewContextExtractionService
  └── createBatchedPartialHandler  ← ❌ 没有集成telemetry处理器
        └── onPartial回调只更新rawText
              └── ❌ 没有telemetry state更新
                    └── ❌ ResumeContextCard没有Final Token显示
```

## 修复方案

### 核心原则：复用现有基础设施，删除冗余实现

**原则1**：所有流式AI请求必须使用 `createStreamTelemetryProcessor` 进行telemetry处理
**原则2**：所有AI请求完成时必须使用 `normalizeFinalUsage` 处理final token
**原则3**：提取链修复后，UI自动通过现有hook获得实时telemetry
**原则4**：修复完成后删除提取链中任何冗余的自定义telemetry代码（如果有）

### 关键问题：提取链的实时Token显示为何缺失

**根本原因**：`InterviewContextExtractionService.streamExtractContext` 方法没有集成 `createStreamTelemetryProcessor`。

当前流程：
1. 提取请求开始 → Service直接调用provider → 没有创建telemetry processor
2. Provider返回delta → Service通过 `onDelta` 回调通知 `createBatchedPartialHandler`
3. Handler只更新 `rawText`，不处理telemetry → UI没有实时token数据

**修复后流程**：
1. 提取请求开始 → Service创建 `createStreamTelemetryProcessor` 实例
2. Provider返回delta → Service调用 `telemetryProcessor.onDelta(delta)` → 自动publish到store
3. `useAiTokenTelemetryState` 收到更新 → `ThinkingHeader` 实时显示累加token

### 需要删除的冗余代码（清理清单）

修复后检查并删除以下冗余实现（如果有）：

| 位置 | 冗余代码类型 | 说明 |
|------|-------------|------|
| `interviewContextExtractionGroupController.ts` | 自定义的token估算逻辑 | 任何自己计算token的代码 |
| `InterviewContextExtractionService.ts` | 手动telemetry publish | 任何直接调用store.publish的代码 |
| 其他文件 | 重复的DisplayUsage转换 | 任何自己转换usage格式的代码 |

### 关键类型定义（修正版）

#### AiTokenTelemetry

```typescript
// src/lib/ai/types.ts
export type AiTokenTelemetry = {
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  actualInputTokens?: number;
  actualOutputTokens?: number;
  actualTotalTokens?: number;
  // 多模态细分
  actualTextInputTokens?: number;
  actualImageInputTokens?: number;
  actualAudioInputTokens?: number;
  actualVideoInputTokens?: number;
  actualCachedInputTokens?: number;
  rawUsagePayload?: unknown;
  source: AiTokenTelemetrySource;
};

export type AiTokenTelemetrySource =
  | 'estimated'
  | 'provider_usage'
  | 'fallback_total_only';
```

#### AiUsage

```typescript
// src/lib/ai/types.ts
export type AiUsage = {
  unit: 'token';
  quantity: number;
  inputQuantity?: number;      // Optional！
  outputQuantity?: number;     // Optional！
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
};
```

#### DisplayUsage

```typescript
// src/renderer/features/interview/ui/answerArea/tokenUsageDisplay.ts
export type DisplayUsage = {
  input: number;
  output: number;
  total: number;
} & Partial<Pick<AiUsage, 'textInputTokens' | 'imageInputTokens' | 'audioInputTokens' | 'videoInputTokens' | 'cachedInputTokens'>>;
```

### 修复步骤

#### Step 1: 提取链集成Telemetry处理器

**文件**: `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`

**集成点说明**：在Service层集成，而非Provider层。原因：
- Service层统一处理所有提取类型（简历、岗位）
- Provider层可能有多个实现（不同AI provider）
- Service层已经知道何时开始/结束，便于管理telemetry生命周期

修改 `streamExtractContext` 方法：
1. 创建 `createStreamTelemetryProcessor` 实例
2. 在onDelta回调中调用 `processor.onDelta()`
3. 通过 `onTokenTelemetryChange` 回调通知外部

```typescript
const telemetryProcessor = createStreamTelemetryProcessor({
  onUpdate: (update) => {
    onTokenTelemetryChange?.(update);
  },
  groupId: options.telemetryGroupId,
});

// 在流式回调中
onDelta: (delta) => {
  telemetryProcessor.onDelta(delta);
  // ... 现有逻辑
}
```

#### Step 2: 修复Controller层的状态保存

**文件**: `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts`

1. 在 `PartialExtractionState` 中增加 `tokenTelemetry` 字段
2. 在 `createBatchedPartialHandler` 中接收telemetry并更新到state
3. 通过 `onStateChange` 通知UI更新

```typescript
export type PartialExtractionState = {
  cardId: string;
  rawText: string;
  // ... 其他字段
  tokenTelemetry?: AiTokenTelemetryUpdate;  // 新增
};
```

#### Step 3: Final Token落卡

**文件**: `src/renderer/application/domain/interview/InterviewContextExtractionService.ts`

1. 提取完成后调用 `normalizeFinalUsage`
2. 将usage保存到返回结果中
3. Controller层将usage保存到CardSource

```typescript
const finalUsage = normalizeFinalUsage(
  extractionResult.usage,  // Provider返回的usage
  telemetryProcessor.getSnapshot()  // telemetry快照
);

return {
  // ... 其他字段
  usage: finalUsage,
};
```

#### Step 4: UI层显示Final Token

**文件**:
- `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`
- `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`

1. 从ViewModel中获取usage信息
2. 在卡片底部添加 `TokenUsageDisplay` 组件

```tsx
{result.usage && (
  <div className="mt-4 pt-3 border-t">
    <TokenUsageDisplay usage={result.usage} />
  </div>
)}
```

### 边界转换规则（基于现有实现）

#### normalizeFinalUsage 逻辑

```typescript
// 来自 aiGenerateAnswerExecution.ts
function normalizeFinalUsage(
  providerUsage: AiUsage | undefined,
  telemetrySnapshot: AiTokenTelemetrySnapshot | null
): AiUsage {
  if (providerUsage) {
    // 优先使用Provider返回的真实数据
    return providerUsage;
  }

  // Fallback到telemetry估算
  if (telemetrySnapshot) {
    const inputQuantity = telemetrySnapshot.actualInputTokens ?? telemetrySnapshot.estimatedInputTokens;
    const outputQuantity = telemetrySnapshot.actualOutputTokens ?? telemetrySnapshot.estimatedOutputTokens;
    return {
      unit: 'token',
      quantity: telemetrySnapshot.actualTotalTokens ?? inputQuantity + outputQuantity,
      inputQuantity,
      outputQuantity,
    };
  }

  return { unit: 'token', quantity: 0 };
}
```

#### AiUsage → DisplayUsage 转换

```typescript
function toDisplayUsage(usage: AiUsage): DisplayUsage {
  return {
    input: usage.inputQuantity ?? 0,
    output: usage.outputQuantity ?? 0,
    total: usage.quantity,
    textInputTokens: usage.textInputTokens,
    imageInputTokens: usage.imageInputTokens,
    // ... 其他多模态字段
  };
}
```

## 数据流对比（修复后）

### AI问答链（保持现有行为）

| 阶段 | 组件 | 行为 |
|------|------|------|
| 开始 | `createStreamTelemetryProcessor` | 初始化telemetry，发布estimatedInputTokens |
| 流式中 | `telemetryProcessor.onDelta()` | 累加output tokens，实时publish |
| 实时显示 | `useAiTokenTelemetryState` → `ThinkingHeader` | 显示estimated tokens |
| 完成 | `normalizeFinalUsage` | 优先使用provider usage，否则用telemetry |
| 最终显示 | `TokenUsageDisplay` | 在AnswerAreaResult底部显示 |

### 简历/岗位提取链（修复后）

| 阶段 | 组件 | 行为 |
|------|------|------|
| 开始 | `createStreamTelemetryProcessor` | **新增**：初始化telemetry |
| 流式中 | `telemetryProcessor.onDelta()` | **新增**：累加并publish |
| 实时显示 | `useAiTokenTelemetryState` → `ThinkingHeader` | **新增**：显示estimated tokens |
| 完成 | `normalizeFinalUsage` | **新增**：统一落卡接口 |
| 最终显示 | `TokenUsageDisplay` | **新增**：在卡片底部显示 |

## 文件修改清单

### 必须修改

| 文件 | 修改内容 | 优先级 |
|------|----------|--------|
| `src/renderer/application/domain/interview/InterviewContextExtractionService.ts` | 集成`createStreamTelemetryProcessor`；调用`normalizeFinalUsage` | P0 |
| `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts` | 在state中保存telemetry；修复handler | P0 |
| `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx` | 添加`TokenUsageDisplay`显示final token | P0 |
| `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx` | 添加`TokenUsageDisplay`显示final token | P0 |

### 可能需要修改

| 文件 | 修改内容 | 优先级 |
|------|----------|--------|
| `src/renderer/features/interview/application/cards/InterviewCardSource.ts` | 确保能保存extraction的usage信息 | P1 |
| `src/renderer/features/interview/application/mapping/InterviewViewModelAssembler.ts` | 确保提取卡片的ViewModel包含usage | P1 |

## 测试策略

### 单元测试

1. **InterviewContextExtractionService测试**：
   - 验证telemetry processor被正确创建
   - 验证onDelta回调中调用了processor.onDelta()
   - 验证最终返回包含usage字段

2. **interviewContextExtractionGroupController测试**：
   - 验证state中保存tokenTelemetry
   - 验证onStateChange触发UI更新

### 集成测试

1. **提取链E2E**：
   - 开始提取后，ThinkingHeader显示实时estimated tokens
   - 提取完成后，卡片底部显示final token usage
   - 多模态token正确显示（如果适用）

2. **问答链回归测试**：
   - 确保问答链不受提取链修改影响
   - 实时显示和final显示正常工作

## 成功标准

1. ✅ 任何新的AI请求业务，只需使用 `createStreamTelemetryProcessor` 即自动获得实时telemetry能力
2. ✅ 任何新的AI请求业务，只需调用 `normalizeFinalUsage` 即自动获得final token落卡能力
3. ✅ 简历提取、岗位提取、AI问答三个链的token显示行为完全一致
4. ✅ input + output = total等式在所有场景下成立

## 关键代码引用

### createStreamTelemetryProcessor

**文件**: `src/preload/ai/request/aiStreamTelemetryProcessor.ts`

```typescript
export interface StreamTelemetryProcessor {
  onDelta: (delta: AiResponseDelta) => void;
  getSnapshot: () => AiTokenTelemetrySnapshot;
  onCompleted: () => void;
  onDiscarded: () => void;
}

export function createStreamTelemetryProcessor(options: {
  onUpdate: (update: AiTokenTelemetryUpdate) => void;
  groupId?: string;
  initialInputEstimate?: number;
}): StreamTelemetryProcessor;
```

### normalizeFinalUsage

**文件**: `src/preload/ai/request/aiGenerateAnswerExecution.ts` (lines 179-188)

```typescript
const finalUsage = normalizeFinalUsage(
  coreResult.providerCall.usage,
  executionTelemetry?.snapshot() ?? null
);
```

### useAiTokenTelemetryState

**文件**: `src/renderer/features/interview/hooks/useAiTokenTelemetryState.ts`

```typescript
export function useAiTokenTelemetryState(options?: {
  groupId?: string;
}): AiTokenTelemetryUpdate | undefined;
```

## 风险与缓解

### 风险1: 提取链和问答链的流式格式不同

**缓解**: 检查提取链的delta格式，确保 `telemetryProcessor.onDelta()` 能正确解析。

### 风险2: GroupId冲突

**缓解**: 确保简历和岗位提取使用相同的 `telemetryGroupId`，这样UI能显示合并后的token统计。

### 风险3: 向后兼容性

**缓解**: 修改是增量式的，添加可选字段和回调，不影响现有调用方。

## 质量门禁（必须全部通过）

实施完成后，必须通过以下检查才能提交：

```bash
# 1. TypeScript类型检查
npm run typecheck

# 2. ESLint代码规范检查
npm run lint

# 3. 单元测试
npm run test -- --run src/preload/ai/request/__test__/aiStreamTelemetryProcessor.test.ts
npm run test -- --run src/renderer/features/interview/hooks/__test__/interviewContextExtractionGroupController.test.ts

# 4. 集成测试
npm run test -- --run src/renderer/features/interview/ui/interviewContext/__test__
```

**门禁失败处理**：
- Type/Lint失败：立即修复，不允许合并
- 测试失败：分析是功能问题还是测试需要更新
- 任何失败都必须解决后才能进入下一阶段

