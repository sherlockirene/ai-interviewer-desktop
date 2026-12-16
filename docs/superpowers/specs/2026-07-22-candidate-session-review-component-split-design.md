# 整轮复盘组件拆分设计

## 目标

将超过千行的 `CandidateSessionReviewInsight` 拆成可独立理解的报告区块，
保持公开入口、DOM 标识、数据计算、交互联动和视觉效果不变。

## 边界

- `CandidateSessionReviewInsight.tsx`：状态门控、选中题目/维度状态与区块组装。
- `CandidateSessionReviewOverview.tsx`：关键指标、能力全景、当前维度诊断、五维趋势、改进杠杆与报告结论。
- `CandidateSessionQuestionReport.tsx`：逐题总分、热力图、题目选择与题目详情。
- `CandidateSessionDimensionReport.tsx`：五维精确分值、加权贡献、维度选择与证据。
- `CandidateSessionStudyPlan.tsx`：优先复习卡与分阶段复习计划。
- `candidateSessionReviewPresentation.tsx`：共享文案映射、格式化函数和图表容器。

子组件只接收生产报告数据、当前选中 ID 和回调，不引入新的领域状态或 IO。

## 兼容与验证

- 非 Ready/Stale 状态仍由 `ReviewInsightSurface` 处理。
- 现有 Ready/Stale、维度联动、题目联动与 Story 测试保持通过。
- 增加结构守卫，确保公开入口不再回长为大型报告实现。
- 测试严禁并行运行。
