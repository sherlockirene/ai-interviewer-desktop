# 简历/岗位提取停止与通知功能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现简历/岗位提取的停止功能（支持解析部分数据）和网络失败/空结果通知功能

**Architecture:** 修改 `ExtractionStatus` 类型支持 'partial' 状态，在 controller 中增加用户取消检测、网络错误处理和空结果检测，新增通知配置并集成到通知系统

**Tech Stack:** TypeScript, React, Vitest

---

## 文件结构

| 文件 | 变更 | 职责 |
|------|------|------|
| `interviewContextSessionState.ts` | 修改 | 新增 'partial' 到 ExtractionStatus 类型 |
| `notificationMappingCatalog.ts` | 修改 | 新增两种通知配置模板 |
| `interviewContextExtractionGroupController.ts` | 修改 | 核心逻辑：用户取消检测、网络错误处理、空结果检测、partial 解析 |
| `JobContextCard.tsx` | 修改 | 支持 'partial' 状态渲染 |
| `ResumeContextCard.tsx` | 修改 | 支持 'partial' 状态渲染 |

---

## Task 1: 新增 'partial' 状态到 ExtractionStatus

**Files:**
- Modify: `src/renderer/features/interview/hooks/interviewContextSessionState.ts:18`

- [ ] **Step 1: 修改 ExtractionStatus 类型**

```typescript
export type ExtractionStatus = 'idle' | 'loading' | 'success' | 'error' | 'partial';
```

- [ ] **Step 2: 提交变更**

```bash
git add src/renderer/features/interview/hooks/interviewContextSessionState.ts
git commit -m "feat: add 'partial' status to ExtractionStatus for stopped extraction"
```

---

## Task 2: 新增通知配置

**Files:**
- Modify: `src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts`

- [ ] **Step 1: 在文件末尾新增两个通知配置**

```typescript
export const EXTRACTION_NETWORK_ERROR_NOTIFICATION: NotificationInput = {
  level: 'error',
  code: 'extraction_network_error',
  reason: 'extraction_network_error',
  message: '网络连接失败，请检查网络设置后重试',
  ttlMs: 5000,
};

export const EXTRACTION_EMPTY_RESULT_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'extraction_empty_result',
  reason: 'extraction_empty_result',
  message: '未能提取到结构化信息，建议更换更强的模型',
  ttlMs: 8000,
  action: {
    id: 'open_settings',
    label: '去设置',
  },
};
```

- [ ] **Step 2: 提交变更**

```bash
git add src/renderer/application/domain/notification/mappings/shared/notificationMappingCatalog.ts
git commit -m "feat: add extraction network error and empty result notifications"
```

---

## Task 3: 实现核心提取控制逻辑

**Files:**
- Modify: `src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts`

- [ ] **Step 1: 新增导入语句**

在文件顶部添加：

```typescript
import { interpretJobExtractionResult } from 'lib/ai/resultInterpreters/interpretJobExtractionResult';
import { interpretResumeExtractionResult } from 'lib/ai/resultInterpreters/interpretResumeExtractionResult';
import {
  EXTRACTION_NETWORK_ERROR_NOTIFICATION,
  EXTRACTION_EMPTY_RESULT_NOTIFICATION,
} from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
```

- [ ] **Step 2: 更新输入类型添加通知中心依赖**

找到 `StartInterviewContextSideExtractionInput` 类型定义，添加：

```typescript
type StartInterviewContextSideExtractionInput = {
  // ... existing fields ...
  notificationCenter?: NotificationCenter;
};
```

- [ ] **Step 3: 新增错误检测辅助函数**

在 `startInterviewContextSideExtraction` 函数内部，添加：

```typescript
const isCancellationError = (error: unknown): boolean => {
  if (error instanceof Error) {
    const code = (error as Error & { code?: string }).code;
    return code === 'cancelled' ||
           code === 'aborted' ||
           error.message.includes('user_interrupt') ||
           error.message.includes('interrupted');
  }
  return false;
};

const isNetworkError = (error: unknown): boolean => {
  if (error instanceof Error) {
    const code = (error as Error & { code?: string }).code;
    return code === 'network' ||
           code === 'timeout' ||
           code === 'retryable' ||
           error.message.includes('ECONNREFUSED') ||
           error.message.includes('ETIMEDOUT');
  }
  return false;
};
```

- [ ] **Step 4: 修改 handleError 函数支持用户取消处理**

替换现有的 `handleError` 函数实现：

