# AI 请求架构旧路径清理审计（阶段性）

**日期**: 2026-04-05  
**范围**: `universal-layout-migration` worktree  
**目标**: 在不改数据结构的前提下，继续收口旧入口/旧壳路径。

---

## 1. 已完成清理

1. 移除 application 层旧公开入口导出  
- `src/renderer/application/ai/index.ts` 不再导出 `GenerateAnswerUseCase`。

2. 删除未使用的旧类型壳  
- 删除 `src/renderer/domain/ai/contracts.ts` 中 `LegacyGenerateAnswerInput`。

3. 删除阿里云 provider 过时中转壳  
- 删除 `src/lib/ai/providers/AliyunProvider.ts`。  
- 改为直接引用 `src/lib/ai/providers/aliyun/AliyunChatProvider.ts`：
  - `src/preload/ai/core/providerRuntimeAdapters.ts`
  - `src/preload/ai/__test__/aiProviderFactory.test.ts`
  - `src/lib/ai/providers/__test__/AliyunProvider.test.ts`

4. preload 请求执行入口统一化  
- `src/preload/ai/request/aiGenerateAnswerExecution.ts` 新增统一执行 orchestrator，`qa/extraction` 统一走同一 `execute` 主入口。  
- `createGenerateAnswerInternal/createGenerateAnswerResultInternal` 均改为该主入口薄包装。

5. renderer 契约别名收口（application 层）  
- `src/renderer/application/ai/strategies.ts`、`promptBuilder.ts`、对应测试已改用 `UnifiedAiRequestInput`。  
- 删除 `src/renderer/domain/ai/contracts.ts` 中 `GenerateAnswerInput` 兼容别名。

6. renderer 问答主链统一 orchestrator  
- `src/renderer/application/flows/ai/aiRequestExecution.ts` 引入统一入口 `UnifiedAiRequestOrchestrator`。  
- interview 主链 `aiFlow.ts` 与 replay 主链 `replayAiService.ts` 都改为通过该入口执行 QA 请求。  
- 删除旧的 `src/renderer/application/ai/unifiedAiRequestOrchestrator.ts`，避免双 orchestrator 命名与实现。

---

## 2. 当前仍保留的旧/兼容路径（有引用，不可直接删）

1. `GenerateAnswerUseCase`（renderer/application/ai）  
- 仍作为统一入口内部委托实现，未在对外 barrel 暴露。  
- 结论：可继续保留为内部实现，不建议本阶段删除。

2. `aiRequestRunner.requestAiAnswer`  
- 被 `executeInterviewAnswerTask.ts` 主链路直接调用。  
- 结论：当前是有效主路径，不是死代码。

3. `createExtractionProvider` 一组函数  
- `InterviewContextExtractionService` 与其测试依赖该入口。  
- 结论：属于提取链主路径，不可删。

4. preload `createGenerateAnswerInternal / createGenerateAnswerResultInternal`  
- `src/preload/ai/aiAPI.ts` 主入口直接使用。  
- 结论：属于统一执行器包装层，不可删。

---

## 3. 下一阶段可继续清理建议（不在本次直接执行）

1. `smartNormalizer` 及其引用链  
- 仍被 extraction 解释器和 payload parser 使用。  
- 建议先完成等价替换到 `RobustJsonParser` 后再删除。

2. `interviewContextStructuredInfo`  
- 仍被 hooks/ui 调用。  
- 建议先完成 UI 层统一数据读取迁移后再删。

3. preload `providerRuntimeAdapters` 顶部 `@deprecated` 注释块  
- 文件仍被运行时使用。  
- 建议在新 pluggable 注册链完全接管后再移除旧注释与旧入口。

---

## 4. 审计结论

1. 本轮完成了“可安全删除且已无必要”的旧壳清理。  
2. 当前剩余的“旧路径”中，大部分仍是在线主路径或必要兼容层，不能直接删除。  
3. 后续清理应采用“先替换引用，再删除模块”的顺序，避免破坏提取链/问答链运行。
