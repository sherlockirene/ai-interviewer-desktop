# AI 状态类型统一设计文档

**版本**: 1.0  
**日期**: 2026-04-06  
**关联文档**:
- `2026-04-05-ai-technical-debt-cleanup-design.md`

---

## 1. 目标

### 1.1 核心问题

当前代码中存在 **三种不同的 AI 状态类型**，导致改动扩散未收敛：

| 层级 | 类型 | 状态值 |
|------|------|--------|
| Domain | `AiAnswerState` | `'idle' \| 'requesting' \| 'streaming' \| 'completed' \| 'stopped' \| 'failed'` |
| Application | `InterviewViewState['ai']` | `'idle' \| 'waiting' \| 'generating' \| 'done' \| 'error'` |
| UI | `AIState` | `'idle' \| 'awaiting' \| 'generated' \| 'error'` |

**问题**：
- 修改 AI 状态需要改动 4+ 个文件
- UI 层丢失了大量状态信息（如无法区分 'requesting' vs 'streaming'）
- 转换逻辑复杂且容易出错

### 1.2 统一目标

1. **单一真实来源**：所有层级统一使用 `AiAnswerState`
2. **改动收敛**：修改状态只需改 Domain 层 1 个文件
3. **代码简化**：删除约 150 行转换逻辑
4. **语义一致**：消除"一个概念多种表达"

---

## 2. 架构设计

### 2.1 统一后的架构

```
┌─────────────────────────────────────────────────────┐
│  UI Layer                                           │
│  - 直接使用 AiAnswerState['status']                 │
│  - 更细粒度的状态控制                               │
└───────────────────────────┬─────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────┐
│  Application Layer                                  │
│  - InterviewViewState['ai'] 删除                    │
│  - 直接使用 AiAnswerState                           │
└───────────────────────────┬─────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────┐
│  Domain Layer                                       │
│  - AiAnswerState（唯一真实来源）                    │
└─────────────────────────────────────────────────────┘
```

### 2.2 状态映射关系

**旧映射**（需要转换）：
```
Domain:    'idle' | 'requesting' | 'streaming' | 'completed' | 'stopped' | 'failed'
              ↓              ↓            ↓              ↓            ↓         ↓
UI (AIState): 'idle'        |    'awaiting'    |      'generated'      | 'error'
```

**新映射**（直接使用）：
```
Domain:    'idle' | 'requesting' | 'streaming' | 'completed' | 'stopped' | 'failed'
              ↓              ↓            ↓              ↓            ↓         ↓
UI:        'idle' | 'requesting' | 'streaming' | 'completed' | 'stopped' | 'failed'
```

---

## 3. 详细设计

### 3.1 删除的类型定义

| 文件 | 类型 | 说明 |
|------|------|------|
| `InterviewApplicationTypes.ts:132` | `InterviewViewState['ai']` | Application 层 ViewModel，完全删除 |
| `InterviewOverlay.tsx:27` | `AIState` | UI 层类型，完全删除 |
| `AnswerArea.types.ts:7` | `AIState` | 重复定义，完全删除 |
| `StatusBar.tsx:16` | `AIState` | StatusBar 专用，完全删除 |
| `AiSessionController.ts:13` | `AiState` (遗留) | 向后兼容类型，完全删除 |

### 3.2 统一使用的类型

```typescript
// Domain 层 - 唯一真实来源
import type { AiAnswerState } from 'renderer/domain/ai/contracts';

// UI 组件使用状态值的子集
type AiAnswerStatus = AiAnswerState['status'];
// 'idle' | 'requesting' | 'streaming' | 'completed' | 'stopped' | 'failed'
```

### 3.3 UI 组件改造

#### AnswerArea 组件

**之前**：
```typescript
type AIState = 'idle' | 'awaiting' | 'generated' | 'error';

if (aiState === 'awaiting') {
  return <AnswerAreaAwaiting />;  // requesting 和 streaming 都走这里
}
```

**之后**：
```typescript
type AiAnswerStatus = AiAnswerState['status'];

if (status === 'requesting') {
  return <AnswerAreaRequesting />;  // 可以显示"准备中..."
}
if (status === 'streaming') {
  return <AnswerAreaStreaming streamState={streamState} />;  // 可以显示流式内容
}
```

#### StatusBar 组件

**之前**：
```typescript
export type AIState = 'idle' | 'awaiting' | 'generated' | 'error';
export interface StatusBarProps {
  aiState: AIState;
}
```

**之后**：
```typescript
import type { AiAnswerState } from 'renderer/domain/ai/contracts';
export interface StatusBarProps {
  aiStatus: AiAnswerState['status'];
}
```

### 3.4 转换层删除

**删除的转换函数**：

1. `InterviewOverlayStates.ts:buildOverlayModel` 中的 AI 状态转换逻辑
2. `AiSessionController.ts:mapToLegacyState` 方法
3. `replayAiState.ts:getReplayCardAiState` 中的状态转换

**删除的代码示例**（约 50 行）：
```typescript
// 删除这段转换逻辑
const aiState: AIState = newAiState
  ? aiStatus === 'completed' || aiStatus === 'stopped'
    ? 'generated'
    : aiStatus === 'requesting' || aiStatus === 'streaming'
      ? 'awaiting'
      : aiStatus === 'failed' ? 'error' : 'idle'
  : viewState.ai.status === 'done'
    ? 'generated'
    : 'idle';

// 替换为直接访问
const aiStatus = newAiState?.status ?? 'idle';
```