```typescript
const handleError = (
  error: unknown,
  partial?: InterviewContextResumeStreamPartial | InterviewContextJobStreamPartial
) => {
  if (!input.isCurrentRequest(input.sessionId, input.target, requestId)) {
    return;
  }

  const targetCapitalized = input.target === 'resume' ? 'Resume' : 'Job';
  const targetLower = input.target;

  // 1. 用户主动取消：尝试解析 partial，不发送通知
  if (isCancellationError(error)) {
    if (partial?.rawText) {
      try {
        const interpreted = input.target === 'resume'
          ? interpretResumeExtractionResult(partial.rawText)
          : interpretJobExtractionResult(partial.rawText);

        input.updateSessionUiState(input.sessionId, current => ({
          ...current,
          [`${targetLower}Status`]: 'partial',
          [`${targetLower}Preview`]: input.target === 'resume'
            ? normalizeResumeInfo(partial.rawText, interpreted)
            : normalizeJobDescriptionInfo(partial.rawText, interpreted),
          [`${targetLower}StreamText`]: partial.rawText,
          [`${targetLower}StreamReasoning`]: partial.reasoning ?? '',
          [`active${targetCapitalized}RequestId`]: null,
          [`active${targetCapitalized}TelemetryGroupId`]: null,
          [`is${targetCapitalized}RawEditing`]: false,
        }));
        return;
      } catch {
        // 解析失败，走错误处理但静默
      }
    }

    // 取消但没有 partial 或解析失败
    input.updateSessionUiState(input.sessionId, current => ({
      ...current,
      [`${targetLower}Status`]: 'error',
      [`${targetLower}StreamText`]: partial?.rawText ?? '',
      [`${targetLower}StreamReasoning`]: partial?.reasoning ?? '',
      [`active${targetCapitalized}RequestId`]: null,
      [`active${targetCapitalized}TelemetryGroupId`]: null,
      [`is${targetCapitalized}RawEditing`]: false,
    }));
    return;
  }

  // 2. 网络错误：发送通知，有 partial 则尝试解析
  if (isNetworkError(error)) {
    input.notificationCenter?.notify(EXTRACTION_NETWORK_ERROR_NOTIFICATION);

    if (partial?.rawText) {
      try {
        const interpreted = input.target === 'resume'
          ? interpretResumeExtractionResult(partial.rawText)
          : interpretJobExtractionResult(partial.rawText);

        input.updateSessionUiState(input.sessionId, current => ({
          ...current,
          [`${targetLower}Status`]: 'partial',
          [`${targetLower}Preview`]: input.target === 'resume'
            ? normalizeResumeInfo(partial.rawText, interpreted)
            : normalizeJobDescriptionInfo(partial.rawText, interpreted),
          [`${targetLower}StreamText`]: partial.rawText,
          [`${targetLower}StreamReasoning`]: partial.reasoning ?? '',
          [`active${targetCapitalized}RequestId`]: null,
          [`active${targetCapitalized}TelemetryGroupId`]: null,
          [`is${targetCapitalized}RawEditing`]: false,
        }));
        return;
      } catch {
        // 解析失败，继续走错误处理
      }
    }
  }

  // 3. 其他错误：原有的错误处理逻辑
  input.updateSessionUiState(input.sessionId, current => ({
    ...current,
    [`${targetLower}Status`]: 'error',
    [`${targetLower}StreamText`]: partial?.rawText ?? current[`${targetLower}StreamText`],
    [`${targetLower}StreamReasoning`]: partial?.reasoning ?? current[`${targetLower}StreamReasoning`],
    [`active${targetCapitalized}RequestId`]: null,
    [`active${targetCapitalized}TelemetryGroupId`]: null,
    [`is${targetCapitalized}RawEditing`]: false,
  }));
};
```

- [ ] **Step 5: 修改 handleDone 函数支持空结果检测**

在 `handleDone` 函数开头添加空结果检测：

```typescript
const handleDone = (result: InterviewContextResumeStreamResult) => {
  if (!input.isCurrentRequest(input.sessionId, input.target, requestId)) {
    return;
  }

  const targetCapitalized = input.target === 'resume' ? 'Resume' : 'Job';
  const targetLower = input.target;

  // 检测结果是否为空
  const extractedInfo = input.target === 'resume'
    ? result.resume?.extractedInfo
    : result.job?.extractedInfo;
  const isEmpty = !extractedInfo || Object.keys(extractedInfo).length === 0;

  if (isEmpty) {
    input.notificationCenter?.notify(EXTRACTION_EMPTY_RESULT_NOTIFICATION);
    input.updateSessionUiState(input.sessionId, current => ({
      ...current,
      [`${targetLower}Status`]: 'error',
      [`${targetLower}StreamText`]: result.resume?.rawText ?? result.job?.rawText ?? '',
      [`active${targetCapitalized}RequestId`]: null,
      [`active${targetCapitalized}TelemetryGroupId`]: null,
    }));
    return;
  }

  // ... rest of existing handleDone logic ...
};
```

- [ ] **Step 6: 提交变更**

