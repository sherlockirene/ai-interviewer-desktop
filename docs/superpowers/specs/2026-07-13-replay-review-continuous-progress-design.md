# 整轮复盘连续进度设计

## 目标

用户选择“补齐后生成”时，确认框消失后立即由全局进度遮罩接管，并连续完成单卡补齐与整轮生成；只有完成、失败或取消时才允许遮罩消失。

## 范围

- 覆盖面试者模式的整轮复盘与面试官模式的整轮评分。
- 保持“直接生成”只使用已有结果的语义。
- 保持取消时停止未开始卡片、保留已完成结果且不再生成整轮的语义。
- 不处理单题复盘/评分后的窗口无交互问题。

## 根因

确认框的回调在 UI hook 中逐张调用单卡任务并立即清空对话框状态。此路径在补齐期间没有设置全局 `reviewStatus: generating`；直到最后调用整轮任务，遮罩才重新出现。面试者服务层已有批处理入口，但 UI 未复用；面试官没有对应的批处理入口。

## 设计

UI 层仅负责根据模式调用一个服务层批处理入口，不能编排逐卡 AI 请求。

- 面试者模式：复用 `InterviewReplayService.generateSessionReview(sessionId)`。该入口先设置 `reviewStatus: generating` 和 `reviewProgress`，再由 `ReviewBatchRunner` 串行补齐并生成整轮。
- 面试官模式：新增 `generateInterviewerSessionReviewWithMissing(sessionId)`。它在同步设置相同的全局任务状态后，逐张补齐缺失评分，更新 `reviewProgress`，再调用现有 `generateInterviewerSessionReview(sessionId)`。
- 取消：新入口在每张卡前、生成整轮前检查既有 `reviewCancelRequested`；`cancelReviewGeneration()` 的语义不变。
- 全局遮罩：继续只读取已有 `reviewStatus` / `reviewProgress`，不新增专属 UI 组件或本地遮罩状态。

## 验收

1. 点击“补齐后生成”后，确认框关闭的同时 `reviewStatus` 已为 `generating`。
2. 面试者和面试官均先显示“补齐”阶段，再无空档地切换至“生成整轮”阶段。
3. 取消后不开始下一张卡，也不调用整轮生成。
4. “直接生成”不补齐缺失单卡结果。
5. 新增测试串行运行，相关既有测试与类型检查通过。
