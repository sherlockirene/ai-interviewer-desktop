# E01/E02 公共视频能力提取实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。
>
> **本项目约束：** 当前 worktree 内联串行执行；禁止并行测试、渲染和视觉检查。计划只记录目标、文件、红绿信号与提交点，不预写实现代码。

**目标：** 提取正式 E01/E02 的共享 Composition、展示参数与 ProductStage 内部能力，保持两片现有时间轴和导演信号不变。

**架构：** 共享模板负责品牌、窗框、字幕、音频和三幕结构；E01/E02 继续负责 Story、状态、镜头、光标和滚动。ProductStage 保持公共 API，只拆内部职责。

**技术栈：** React、Remotion、TypeScript、node:test、Biome。

---

## 文件结构

- 创建 `tools/promo-video/src/templates/product-journey/ProductJourneyComposition.tsx`：共享三幕与展示壳。
- 创建 `tools/promo-video/src/templates/product-journey/productJourneyPresentation.ts`：窗口、字幕、音频和品牌时长参数。
- 创建 `tools/promo-video/src/templates/product-journey/stageDom.ts`：DOM 锚点与滚动容器查询。
- 创建 `tools/promo-video/src/templates/product-journey/stageMeasurement.ts`：舞台测量与 pose 中心解析。
- 创建 `tools/promo-video/src/templates/product-journey/stageScroll.ts`：滚动 cue 的 DOM 消费。
- 修改 `tools/promo-video/src/templates/product-journey/ProductStage.tsx`：保留入口并调用拆分模块。
- 修改 `tools/promo-video/src/series/s01e01-journey/index.tsx`：迁移到共享壳。
- 修改 `tools/promo-video/src/series/s01e02-review-plan/index.tsx`：迁移到共享壳。
- 修改 `tools/promo-video/README.md`、`tools/promo-video/Agents.md`：同步实际分层与 30/60fps 口径。

### 任务 1：共享展示参数与 Composition 壳

**文件：** 创建 `ProductJourneyComposition.tsx`、`productJourneyPresentation.ts`；新增 `tests/productJourneyComposition.test.ts`。

- [ ] 先写失败合同：共享壳不得包含 E01/E02 selector、Story id 或剧集 import；参数合同锁定窗口、品牌拍数、字幕节奏和音量上限。
- [ ] 串行运行该合同确认红。
- [ ] 实现共享三幕、窗框、字幕、BGM、转场和点击音效；产品内容通过明确 render prop 注入。
- [ ] 串行运行合同与 `pnpm typecheck` 确认绿，Biome 通过。
- [ ] 提交：`refactor(video-template): 提取共享视频展示壳`

### 任务 2：迁移 E01

**文件：** 修改 `series/s01e01-journey/index.tsx`；测试使用现有 Journey 金表、copy、timeline、direction、time-remap 套件。

- [ ] 先增加失败合同：E01 入口必须使用 `ProductJourneyComposition`，不得继续直接组装 BrandOpen/BrandOutro/BGM/SFX。
- [ ] 串行运行合同确认红。
- [ ] 迁移 E01，保留 JourneyStage、FIT_CSS、Story 接线和全部专属导演逻辑。
- [ ] 串行运行 E01 相关合同、全量 promo typecheck 与 Biome；金表保持 5311 帧。
- [ ] 提交：`refactor(E01): 复用共享视频展示壳`

### 任务 3：迁移 E02

**文件：** 修改 `series/s01e02-review-plan/index.tsx`；测试使用现有 reviewPlan baseline、beats、copy、direction、scroll、layout 与 Registry 套件。

- [ ] 先增加失败合同：E02 入口必须使用共享壳，并继续显式保留 vertical zoom boost、断点锁定和 frame-synced CSS。
- [ ] 串行运行合同确认红。
- [ ] 迁移 E02，产品内容仍由 ReviewPlanStage 与 workspace-v1 Story 驱动。
- [ ] 串行运行 E02 相关合同、Registry、format、CLI、typecheck 与 Biome；金表保持 7082 帧。
- [ ] 提交：`refactor(E02): 复用共享视频展示壳`

### 任务 4：拆分 ProductStage 内部职责

**文件：** 创建 `stageDom.ts`、`stageMeasurement.ts`、`stageScroll.ts`；修改 `ProductStage.tsx`；更新 `tests/productJourneyStageBoundary.test.ts`、`stageGeometry.test.ts`、`anchorMatch.test.ts`、`scrollTour.test.ts`。

- [ ] 先写失败边界合同：ProductStage 公共 props 不变，入口低于 300 行，三个内部模块不依赖具体剧集。
- [ ] 串行运行合同确认红。
- [ ] 按 DOM 查询、测量、滚动消费拆分，保持镜头、光标、入场和 beforeMeasure 行为不变。
- [ ] 串行运行舞台、E01/E02 direction/scroll 和全部 promo 合同；typecheck、Biome、diff check 通过。
- [ ] 提交：`refactor(video-template): 拆分通用产品舞台`

### 任务 5：文档与最终编译验证

**文件：** 修改 `tools/promo-video/README.md`、`tools/promo-video/Agents.md`；如旧计划状态与实现冲突，只修正勾选和术语。

- [ ] 更新目录地图、共享参数入口、E01/E02 帧率和统一 CLI 说明；不新增架构文档。
- [ ] 串行运行 `pnpm test`、`pnpm typecheck`、Biome 与 `git diff --check`。
- [ ] 运行 `pnpm exec remotion compositions src/index.ts`，只验证 E01/E02 Composition id、画幅、fps、totalFrames 可编译，不渲染或查看视觉内容。
- [ ] 确认 worktree 只包含本计划范围改动。
- [ ] 提交：`docs(video-template): 同步公共能力分层说明`