```bash
git add src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts
git commit -m "feat: implement extraction stop with partial parsing and notifications"
```

---

## Task 4: 更新 UI 组件支持 'partial' 状态

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`

- [ ] **Step 1: 修改 JobContextCard.tsx 支持 partial 状态**

找到 `renderView` 函数，在 `hasExtractedData` 判断处添加 partial 状态支持：

```typescript
// 在 renderView 函数中，找到 hasExtractedData 判断
if (hasExtractedData) {
  const hasStreamContent = streamText || streamReasoning;
  const isPartial = job?.status === 'partial'; // 或从 props 获取 status

  return (
    <div data-entries-container>
      {isPartial && (
        <div className="mb-2 text-xs text-amber-400">
          已手动停止，以下为已解析的部分内容
        </div>
      )}
      <StructuredJobView
        extractedInfo={extractedInfo}
        isLoading={false}
        showDetails={showStructuredDetails}
        tokenTelemetry={tokenTelemetry}
        streamText={streamText}
        streamReasoning={streamReasoning}
      />
      {/* ... rest of the component ... */}
    </div>
  );
}
```

或者更简单的方式：由于 `status` 可能不在 `job` 对象中，可以通过检查 stream 内容存在但不在 loading 状态来判断 partial 情况。

如果 status 是通过 props 传入的，则直接使用：

```typescript
// 在 JobContextCard 组件顶部获取 status
const status = job?.status || 'idle'; // 或从其他来源获取

// 在 renderView 中
if (hasExtractedData || status === 'partial') {
  // ... render with partial indicator
}
```

- [ ] **Step 2: 修改 ResumeContextCard.tsx 支持 partial 状态**

同样修改 ResumeContextCard.tsx：

```typescript
if (hasExtractedData || status === 'partial') {
  const hasStreamContent = streamText || streamReasoning;

  return (
    <div data-entries-container>
      {status === 'partial' && (
        <div className="mb-2 text-xs text-amber-400">
          已手动停止，以下为已解析的部分内容
        </div>
      )}
      <StructuredResumeView
        extractedInfo={extractedInfo}
        isLoading={false}
        showDetails={showStructuredDetails}
        tokenTelemetry={tokenTelemetry}
        streamText={streamText}
        streamReasoning={streamReasoning}
      />
      {/* ... */}
    </div>
  );
}
```

- [ ] **Step 3: 提交变更**

```bash
git add src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx
 git add src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx
git commit -m "feat: support 'partial' status in JobContextCard and ResumeContextCard"
```

---

## Task 5: 确保 notificationCenter 被正确传递

**Files:**
- Modify: `src/renderer/features/interview/hooks/useInterviewContextSessionController.ts` 或相关调用文件

- [ ] **Step 1: 检查 notificationCenter 的传递**

找到调用 `startInterviewContextSideExtraction` 的位置，确保传入 `notificationCenter`：

```typescript
// 在调用 startInterviewContextSideExtraction 的地方
startInterviewContextSideExtraction({
  // ... other params ...
  notificationCenter: notificationCenter, // 确保传入
});
```

- [ ] **Step 2: 提交变更（如需要）**

```bash
git add <modified-file>
git commit -m "fix: pass notificationCenter to extraction controller"
```

---

## Task 6: 运行测试验证

- [ ] **Step 1: 运行相关测试**

```bash
npm test -- interviewContextExtraction
```

或：

```bash
npm test -- src/renderer/features/interview/hooks/__tests__
```

- [ ] **Step 2: 修复任何失败的测试**

根据测试失败信息修复代码。

- [ ] **Step 3: 提交修复**

```bash
git add .
git commit -m "test: fix tests for extraction stop and notification features"
```

---

## Task 7: 手动测试场景

- [ ] **Step 1: 测试用户主动停止**
   - 开始简历提取
   - 点击停止按钮
   - 验证：显示了部分解析的内容，没有通知弹出

- [ ] **Step 2: 测试一开始就网络失败**
   - 断开网络
   - 开始提取
   - 验证：显示了网络错误通知

- [ ] **Step 3: 测试中途网络失败**
   - 开始提取
   - 中途断开网络
   - 验证：显示了网络错误通知 + 显示了部分解析的内容

- [ ] **Step 4: 测试空结果**
   - 使用一个非常短的/无效的文本进行提取
   - 验证：显示了空结果通知，带"去设置"按钮

---

## 完成标准

- [ ] `ExtractionStatus` 类型包含 'partial'
- [ ] 两种通知配置已添加
- [ ] 用户取消时尝试解析 partial 内容，不发送通知
- [ ] 网络错误时发送通知，有 partial 则尝试解析
- [ ] 空结果时发送通知
- [ ] UI 正确显示 partial 状态和提示
- [ ] 所有测试通过
