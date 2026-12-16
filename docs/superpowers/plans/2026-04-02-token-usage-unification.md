# Token Usage 架构统一实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 统一 Token Usage 数据结构，支持多模态差异化展示

**Architecture:** 核心层使用 `AiUsage`，View/UI 层保持简化结构 `{input, output, total}`，边界处显式转换

**Tech Stack:** TypeScript, React, Vitest

---

## 文件结构

| 文件 | 职责 |
|------|------|
| `lib/ai/types.ts` | 核心类型定义，在 `AiAnswer` 中增加 `provider` 字段 |
| `lib/ai/AiService.ts` | 确保 provider 信息传递到 `AiAnswer` |
| `renderer/application/types/InterviewApplicationTypes.ts` | View 层类型，`AnswerViewModel` 增加 `provider` 字段 |
| `renderer/application/mapping/InterviewViewModelAssembler.ts` | 边界转换：AiUsage → 简化结构 |
| `renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts` | 边界转换：AnswerViewModel → AnswerPayload |
| `renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts` | 传递 provider 和 usage 到 AnswerPayload |
| `renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` | TokenUsageDisplay 组件，支持多模态展示 |
| `renderer/features/interview/ui/answerArea/__test__/AnswerAreaResult.test.tsx` | 组件测试 |

---

## Task 1: 核心层类型定义

**Files:**
- Modify: `src/lib/ai/types.ts:92-99`
- Test: `src/lib/ai/__test__/types.test.ts`

### Step 1: 在 AiAnswer 中增加 provider 字段

```typescript
// src/lib/ai/types.ts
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

- [ ] **Step 1: 修改 AiAnswer 类型**

```typescript
// 在 AiAnswer 中增加 provider 字段
export type AiAnswer = {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  usage?: AiUsage;
  provider?: {
    id: string;
    displayName: string;
  };
};
```

- [ ] **Step 2: 运行类型测试**

Run: `npm test -- --run src/lib/ai/__test__/types.test.ts`
Expected: PASS (现有测试应继续通过)

- [ ] **Step 3: Commit**

```bash
git add src/lib/ai/types.ts
git commit -m "feat(types): add optional provider field to AiAnswer"
```

---

## Task 2: View 层类型定义

**Files:**
- Modify: `src/renderer/application/types/InterviewApplicationTypes.ts:4-15`

- [ ] **Step 1: 在 AnswerViewModel 中增加 provider 字段**

```typescript
// src/renderer/application/types/InterviewApplicationTypes.ts
export type AnswerViewModel = {
  summary: string;
  keyPoints: string[];
  explanation: string;
  reasoning?: string;
  // 保持简化结构，便于 UI 展示
  usage?: { input: number; output: number; total: number };
  // 新增：可选的 provider 标识
  provider?: { id: string; displayName: string };
};
```

- [ ] **Step 2: 运行应用层类型检查**

Run: `npm test -- --run src/renderer/application`
Expected: PASS (类型兼容)

- [ ] **Step 3: Commit**

```bash
git add src/renderer/application/types/InterviewApplicationTypes.ts
git commit -m "feat(types): add provider field to AnswerViewModel"
```

---

## Task 3: 边界转换 - Preload → Application

**Files:**
- Modify: `src/renderer/application/mapping/InterviewViewModelAssembler.ts:63-70`
- Test: `src/renderer/application/__test__/InterviewViewModelAssembler.test.ts`

- [ ] **Step 1: 编写测试 - 验证 usage 转换**

```typescript
// src/renderer/application/mapping/__test__/InterviewViewModelAssembler.test.ts
import { describe, it, expect } from 'vitest';
import { InterviewViewModelAssembler } from '../InterviewViewModelAssembler';
import type { AiAnswer } from 'lib/ai/types';

