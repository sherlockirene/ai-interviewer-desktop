# 简历/岗位提取停止与通知功能设计文档

## 概述

为简历和岗位信息提取功能增加两个改进：
1. 支持用户中途停止提取，并尝试解析已接收的部分数据
2. 在提取失败或结果为空时发送通知提醒用户

## 功能1：停止提取后解析部分数据

### 目标
用户点击停止按钮后，尝试将已接收的流式内容解析为结构化数据并展示，不发送通知。

### 修改点

#### 1. 修改 `interviewContextSessionState.ts`

新增 `'partial'` 状态到 `ExtractionStatus`：

```typescript
export type ExtractionStatus = 'idle' | 'loading' | 'success' | 'error' | 'partial';
```

#### 2. 修改 `interviewContextExtractionGroupController.ts`

在 `handleError` 函数中增加对用户取消的检测和处理：

```typescript
const handleError = (
  error: unknown,
  partial?: InterviewContextResumeStreamPartial | InterviewContextJobStreamPartial
) => {
  if (!input.isCurrentRequest(input.sessionId, input.target, requestId)) {
    return;
  }

  // 检测是否为"用户主动取消"
  const isUserCancelled = isCancellationError(error);

  if (isUserCancelled && partial?.rawText) {
    // 尝试解析部分数据
    try {
      const interpreted = input.target === 'resume'
        ? interpretResumeExtractionResult(partial.rawText)
        : interpretJobExtractionResult(partial.rawText);

      // 更新状态为 partial，保存解析结果和流式内容
      input.updateSessionUiState(input.sessionId, current => ({
        ...current,
        [`${input.target}Status`]: 'partial',
        [`${input.target}Preview`]: input.target === 'resume'
          ? normalizeResumeInfo(partial.rawText, interpreted)
          : normalizeJobDescriptionInfo(partial.rawText, interpreted),
        [`${input.target}StreamText`]: partial.rawText,
        [`${input.target}StreamReasoning`]: partial.reasoning ?? '',
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}RequestId`]: null,
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}TelemetryGroupId`]: null,
        [`is${input.target === 'resume' ? 'Resume' : 'Job'}RawEditing`]: false,
      }));
      return;
    } catch (parseError) {
      // 解析失败，存储流式内容以便用户查看，状态设为 error
      input.updateSessionUiState(input.sessionId, current => ({
        ...current,
        [`${input.target}Status`]: 'error',
        [`${input.target}StreamText`]: partial.rawText,
        [`${input.target}StreamReasoning`]: partial.reasoning ?? '',
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}RequestId`]: null,
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}TelemetryGroupId`]: null,
        [`is${input.target === 'resume' ? 'Resume' : 'Job'}RawEditing`]: false,
      }));
      return;
    }
  }

  // 原有的错误处理逻辑...
  // ...
};
```

#### 3. 新增导入

在 `interviewContextExtractionGroupController.ts` 中添加：

```typescript
import { interpretJobExtractionResult } from 'lib/ai/resultInterpreters/interpretJobExtractionResult';
import { interpretResumeExtractionResult } from 'lib/ai/resultInterpreters/interpretResumeExtractionResult';
```

#### 4. 错误检测逻辑

通过检查错误代码判断是否为"用户主动取消"：

```typescript
const isCancellationError = (error: unknown): boolean => {
  if (error instanceof Error) {
    // 检查特定的取消错误代码
    const code = (error as Error & { code?: string }).code;
    return code === 'cancelled' ||
           code === 'aborted' ||
           error.message.includes('user_interrupt');
  }
  return false;
};
```

#### 5. UI 层处理

在 `JobContextCard` 和 `ResumeContextCard` 中，将 `'partial'` 状态与 `'success'` 同样处理：

```typescript
// 在 renderView 函数中
const hasExtractedData = extractedInfo && Object.keys(extractedInfo).length > 0;

// 处理 partial 状态 - 与 success 类似，但可添加视觉提示
if (hasExtractedData || status === 'partial') {
  return (
    <div data-entries-container>
      {status === 'partial' && (
        <div className="mb-2 text-xs text-amber-400">
          已手动停止，以下为已解析的部分内容
        </div>
      )}
      <StructuredJobView ... />
      {/* ... */}
    </div>
  );
}
```

## 功能2：提取失败/空结果通知

### 目标
在以下场景发送通知提醒用户：
1. 一开始就网络失败：只提示检查网络
2. 中途网络失败：提示检查网络 + 尝试解析已接收内容
3. 提取结果为空：提示更换模型

### 通知类型定义

在 `notificationMappingCatalog.ts` 新增：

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

### 触发条件

#### 1. 网络失败检测

在 `handleError` 中检测网络错误，根据是否有 partial 内容区分处理：

