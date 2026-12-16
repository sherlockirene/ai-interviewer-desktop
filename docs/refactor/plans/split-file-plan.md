1. Summary
目前需拆分评估的业务文件共 4 个，均超过 300 行且职责混合（状态/流程/IO/验证/订阅等）。

2. Files Requiring Split Evaluation
useSettingScreenState.ts

行数：364
责任：Settings UI 状态聚合 + Provider 校验流程 + STT 校验流程 + 多处副作用订阅
评估：>300 行，混合多职责，需拆分评估
InterviewApplicationService.ts

行数：361
责任：Intent 规则评估 + 日志 + 调度/协调 + 订阅管理 + streaming 配置
评估：>300 行，混合多职责，需拆分评估
interviewCoordinator.ts

行数：311
责任：STT/AI 流程编排 + pendingQuestion 缓冲 + streaming 会话管理 + 日志
评估：>300 行，混合多职责，需拆分评估
sttBatchController.ts

行数：305
责任：音频 buffer 管理 + partial/final 调度 + OpenAI STT 调用 + error 映射
评估：>300 行，混合多职责，需拆分评估
3. File Size and Split Recommendation
File Size and Split Recommendation — useSettingScreenState.ts

分析理由：超过 300 行，且同时承担 UI 状态聚合、Provider 校验、STT 校验与副作用订阅。
建议拆分边界：
Provider 验证/状态同步逻辑
STT 验证与可用性维护逻辑
Settings UI handler 组织与 props 映射
拆分后结构建议：
useSettingScreenState.ts（公共入口，组合并返回 SettingsPageProps）
useProviderValidation.ts
useSttValidation.ts
useSettingsHandlers.ts
公共入口点保持：useSettingScreenState 仍为对外 API。
File Size and Split Recommendation — InterviewApplicationService.ts

分析理由：超过 300 行，混合 Intent 规则评估、日志、流转调度、订阅管理与配置更新。
建议拆分边界：
Intent 分发与规则评估
日志记录（intent/state）
streaming/strategy 配置更新
拆分后结构建议：
InterviewApplicationService.ts（公共入口，编排组合）
intentExecution.ts
intentLogging.ts
strategyUpdates.ts
公共入口点保持：InterviewApplicationService 构造与 handleUserAction 作为稳定入口。
File Size and Split Recommendation — interviewCoordinator.ts

分析理由：超过 300 行，混合 STT/AI/streaming/pendingQuestion 处理与日志。
建议拆分边界：
STT 处理与格式化
AI 请求与响应管理
PendingQuestion 缓冲管理
Streaming 会话管理
拆分后结构建议：
interviewCoordinator.ts（公共入口，编排协调）
interviewSttCoordinator.ts
interviewAiCoordinator.ts
interviewPendingQuestion.ts
interviewStreamingSession.ts
公共入口点保持：InterviewCoordinator 对外 API 不变。
File Size and Split Recommendation — sttBatchController.ts

分析理由：超过 300 行，混合 buffer 处理、调度、OpenAI 调用与错误映射。
建议拆分边界：
Buffer 管理（采样拼接/裁剪）
Partial/Final 调度器
OpenAI STT 请求封装
拆分后结构建议：
sttBatchController.ts（公共入口）
sttBatchBuffer.ts
sttBatchScheduler.ts
sttBatchClient.ts
公共入口点保持：createSttBatchController 作为对外 API。
4. Files Not Requiring Split
除上述 4 个文件外，其余非测试 TS/TSX 文件均 ≤300 行，且职责相对单一（类型定义、单一 service/adapter、独立组件渲染或薄封装），当前不需要拆分。