describe('InterviewViewModelAssembler', () => {
  describe('toAnswerViewModel', () => {
    it('should convert AiUsage to simplified usage structure', () => {
      const assembler = new InterviewViewModelAssembler();
      const aiAnswer: AiAnswer = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        explanation: 'Test explanation',
        usage: {
          unit: 'token',
          quantity: 100,
          inputQuantity: 30,
          outputQuantity: 70,
        },
      };

      const result = assembler.toAnswerViewModel(aiAnswer);

      expect(result.usage).toEqual({
        input: 30,
        output: 70,
        total: 100,
      });
    });

    it('should pass through provider info', () => {
      const assembler = new InterviewViewModelAssembler();
      const aiAnswer: AiAnswer = {
        summary: 'Test',
        keyPoints: [],
        explanation: '',
        provider: { id: 'aliyun', displayName: '阿里云' },
      };

      const result = assembler.toAnswerViewModel(aiAnswer);

      expect(result.provider).toEqual({ id: 'aliyun', displayName: '阿里云' });
    });

    it('should handle missing usage', () => {
      const assembler = new InterviewViewModelAssembler();
      const aiAnswer: AiAnswer = {
        summary: 'Test',
        keyPoints: [],
        explanation: '',
      };

      const result = assembler.toAnswerViewModel(aiAnswer);

      expect(result.usage).toBeUndefined();
    });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

Run: `npm test -- --run src/renderer/application/mapping/__test__/InterviewViewModelAssembler.test.ts`
Expected: FAIL (测试文件不存在或转换未实现)

- [ ] **Step 3: 实现转换函数**

```typescript
// src/renderer/application/mapping/InterviewViewModelAssembler.ts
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

- [ ] **Step 4: 运行测试验证通过**

Run: `npm test -- --run src/renderer/application/mapping/__test__/InterviewViewModelAssembler.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/application/mapping/
git commit -m "feat(assembler): convert AiUsage to simplified structure in toAnswerViewModel"
```

---

## Task 4: Application → UI 转换

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts:86-93`
- Modify: `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts:67-79`

- [ ] **Step 1: 更新 toAnswerPayload**

```typescript
// src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts
export const toAnswerPayload = (
  answer?: AnswerViewModel & { inputImages?: string[] }
): AnswerPayload | undefined => {
  if (!hasMeaningfulAnswer(answer) && !answer?.inputImages) {
    return undefined;
  }
  return {
    summary: answer.summary,
    keyPoints: answer.keyPoints,
    explanation: answer.explanation,
    reasoning: answer.reasoning,
    inputImages: answer.inputImages,
    finalTokenUsage: answer.usage,
    // 传递 provider 信息
    provider: answer.provider,
  };
};
```

- [ ] **Step 2: 更新 AnswerPayload 类型**

```typescript
// src/renderer/features/interview/ui/answerArea/AnswerArea.types.ts
export interface AnswerPayload {
  summary: string;
  keyPoints: string[];
  explanation?: string;
  reasoning?: string;
  inputImages?: string[];
  finalTokenUsage?: { input: number; output: number; total: number };
  // 新增：传递 provider 信息
  provider?: { id: string; displayName: string };
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates.ts
git add src/renderer/features/interview/ui/answerArea/AnswerArea.types.ts
git commit -m "feat(overlay): pass provider and usage to AnswerPayload"
```

---

## Task 5: UI 展示组件 - detectUsageDisplayMode

**Files:**
- Create: `src/renderer/features/interview/ui/answerArea/tokenUsageDisplay.ts`
- Test: `src/renderer/features/interview/ui/answerArea/__test__/tokenUsageDisplay.test.ts`

- [ ] **Step 1: 编写测试 - detectUsageDisplayMode**

```typescript
// src/renderer/features/interview/ui/answerArea/__test__/tokenUsageDisplay.test.ts
import { describe, it, expect } from 'vitest';
import { detectUsageDisplayMode } from '../tokenUsageDisplay';

describe('detectUsageDisplayMode', () => {
  it('should return simple for basic usage', () => {
    const usage = { input: 100, output: 50, total: 150 };
    expect(detectUsageDisplayMode(usage)).toBe('simple');
  });

  it('should return multimodal for imageInputTokens', () => {
    const usage = { input: 100, output: 50, total: 150, imageInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for audioInputTokens', () => {
    const usage = { input: 100, output: 50, total: 150, audioInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for textInputTokens', () => {
    const usage = { input: 100, output: 50, total: 150, textInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for cachedInputTokens', () => {
    const usage = { input: 100, output: 50, total: 150, cachedInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

Run: `npm test -- --run src/renderer/features/interview/ui/answerArea/__test__/tokenUsageDisplay.test.ts`
Expected: FAIL (文件不存在)

- [ ] **Step 3: 实现 detectUsageDisplayMode**

```typescript
// src/renderer/features/interview/ui/answerArea/tokenUsageDisplay.ts
import type { AiUsage } from 'lib/ai/types';

export type DisplayUsage = {
  input: number;
  output: number;
  total: number;
} & Partial<Pick<AiUsage, 'textInputTokens' | 'imageInputTokens' | 'audioInputTokens' | 'videoInputTokens' | 'cachedInputTokens'>>;

export const detectUsageDisplayMode = (usage: DisplayUsage): 'simple' | 'multimodal' => {
  if (
    usage.textInputTokens !== undefined ||
    usage.imageInputTokens !== undefined ||
    usage.audioInputTokens !== undefined ||
    usage.videoInputTokens !== undefined ||
    usage.cachedInputTokens !== undefined
  ) {
    return 'multimodal';
  }
  return 'simple';
};
```

- [ ] **Step 4: 运行测试验证通过**

Run: `npm test -- --run src/renderer/features/interview/ui/answerArea/__test__/tokenUsageDisplay.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/tokenUsageDisplay.ts
git add src/renderer/features/interview/ui/answerArea/__test__/tokenUsageDisplay.test.ts
git commit -m "feat(ui): add detectUsageDisplayMode for multimodal detection"
```

---

## Task 6: UI 展示组件 - SimpleUsageDisplay

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx:28-50`

- [ ] **Step 1: 更新 TokenUsageDisplay 组件**

```typescript
// src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx
import { detectUsageDisplayMode, type DisplayUsage } from './tokenUsageDisplay';

// Token usage display component
const TokenUsageDisplay = ({
  usage,
  provider,
}: {
  usage?: DisplayUsage;
  provider?: { id: string; displayName: string };
}) => {
  if (!usage) return null;

  const mode = detectUsageDisplayMode(usage);

  return (
    <div className="mt-3 flex flex-col gap-1 text-[10px] text-zinc-500">
      {provider && (
        <span className="text-zinc-400 font-medium">{provider.displayName}</span>
      )}
      {mode === 'multimodal' ? (
        <MultimodalUsageDisplay usage={usage} />
      ) : (
        <SimpleUsageDisplay usage={usage} />
      )}
    </div>
  );
};

const SimpleUsageDisplay = ({ usage }: { usage: DisplayUsage }) => (
  <div className="flex items-center gap-3">
    <span className="flex items-center gap-1">
      <span>Input:</span>
      <span className="font-medium text-zinc-400">{usage.input}</span>
    </span>
    <span className="flex items-center gap-1">
      <span>Output:</span>
      <span className="font-medium text-zinc-400">{usage.output}</span>
    </span>
    <span className="flex items-center gap-1">
      <span>Total:</span>
      <span className="font-medium text-emerald-400">{usage.total}</span>
    </span>
  </div>
);
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx
git commit -m "feat(ui): update TokenUsageDisplay with provider and mode detection"
```

---

## Task 7: UI 展示组件 - MultimodalUsageDisplay

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`

- [ ] **Step 1: 添加 MultimodalUsageDisplay 组件**

```typescript
// 在 AnswerAreaResult.tsx 中添加
const MultimodalUsageDisplay = ({ usage }: { usage: DisplayUsage }) => (
  <div className="flex flex-col gap-0.5">
    {usage.textInputTokens !== undefined && (
      <span className="flex items-center justify-between gap-2">
        <span>文本输入:</span>
        <span className="font-medium text-zinc-400">{usage.textInputTokens}</span>
      </span>
    )}
    {usage.imageInputTokens !== undefined && (
      <span className="flex items-center justify-between gap-2">
        <span>图片输入:</span>
        <span className="font-medium text-zinc-400">{usage.imageInputTokens}</span>
      </span>
    )}
    {usage.audioInputTokens !== undefined && (
      <span className="flex items-center justify-between gap-2">
        <span>音频输入:</span>
        <span className="font-medium text-zinc-400">{usage.audioInputTokens}</span>
      </span>
    )}
    {usage.videoInputTokens !== undefined && (
      <span className="flex items-center justify-between gap-2">
        <span>视频输入:</span>
        <span className="font-medium text-zinc-400">{usage.videoInputTokens}</span>
      </span>
    )}
    {usage.cachedInputTokens !== undefined && (
      <span className="flex items-center justify-between gap-2">
        <span>缓存输入:</span>
        <span className="font-medium text-zinc-400">{usage.cachedInputTokens}</span>
      </span>
    )}
    <span className="border-t border-zinc-700/50 my-1" />
    <span className="flex items-center justify-between gap-2">
      <span>输出:</span>
      <span className="font-medium text-zinc-400">{usage.output}</span>
    </span>
    <span className="flex items-center justify-between gap-2 font-medium">
      <span>Total:</span>
      <span className="text-emerald-400">{usage.total}</span>
    </span>
  </div>
);
```

- [ ] **Step 2: 更新 AnswerAreaResult 使用新的 TokenUsageDisplay**

```typescript
// 确保 AnswerAreaResult 传递 provider 到 TokenUsageDisplay
<TokenUsageDisplay
  usage={answer?.finalTokenUsage}
  provider={answer?.provider}
/>
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx
git commit -m "feat(ui): add MultimodalUsageDisplay component"
```

---

## Task 8: Provider 传递 - useInterviewOverlayCards

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts:55-79`

- [ ] **Step 1: 更新 activeAnswer 构造**

```typescript
// src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts
const activeAnswer = useMemo(() => {
  if (!activeCard?.answer && !activeCard?.inputImages) return undefined;
  return {
    ...(activeCard?.answer ?? {
      summary: '',
      keyPoints: [],
      explanation: '',
    }),
    inputImages: activeCard?.inputImages,
    finalTokenUsage: activeCard?.answer?.usage,
    // 传递 provider 信息
    provider: activeCard?.answer?.provider,
  };
}, [activeCard]);
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts
git commit -m "feat(cards): pass provider info in activeAnswer"
```

---

## Task 9: 集成测试

**Files:**
- Test: `src/renderer/features/interview/ui/answerArea/__test__/AnswerAreaResult.test.tsx`

- [ ] **Step 1: 编写集成测试**

```typescript
// 在现有测试文件中添加
describe('TokenUsageDisplay', () => {
  it('should display simple mode for basic usage', () => {
    // 渲染 AnswerAreaResult 并验证 simple 模式
  });

  it('should display multimodal mode for aliyun-like usage', () => {
    // 渲染并验证多模态展示
  });

  it('should display provider name when available', () => {
    // 渲染并验证 provider 名称显示
  });
});
```

- [ ] **Step 2: 运行所有相关测试**

Run: `npm test -- --run src/renderer/features/interview/ui`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git commit -m "test(ui): add TokenUsageDisplay integration tests"
```

---

## Task 10: 验证 Provider 信息传递

**Files:**
- 检查 Provider 层：确保 provider 信息传递到 AiAnswer

需要确保在 Provider 实现中，provider 信息被正确设置到 `AiAnswer.provider`。

- [ ] **Step 1: 检查 DashScope Provider**

查看 `src/lib/ai/providers/dashscope/dashScopeProvider.ts` 确保在返回 `AiAnswer` 时设置 `provider` 字段。

- [ ] **Step 2: 如有需要，添加 provider 字段**

```typescript
// 在 Provider 实现中
return {
  answer: {
    summary: parsed.summary,
    keyPoints: parsed.keyPoints,
    explanation: parsed.explanation,
    usage: usage,
    // 新增
    provider: { id: 'aliyun', displayName: '阿里云' },
  },
  // ...
};
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/ai/providers/
git commit -m "feat(providers): add provider info to AiAnswer"
```

---

## Task 11: 最终验证

- [ ] **Step 1: 运行完整测试套件**

Run: `npm test -- --run`
Expected: ALL PASS

- [ ] **Step 2: TypeScript 类型检查**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git commit --allow-empty -m "chore: token usage unification complete"
```

---

## 成功标准

- [ ] `AiAnswer` 包含可选的 `provider` 字段
- [ ] `AnswerViewModel` 包含 `usage`（简化结构）和 `provider` 字段
- [ ] `InterviewViewModelAssembler` 正确转换 `AiUsage` 到简化结构
- [ ] `TokenUsageDisplay` 自动检测多模态并展示细分数据
- [ ] 阿里云等 provider 展示多模态 token 细分
- [ ] OpenAI/Claude 等 provider 保持简洁展示
- [ ] 所有测试通过