```typescript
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

网络错误处理逻辑：

```typescript
// 在 handleError 中
if (isNetworkError(error)) {
  if (partial?.rawText) {
    // 中途网络失败：有 partial 内容，通知 + 尝试解析
    input.notifyExtractionNetworkError?.();

    try {
      const interpreted = input.target === 'resume'
        ? interpretResumeExtractionResult(partial.rawText)
        : interpretJobExtractionResult(partial.rawText);

      input.updateSessionUiState(input.sessionId, current => ({
        ...current,
        [`${input.target}Status`]: 'partial',
        [`${input.target}Preview`]: input.target === 'resume'
          ? normalizeResumeInfo(partial.rawText, interpreted)
          : normalizeJobDescriptionInfo(partial.rawText, interpreted),
        [`${input.target}StreamText`]: partial.rawText,
        [`${input.target}StreamReasoning`]: partial.reasoning ?? '',
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}RequestId`]: null,
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}TelemetryGroupId`]: null,
        [`is${input.target === 'resume' ? 'Resume' : 'Job'}RawEditing`]: false,
      }));
    } catch (parseError) {
      // 解析失败，状态设为 error，保留流式内容
      input.updateSessionUiState(input.sessionId, current => ({
        ...current,
        [`${input.target}Status`]: 'error',
        [`${input.target}StreamText`]: partial.rawText,
        [`${input.target}StreamReasoning`]: partial.reasoning ?? '',
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}RequestId`]: null,
        [`active${input.target === 'resume' ? 'Resume' : 'Job'}TelemetryGroupId`]: null,
        [`is${input.target === 'resume' ? 'Resume' : 'Job'}RawEditing`]: false,
      }));
    }
    return;
  } else {
    // 一开始就网络失败：没有 partial 内容，只通知
    input.notifyExtractionNetworkError?.();
    // 继续走原有的错误处理流程设置状态
  }
}
```

#### 2. 提取结果为空检测

在 `handleDone` 中检测结果（复用 `hasMeaningfulExtraction` 或类似逻辑）：

```typescript
const handleDone = (result: InterviewContextResumeStreamResult) => {
  if (!input.isCurrentRequest(input.sessionId, input.target, requestId)) {
    return;
  }

  // 检查结果是否为空
  const extractedInfo = input.target === 'resume'
    ? result.resume?.extractedInfo
    : result.job?.extractedInfo;
  const isEmpty = !extractedInfo || Object.keys(extractedInfo).length === 0;

  if (isEmpty) {
    input.notifyExtractionEmpty?.(input.target);
  }

  // ... existing code ...
};
```

触发时发送 `EXTRACTION_EMPTY_RESULT_NOTIFICATION`。

### 依赖类型更新

在 `interviewContextExtractionGroupController.ts` 的输入类型中添加通知回调：

```typescript
type StartInterviewContextSideExtractionInput = {
  // ... existing fields ...
  notifyExtractionNetworkError?: () => void;
  notifyExtractionEmpty?: (target: 'resume' | 'job') => void;
};
```

### 通知发送实现

在 `interviewContextExtractionGroupController.ts` 中使用 `emitAiNotification` 或直接调用 `notificationCenter.notify`：

```typescript
import { EXTRACTION_NETWORK_ERROR_NOTIFICATION, EXTRACTION_EMPTY_RESULT_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';

// 在 controller 内部
const notifyExtractionNetworkError = () => {
  input.notificationCenter?.notify(EXTRACTION_NETWORK_ERROR_NOTIFICATION);
};

const notifyExtractionEmpty = (target: 'resume' | 'job') => {
  input.notificationCenter?.notify(EXTRACTION_EMPTY_RESULT_NOTIFICATION);
};
```

## 流程图

### 停止提取流程（用户主动取消）

```
用户点击停止
  ↓
stopInterviewContextExtractionStream()
  ↓
取消请求，触发 onError
  ↓
handleError(error, partial)
  ↓
检测为"用户取消"
  ↓
尝试解析 partial.rawText
  ├─ 成功 → 更新状态为 'partial'，显示解析结果（无通知）
  └─ 失败 → 状态设为 'error'，保留流式内容（无通知）
```

### 网络错误处理流程

```
handleError(error, partial)
  ↓
是否为网络错误?
  ├─ 是 → 是否有 partial 内容?
  │       ├─ 是 → 通知 + 尝试解析
  │       │       ├─ 解析成功 → 状态 'partial'
  │       │       └─ 解析失败 → 状态 'error'
  │       └─ 否 → 仅通知，走原有错误处理
  └─ 否 → 静默或发送通用错误通知
```

### 完成流程

```
handleDone(result)
  ↓
提取结果是否为空?
  ├─ 是 → 更新状态为 'error'
  │       发送空结果通知（带"去设置"按钮）
  └─ 否 → 正常更新状态为 'success'
```

## 文件变更清单

| 文件 | 变更类型 | 说明 |
|------|---------|------|
| `interviewContextSessionState.ts` | 修改 | 新增 'partial' 到 ExtractionStatus |
| `interviewContextExtractionGroupController.ts` | 修改 | 增加用户取消检测、部分数据解析、网络错误检测、空结果检测 |
| `notificationMappingCatalog.ts` | 修改 | 新增两种通知配置 |
| `JobContextCard.tsx` | 修改 | 支持 'partial' 状态显示（可选视觉提示） |
| `ResumeContextCard.tsx` | 修改 | 支持 'partial' 状态显示（可选视觉提示） |

## 边界情况处理

1. **partial 内容为空字符串**：直接走错误处理流程
2. **partial 内容不是有效 JSON**：解析失败，状态设为 'error'，保留流式内容，静默处理（不通知）
3. **解析部分数据后部分字段缺失**：正常渲染，缺失字段显示为空
4. **网络错误和用户取消同时发生**：优先判断用户取消
5. **取消和完成竞争条件**：通过 `isCurrentRequest` 检查确保只处理当前请求的状态
6. **空结果但用户已取消**：以用户取消逻辑为准，不发送空结果通知
7. **网络失败场景**：
   - **一开始就失败**：无 partial 内容，只发送通知
   - **中途失败**：有 partial 内容，发送通知 + 尝试解析

## 依赖关系

- `interpretResumeExtractionResult` 和 `interpretJobExtractionResult` 来自 `lib/ai/resultInterpreters/`
- `normalizeResumeInfo` 和 `normalizeJobDescriptionInfo` 来自 `interviewContextSessionState.ts`
- 通知类型使用 `NotificationInput` 和 `NotificationActionId`
- 通知发送使用 `notificationCenter.notify()`
