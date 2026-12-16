# AI Concurrency UI Issues - Root Cause Analysis

## 用户报告的新问题

### 问题1: 未选中面试时发两条AI请求，第一张卡显示"回答不可用"
**根本原因**: `useReplayOverlayAiState` 只订阅**活跃卡片**的状态变化

**代码位置**: `useReplayOverlayAiState.ts:63-89`
```typescript
// 只订阅活跃orchestrator
useEffect(() => {
  if (!activeOrchestrator) return;
  const unsubscribe = activeOrchestrator.subscribe((state) => {
    setAiState(state);  // 只更新活跃卡片状态
  });
  // ...
}, [activeOrchestrator, activeCardId]);
```

**view model 问题**: `replayOverlayViewModel.ts:85`
```typescript
if (isActiveCard && aiState.status === 'streaming') {
  // 只有活跃卡片才显示流式数据！
}
```

**后果**:
- 卡片A流式中（非活跃）→ 状态变化不触发UI更新
- 卡片B活跃 → 显示B的流式数据
- 卡片A显示"回答不可用"（因为不知道它在流式）
- 等A完成后，数据保存到card，UI刷新才显示

---

### 问题2: 进度条状态灯显示异常
**根本原因**: 同样的问题，进度条只检查活跃卡片的状态

**期望行为**:
- 失败 → 红色
- 成功 → 绿色  
- 有partial → 黄色
- 生成中 → 蓝色闪烁

**实际行为**:
- 非活跃卡片的流式状态不被感知
- 显示错误的颜色

---

### 问题3: Final token显示异常
**根本原因**: 
1. `cardStrategy.saveAnswer` 保存的格式可能不正确
2. 或者 view model 读取时格式不匹配

---

## 修复方案

### 方案: 按卡片存储AI状态（Card-level State）

当前架构:
```
useReplayOverlayAiState
├── aiState: AiAnswerState  ← 只有活跃卡片的状态
└── activeOrchestrator
```

目标架构:
```
useReplayOverlayAiState
├── aiStateByCardId: Map<cardId, AiAnswerState>  ← 所有卡片的状态
├── activeAiState: AiAnswerState  ← 活跃卡片的当前状态（派生）
└── orchestratorsRef: Map<cardId, AiAnswerOrchestrator>
```

**关键变更**:
1. 订阅**所有**orchestrator的状态变化，不只是活跃的
2. 按`cardId`存储状态到`aiStateByCardId`
3. View model从`aiStateByCardId`读取对应卡片的状态
4. 活跃卡片的状态也单独提供（用于顶部状态栏）

**文件修改**:
1. `useReplayOverlayAiState.ts` - 重构为按卡片存储状态
2. `useInterviewReplayState.ts` - 更新使用新的API
3. `replayOverlayViewModel.ts` - 接受按卡片的状态映射
4. 可能需要更新类型定义

---

## 实施步骤

1. **更新 `useReplayOverlayAiState.ts`**
   - 添加 `aiStateByCardId` state
   - 为所有创建的orchestrator订阅状态变化
   - 提供 `getAiStateForCard(cardId)` 方法

2. **更新 view model**
   - `toCardViewModel` 接收该卡片的 `aiState`
   - 不管是否活跃，都显示流式状态

3. **更新 `useInterviewReplayState.ts`**
   - 传递 `aiStateByCardId` 给 view model builder

4. **测试**
   - 多卡片并发流式时都能显示状态
   - 状态灯颜色正确
   - Final token正确显示
