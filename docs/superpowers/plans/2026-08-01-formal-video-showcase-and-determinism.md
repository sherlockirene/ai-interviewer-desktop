# 正式产品视频展示策略与确定性实现计划

> **面向 AI 代理的工作者：** 当前任务内联串行执行；严格逐任务 TDD、验证并提交，禁止并行测试。

**目标：** 只保留正式 E01/E02，提取长内容滚动与短内容镜头巡览能力，固化全局渲染档位和确定性防抖边界。

**架构：** 两类展示策略编译为现有 Camera/Scroll cue，由 `ProductStage` 消费；Render Profile 只影响编码命令；确定性约束统一进入 `ProductJourneyComposition`。

**技术栈：** TypeScript、React、Remotion、node:test、pnpm、Biome。

---

### 任务 1：删除非正式视频内容

**文件：**

- 修改：`tools/promo-video/src/Root.tsx`
- 修改：`tools/promo-video/src/factory/registry/productionRegistry.ts`
- 修改：`tools/promo-video/src/factory/contracts/videoRecipe.ts`
- 修改：`tools/promo-video/package.json`
- 删除：`tools/promo-video/src/series/s01e00-pilot/`
- 删除：`tools/promo-video/src/series/s01e01-interview/`
- 删除：`tools/promo-video/src/series/s01e01-journey-x/`
- 删除：`tools/promo-video/src/productions/s01e01-journey-x/`
- 删除：`tools/promo-video/src/templates/feature-demo/`
- 删除：`tools/promo-video/src/scenes/`、`flowScenes/` 及其孤立入口
- 测试：`tools/promo-video/tests/productionRegistry.test.ts`
- 删除：仅覆盖上述历史内容的测试文件

- [ ] 先将 Registry/Root 合同改为只允许 E01、E02 及其正式画幅，串行运行并确认失败。
- [ ] 删除历史实现、注册项、旧命令和专属测试；清除残余 import 与孤立公共组件。
- [ ] 串行运行 Registry、CLI、类型检查和 Composition 清单，确认只剩 E01/E02 横竖屏。
- [ ] 提交：`refactor(video-scope): 删除非正式视频内容`。

### 任务 2：提取两类内容展示策略

**文件：**

- 创建：`tools/promo-video/src/templates/product-journey/direction/contentShowcase.ts`
- 修改：`tools/promo-video/src/templates/product-journey/direction/index.ts`
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/direction/camera.ts`
- 修改：`tools/promo-video/src/productions/s01e02-review-plan/direction/scroll.ts`
- 测试：`tools/promo-video/tests/contentShowcase.test.ts`
- 测试：`tools/promo-video/tests/reviewPlanDirection.test.ts`
- 测试：`tools/promo-video/tests/reviewPlanScroll.test.ts`

- [ ] 为 `createScrollShowcaseCue()` 写失败合同：固定镜头配置、站点顺序、停留与线性站间进度。
- [ ] 为 `createCameraShowcaseKeys()` 写失败合同：内容无滚动、统一基础 pose、按站点生成 `panYTo` 镜头键。
- [ ] 实现两个纯构造器并串行跑专属测试。
- [ ] 将 E02 总览迁移为滚动展示、侧栏迁移为镜头展示；锁定原有边界帧、站点和 cue 输出。
- [ ] 串行运行 E02 direction/scroll 全部合同和类型检查。
- [ ] 提交：`refactor(video-showcase): 提取两类内容展示策略`。

### 任务 3：固化全局 Render Profile

**文件：**

- 创建：`tools/promo-video/src/factory/commands/renderProfiles.ts`
- 修改：`tools/promo-video/src/factory/commands/buildRenderCommand.ts`
- 修改：`tools/promo-video/src/factory/cli.ts`
- 测试：`tools/promo-video/tests/videoFactoryCli.test.ts`

- [ ] 先写失败合同，遍历全部 Production × Format × 默认/draft/hq，断言档位只改变编码、scale、并发和输出名。
- [ ] 定义默认、draft、hq 三个不可变参数对象；CLI 保持 `--draft`、`--hq` 接口与互斥规则。
- [ ] 改由 `buildRenderCommand()` 从 Profile 生成参数，不把档位传入 Composition。
- [ ] 串行运行 CLI、Registry 和格式合同。
- [ ] 提交：`refactor(video-render): 固化全局渲染档位`。

### 任务 4：建立共享模板确定性边界

**文件：**

- 创建：`tools/promo-video/src/templates/product-journey/useRenderReadiness.ts`
- 修改：`tools/promo-video/src/templates/product-journey/ProductJourneyComposition.tsx`
- 修改：`tools/promo-video/src/templates/product-journey/direction/animationSync.ts`
- 修改：`tools/promo-video/src/templates/product-journey/stageGeometry.ts`
- 修改：`tools/promo-video/src/templates/product-journey/stageMeasurement.ts`
- 修改：`tools/promo-video/src/series/s01e01-journey/index.tsx`
- 修改：`tools/promo-video/src/series/s01e02-review-plan/index.tsx`
- 测试：`tools/promo-video/tests/deterministicRendering.test.ts`
- 测试：`tools/promo-video/tests/animationSync.test.ts`

- [ ] 写失败合同：共享壳统一锁定 CSS animation 相位并禁用 transition，E01/E02 不再各自实现。
- [ ] 写失败合同：正式模板和两份正式 Video Story 不得用墙钟、普通随机数、定时器或 rAF 驱动画面。
- [ ] 写失败合同：DOM 测量结果固定精度，同一 Composition 坐标在不同输出 scale 下结果一致。
- [ ] 实现字体/必要资源 readiness；使用 Remotion render delay，在资源完成前禁止截帧。
- [ ] 将动画同步和 transition 规则移入共享壳，并将测量结果量化到固定精度。
- [ ] 串行运行确定性、舞台、E01/E02 全部合同和类型检查。
- [ ] 提交：`fix(video-render): 建立共享模板确定性边界`。

### 任务 5：最终验证与文档同步

**文件：**

- 修改：`tools/promo-video/README.md`
- 修改：`tools/promo-video/Agents.md`

- [ ] 删除文档中的历史视频和 feature-demo 说明，登记两类展示策略、Render Profile 与确定性规则。
- [ ] 严格串行运行 `pnpm test`、`pnpm typecheck` 和上层 Biome 检查。
- [ ] 运行 `pnpm exec remotion compositions src/index.ts`，只验证 E01/E02 横竖屏可编译；不渲染视觉产物。
- [ ] 确认 `git status --short` 为空且无历史 Composition/命令引用。
- [ ] 提交：`docs(video-template): 更新正式视频公共能力说明`。
