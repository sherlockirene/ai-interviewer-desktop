# Token Usage 架构统一设计文档

**日期**: 2026-04-02
**主题**: 统一 Token Usage 数据结构，支持多模态差异化展示
**作者**: Claude Code

---

## 背景与问题

当前架构中，同一概念（token 使用量）在多层用多种不同结构表示，导致数据漂移和转换遗漏：

| 层级 | 类型 | 字段名 | 问题 |
|------|------|--------|------|
| 核心层 | `AiUsage` | `inputQuantity/outputQuantity/quantity` | 标准结构 |
| 应用层 | `AnswerViewModel.usage` | `input/output/total` | 字段名不一致 |
| 存储层 | `InterviewCard.finalTokenUsage` | `input/output/total` | 字段名不一致 |
| UI层 | `AnswerPayload.finalTokenUsage` | `input/output/total` | 字段名不一致 |

**具体问题**：
- `InterviewViewModelAssembler.toAnswerViewModel()` 遗漏了 `usage` 字段
- 多模态 provider（阿里云）有 `textInputTokens/imageInputTokens` 等细分字段，但 UI 未展示
- Provider 标识未传递到 UI，无法差异化展示

---

## 设计目标

1. **单一真相来源**：所有内部层使用统一的 `AiUsage` 结构
2. **自动适配 UI**：根据数据结构自动选择展示方式（简单/多模态）
3. **可扩展**：新增 provider 支持多模态时，UI 自动适配
4. **向后兼容**：旧数据自动回退到简单展示

---

## 核心设计

### 设计原则

1. **核心层统一**：`lib/ai` 和 `preload` 层统一使用 `AiUsage`
2. **View/UI 层简化**：保持 `{input, output, total}` 结构，便于展示
3. **边界显式转换**：每个层级边界都有明确的转换函数
4. **向后兼容**：IPC 和存储层保持现有结构，避免破坏性改动

---

### 1. 数据结构分层

**核心层（AiUsage）** - `lib/ai/types.ts`：
```typescript
export type AiUsage = {
  unit: 'token';
  quantity: number;
  inputQuantity?: number;
  outputQuantity?: number;
  // 多模态细分（可选）
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
  rawUsagePayload?: unknown;
};
```

**View 层（简化结构）** - `InterviewApplicationTypes.ts`：
```typescript
export type AnswerViewModel = {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  // 简化结构，便于 UI 展示
  usage?: { input: number; output: number; total: number };
  provider?: { id: string; displayName: string };
};
```

**Shared/IPC 层（保持不变）** - `shared/interview-replay/types.ts`：
```typescript
// 保持不变，避免 IPC 破坏性改动
export type InterviewCard = {
  // ...
  finalTokenUsage?: { input: number; output: number; total: number };
};
```

---

### 2. 展示模式自动检测

```typescript
const detectUsageDisplayMode = (usage: {
  input: number;
  output: number;
  total: number;
} & Partial<AiUsage>): 'simple' | 'multimodal' => {
  if (usage.textInputTokens || usage.imageInputTokens ||
      usage.audioInputTokens || usage.videoInputTokens ||
      usage.cachedInputTokens) {
    return 'multimodal';
  }
  return 'simple';
};
```

---

### 3. 可选 Provider 标识

在 `AiAnswer` 和 `AnswerViewModel` 中增加可选的 provider 标识：

```typescript
export type AiAnswer = {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  usage?: AiUsage;
  // 新增：可选的 provider 标识
  provider?: {
    id: string;
    displayName: string;
  };
};
```

### 4. UI 展示策略

**Simple 模式**（OpenAI、Claude 等）：
```
Input:  1,234 tokens
Output:   567 tokens
Total:  1,801 tokens
```

**Multimodal 模式**（阿里云等）：
```
Provider: 阿里云
文本输入:    234 tokens
图片输入:  1,000 tokens
其他输入:      0 tokens
输出:         567 tokens
------------------------
Total:     1,801 tokens
```

---

## 边界转换点

### Preload → Application（AiUsage → 简化结构）

```typescript
// InterviewViewModelAssembler.toAnswerViewModel()
public toAnswerViewModel(answer: AiAnswer): AnswerViewModel {
  return {
    summary: answer.summary,
    keyPoints: [...answer.keyPoints],
    explanation: answer.explanation,
    reasoning: answer.reasoning,
    // 核心层 AiUsage → View 层简化结构
    usage: answer.usage ? {
      input: answer.usage.inputQuantity ?? 0,
      output: answer.usage.outputQuantity ?? 0,
      total: answer.usage.quantity ?? 0,
    } : undefined,
    provider: answer.provider,
  };
}
```