---

## 4. 文件变更清单

### 4.1 Application 层（~12 个文件）

| 文件 | 改动 |
|------|------|
| `InterviewApplicationTypes.ts` | 删除 `InterviewViewState['ai']` 字段 |
| `InterviewViewModelAssembler.ts` | 直接使用 `AiAnswerState` |
| `AiSessionController.ts` | 删除 `AiState` 类型和 `mapToLegacyState` |
| `replayAiState.ts` | 删除状态转换逻辑 |
| `replayOverlayViewModel.ts` | 使用 `AiAnswerState` |
| `replayOverlayActions.ts` | 使用 `AiAnswerState` |
| `actionExecutors.ts` | 使用 `AiAnswerState` |
| `replayOverlayDispatcher.ts` | 使用 `AiAnswerState` |
| `aiStreamFlow.ts` | 删除状态转换 |
| `replayState.overlayAction.ts` | 使用 `AiAnswerState` |
| `useReplayOverlayAiState.ts` | 返回 `AiAnswerState` |
| `intentLogging.ts` | 更新类型引用 |

### 4.2 UI 层（~9 个文件）

| 文件 | 改动 |
|------|------|
| `InterviewOverlay.tsx` | 删除 `AIState` 类型定义，使用 `AiAnswerStatus` |
| `InterviewOverlayStates.ts` | 删除转换逻辑，使用 `AiAnswerState` |
| `useInterviewOverlayCards.ts` | 使用 `AiAnswerState` |
| `AnswerArea.tsx` | 使用 `AiAnswerStatus` |
| `AnswerArea.types.ts` | 删除 `AIState` 定义 |
| `StatusBar.tsx` | 使用 `AiAnswerStatus` |
| `statusBarViewModel.ts` | 更新状态映射 |
| `statusBarMessages.ts` | 添加新状态的文本 |
| `mainScreenModel.ts` | 使用 `AiAnswerState` |

### 4.3 其他文件

| 文件 | 改动 |
|------|------|
| `features/interview/ui/index.ts` | 更新导出类型 |
| `features/interview/utils/retryAction.ts` | 使用 `AiAnswerState` |

---

## 5. 状态渲染映射

### 5.1 AnswerArea 渲染逻辑

| 状态 | 渲染组件 | 说明 |
|------|----------|------|
| `'idle'` | `AnswerAreaIdle` | 初始状态，显示占位符 |
| `'requesting'` | `AnswerAreaRequesting` | 准备请求，显示"准备中..." |
| `'streaming'` | `AnswerAreaStreaming` | 流式生成，显示部分内容 |
| `'completed'` | `AnswerAreaResult` | 完整结果展示 |
| `'stopped'` | `AnswerAreaResult` | 部分结果展示（用户停止） |
| `'failed'` | `AnswerAreaError` | 错误状态 |

### 5.2 StatusBar 渲染逻辑

| 状态 | 显示文本 | 颜色 |
|------|----------|------|
| `'idle'` | "AI Ready" | 默认 |
| `'requesting'` | "AI Preparing" | 黄色（等待） |
| `'streaming'` | "AI Generating" | 绿色（活动中） |
| `'completed'` | "AI Complete" | 默认 |
| `'stopped'` | "AI Stopped" | 橙色（警告） |
| `'failed'` | "AI Error" | 红色（错误） |

---

## 6. 测试策略

### 6.1 需要更新的测试文件

| 测试文件 | 更新内容 |
|----------|----------|
| `InterviewViewModelAssembler.test.ts` | 使用 `AiAnswerState` |
| `AiSessionController.test.ts` | 验证状态直接传递 |
| `InterviewOverlay.test.tsx` | 更新状态值 |
| `AnswerArea.test.tsx` | 更新状态值 |
| `StatusBar.test.tsx` | 更新状态值 |
| `replayOverlayDispatcher.test.ts` | 使用 `AiAnswerState` |
| `actionExecutors.test.ts` | 使用 `AiAnswerState` |

### 6.2 E2E 测试

- Interview 完整流程：验证各状态渲染正确
- Replay 完整流程：验证状态同步正确
- 状态转换：验证 'requesting' → 'streaming' → 'completed' 流程

---

## 7. 风险与缓解

| 风险 | 可能性 | 影响 | 缓解措施 |
|------|--------|------|----------|
| UI 行为变化 | 高 | 中 | 'requesting' 和 'streaming' 之前都显示为 'awaiting'，现在可以区分显示；E2E 测试验证 |
| 类型错误 | 中 | 高 | TypeScript 编译检查；全量测试 |
| 第三方依赖 | 低 | 中 | grep 确认没有外部库依赖这些类型 |
| Storybook 示例 | 中 | 低 | 更新 stories 中的 mock 数据 |

---

## 8. 验收标准

1. **类型统一**：`InterviewViewState['ai']` 和 `AIState` 类型删除
2. **代码清理**：删除 `mapToLegacyState` 等转换函数
3. **单一来源**：所有 AI 状态使用 `AiAnswerState`
4. **测试通过**：所有 3450+ 测试通过
5. **改动验证**：添加新的 `AiAnswerState` 状态值，确认改动文件数 < 5

---

## 9. 非目标

1. **不改 Provider 层**：AI Provider 适配器保持现状
2. **不改业务语义**：提取/问答的业务逻辑保持现状
3. **不引入新功能**：只清理类型债务，不添加新能力

---

**文档结束**
