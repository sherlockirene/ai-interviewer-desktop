# FSRS 混合排期流程图实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 内按 TDD 串行执行，不并行运行测试。

**目标：** 在现有单张 SVG 中补齐混合排期、D0–D+8 排期节点、阶段推进、巩固期及完成或延长分支。

**架构：** 保留 `ReviewFsrsFlowDiagram` 公共入口和单图阅读路径；将过大的 SVG 按“基础图元、排期分支、阶段生命周期”拆成内部组件。Storybook 继续通过现有总览 Ready 态验收，不引入业务数据或新依赖。

**技术栈：** React、TypeScript、内联 SVG、Vitest、Storybook。

---

## 文件边界

- 修改 `src/renderer/features/reviewPlan/ui/overview/ReviewFsrsFlowDiagram.tsx`：保留公共入口并组合流程区域。
- 创建 `src/renderer/features/reviewPlan/ui/overview/ReviewFsrsFlowPrimitives.tsx`：集中复用节点、判定节点、区段标题和正交连线原语。
- 创建 `src/renderer/features/reviewPlan/ui/overview/ReviewFsrsHybridScheduleFlow.tsx`：绘制四级自评、D0–D+8 小节点和补救虚线。
- 创建 `src/renderer/features/reviewPlan/ui/overview/ReviewFsrsStageLifecycleFlow.tsx`：绘制阶段判断、下一阶段、巩固期、完成与延长。
- 修改 `src/renderer/features/reviewPlan/ui/overview/ReviewPlanScheduleExplanation.tsx`：同步边界说明。
- 修改 `src/renderer/features/reviewPlan/ui/overview/__test__/ReviewFsrsFlowDiagram.test.tsx`：锁定节点、分支、线型和无障碍语义。

### 任务 1：用红测定义单图混合排期语义

- [x] 扩展流程图测试，断言 D0、D+1、D+2、D+3、D+8、一次补救、正式排期、巩固期、完成计划和延长计划均出现在同一 SVG。
- [x] 断言补救连线拥有独立虚线标识，正式排期与阶段分支仍使用公共连线标识。
- [x] 串行运行：
  `pnpm exec vitest run src/renderer/features/reviewPlan/ui/overview/__test__/ReviewFsrsFlowDiagram.test.tsx --maxWorkers=1 --no-file-parallelism`
  预期：新增断言失败，证明现有 SVG 尚未覆盖混合排期。

### 任务 2：拆分并完成现有 SVG

- [x] 提取节点、坐标和正交连线模型，保持 `ReviewFsrsFlowDiagram` 调用方式不变。
- [x] 在四级分支与正式写回之间接入 D0–D+8 小节点；仅“重来”绘制本轮一次补救虚线回环。
- [x] 在阶段闸门后绘制下一阶段与巩固期分支，并从巩固期连接完成或延长。
- [x] 调整 viewBox、节点间距和正交路径，避免文字、节点和箭头重叠。
- [x] 串行重跑任务 1 测试，预期全部通过。

### 任务 3：回归与提交

- [x] 串行运行流程图、总览结构及总览 Ready 态相关测试。
- [x] 运行变更文件 Biome 检查和项目 typecheck。
- [ ] 提交独立功能，提交信息使用：`feat(review-plan): 完善混合排期流程图`。
- [ ] 停在 Storybook 视觉验收点，提供现有 Ready Story 地址和检查清单，不启动程序或截图。
