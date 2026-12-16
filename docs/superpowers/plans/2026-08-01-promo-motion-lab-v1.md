# Motion Lab v1 实现计划

> **面向 AI 代理的工作者：** 当前任务内联串行执行；严格 TDD，不使用并行测试。

**目标：** 独立实现 `dev/motion-lab-v1`，用真实面试会话复盘页校准新公共镜头、滚动和鼠标能力，全程冻结 E01/E02。

**架构：** 公共层新增距离驱动的声明式滚动与运动序列；ProductStage 负责真实 DOM 测量和确定性执行；Motion Lab 只声明锚点、顺序与停留时间。

**技术栈：** TypeScript、React、Remotion、Node Test、Zod、Biome。

---

### 任务 1：公共运动合同

**文件：**
- 创建：`tools/promo-video/src/templates/product-journey/direction/scrollMotionPolicy.ts`
- 创建：`tools/promo-video/src/templates/product-journey/direction/motionProgram.ts`
- 修改：`tools/promo-video/src/templates/product-journey/direction/contracts.ts`
- 修改：`tools/promo-video/src/templates/product-journey/direction/index.ts`
- 测试：`tools/promo-video/tests/motionProgram.test.ts`

- [ ] 先写失败测试：距离决定时长、进度单调、端点精确、主运动不重叠、错误包含段落 ID。
- [ ] 串行运行该测试并确认因缺少新 API 失败。
- [ ] 实现最小公共合同与纯函数，让测试通过。
- [ ] 提交公共运动合同。

### 任务 2：ProductStage 确定性执行

**文件：**
- 修改：`tools/promo-video/src/templates/product-journey/stageScroll.ts`
- 修改：`tools/promo-video/src/templates/product-journey/stageMeasurement.ts`
- 修改：`tools/promo-video/src/templates/product-journey/ProductStage.tsx`
- 测试：`tools/promo-video/tests/stageScrollMotion.test.ts`
- 测试：`tools/promo-video/tests/productJourneyStage.test.ts`

- [ ] 先写失败测试：滚动从显式起点到 selector 中心、长短距离共用曲线、停留为零速度、缺失锚点直接报错。
- [ ] 串行运行并确认失败。
- [ ] 扩展 ProductStage 执行新 cue，并提供可选校准 HUD；不改变旧 cue 行为。
- [ ] 串行运行相关测试并提交。

### 任务 3：独立 Motion Lab Production

**文件：**
- 创建：`tools/promo-video/src/productions/motion-lab-v1/recipe.ts`
- 创建：`tools/promo-video/src/productions/motion-lab-v1/program.ts`
- 创建：`tools/promo-video/src/productions/motion-lab-v1/index.ts`
- 创建：`tools/promo-video/src/series/motion-lab-v1/MotionLabStage.tsx`
- 创建：`tools/promo-video/src/series/motion-lab-v1/index.tsx`
- 修改：`tools/promo-video/src/factory/registry/productionRegistry.ts`
- 测试：`tools/promo-video/tests/motionLab.test.ts`
- 修改测试：`tools/promo-video/tests/productionRegistry.test.ts`
- 修改测试：`tools/promo-video/tests/videoFactoryCli.test.ts`

- [ ] 先写失败测试，锁定横屏、`sessionReview`、七段顺序、倍率/方向/距离样本、两类滚动、最终鼠标段和三档渲染命令。
- [ ] 串行运行并确认失败。
- [ ] 实现无品牌片头片尾的约 60 秒校准片；只使用正式 Video Story 和新公共能力。
- [ ] 串行运行相关测试并提交。

### 任务 4：完整验证与交付

- [ ] 串行运行 `pnpm test`，确认全部测试零失败。
- [ ] 运行 `pnpm typecheck`。
- [ ] 从 `ai-interviewer` 根目录运行 Biome，仅格式化本次变更文件。
- [ ] 检查差异中 E01/E02 文件没有变化。
- [ ] 提交最终整理；不渲染、不打开程序、不查看视觉产物。
- [ ] 向用户提供 Motion Lab 渲染命令和七段精确检查时间，等待视觉确认。