### Application → Shared（简化结构 → IPC 结构）

```typescript
// 映射到 InterviewCard（保持 IPC 兼容性）
const mapToInterviewCard = (viewModel: AnswerViewModel): InterviewCard => {
  return {
    // ...
    finalTokenUsage: viewModel.usage, // 结构相同，直接传递
  };
};
```

### Application → UI（toAnswerPayload）

```typescript
export const toAnswerPayload = (
  answer?: AnswerViewModel
): AnswerPayload | undefined => {
  if (!answer) return undefined;
  return {
    ...answer,
    finalTokenUsage: answer.usage, // 结构相同
  };
};
```

### UI 渲染（TokenUsageDisplay）

```typescript
const TokenUsageDisplay = ({
  usage,
  provider
}: {
  usage?: { input: number; output: number; total: number } & Partial<AiUsage>;
  provider?: { id: string; displayName: string };
}) => {
  if (!usage) return null;

  const mode = detectUsageDisplayMode(usage);

  return (
    <div className="token-usage-display">
      {provider && (
        <span className="provider-name">{provider.displayName}</span>
      )}
      {mode === 'multimodal' ? (
        <MultimodalUsageDisplay usage={usage} />
      ) : (
        <SimpleUsageDisplay usage={usage} />
      )}
    </div>
  );
};
```

---

## 需要改动的文件

| 文件 | 改动内容 |
|------|----------|
| `lib/ai/types.ts` | 在 `AiAnswer` 中增加可选的 `provider` 字段 |
| `AiProviderResult`（lib/ai） | 确保 provider 信息传递到 `AiAnswer` |
| `InterviewViewModelAssembler.ts` | 补全 `toAnswerViewModel` 中的 usage 转换和 provider 字段 |
| `InterviewApplicationTypes.ts` | `AnswerViewModel` 中增加 `provider` 字段，保持 usage 为简化结构 |
| `InterviewCardSnapshot.ts` | 可选：改为 `usage` 字段（或保持 `finalTokenUsage`） |
| `InterviewCard`（shared） | 保持不变（避免 IPC 破坏性改动） |
| `AnswerArea.types.ts` | `AnswerPayload.usage` 改为简化结构 |
| `AnswerAreaResult.tsx` | 更新 `TokenUsageDisplay` 组件，支持自适应展示和多模态细分 |
| `InterviewOverlayStates.ts` | 更新 `toAnswerPayload` 转换函数 |
| `useInterviewOverlayCards.ts` | 更新 `mapUsageToFinalTokenUsage`，保留 provider 传递 |

---

## 兼容性考虑

1. **IPC Contract（向后兼容）**：`InterviewCard` 保持不变，使用 `finalTokenUsage`，避免主进程 ↔ 渲染进程通信破坏
2. **Shared Types**：`shared/interview-replay/types.ts` 保持不变
3. **存储层**：`InterviewCardSnapshot` 可选择改为 `usage` 或保持现状
4. **Provider 可选**：旧数据无 `provider` 字段时，UI 不显示 Provider 名称

---

## UI 展示示例

**Simple 模式**（OpenAI、Claude 等）：
```
Input:  1,234 tokens
Output:   567 tokens
Total:  1,801 tokens
```

**Multimodal 模式**（阿里云等）：
```
Provider: 阿里云
文本输入:    234 tokens
图片输入:  1,000 tokens
缓存输入:      0 tokens
输出:         567 tokens
------------------------
Total:     1,801 tokens
```
---

## 测试策略

1. **单元测试**: 验证 `detectUsageDisplayMode` 函数正确识别多模态数据
2. **集成测试**: 验证完整数据流（AI 响应 → UI 展示）
3. **Provider 测试**: 验证阿里云等多模态 provider 正确展示细分数据

---

## 成功标准

- [ ] 所有内部层使用 `AiUsage` 结构
- [ ] `InterviewViewModelAssembler` 不再遗漏 `usage` 字段
- [ ] 阿里云等多模态 provider 展示细分 token 数据
- [ ] OpenAI/Claude 等 provider 保持简洁展示
- [ ] 所有测试通过

---

## 后续优化（可选）

1. Provider 图标展示
2. Token 使用量历史趋势图表
3. 多模态成本估算（基于各模态单价）
