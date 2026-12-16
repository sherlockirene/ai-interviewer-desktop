# 程序化视频工厂第一阶段实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 内联串行执行；严格 TDD，禁止并行测试。步骤使用复选框跟踪。

**目标：** 完成黄金基线、专用 Video Story 目录、Recipe/Timeline 编译骨架、自动 Composition 注册和统一 CLI。

**架构：** 产品侧只通过 `renderer/videoStories` 暴露稳定画面资产；视频侧以 Recipe 为控制源，编译为纯数据 Timeline IR。`s01e01-journey` 先通过兼容适配接入工厂，保持现有渲染行为。

**技术栈：** TypeScript、React、Storybook 9、Remotion 4、Zod、Node test、Vitest、pnpm。

**状态：✅ 已完成。** 任务 1–6 已按小步提交；任务 7 的最终串行验证记录见本文末尾。

---

## 文件边界

- `src/renderer/videoStories/`：正式视频基线、Manifest、运行时入口和专用 Story。
- `tools/promo-video/src/factory/`：Recipe 合同、编译器、注册表、运行时和 CLI。
- `tools/promo-video/src/productions/`：具体成片 Recipe 与兼容渲染适配。
- `tools/promo-video/src/series/s01e01-journey/`：黄金基线；第一阶段不拆导演和舞台。
- `.storybook-video/`：只发现正式 Video Story 的 Storybook 配置。

## 任务 1：冻结 Journey v1 黄金基线

**文件：**

- 创建：`tools/promo-video/src/factory/baseline/journeyV1Baseline.ts`
- 创建：`tools/promo-video/tests/journeyBaseline.test.ts`

- [ ] 先写失败合同，锁定 Composition ID、2656 总帧、13 个阶段、动作帧序列、18 段字幕边界和品牌文案。
- [ ] 运行 `pnpm exec tsx --test --test-concurrency=1 tests/journeyBaseline.test.ts`，确认因基线模块不存在而失败。
- [ ] 实现只读 `JOURNEY_V1_BASELINE`，从现有时间轴和文案导出数据，并将当前批准基线提交 `108b503a` 记录为固定 `sourceRevision`。
- [ ] 重跑目标测试并确认通过；再运行 `pnpm exec tsc --noEmit`。
- [ ] 提交：`test(video-factory): 冻结首支视频黄金基线`。

## 任务 2：建立集中式 Video Story 目录

**文件：**

- 创建：`src/renderer/videoStories/contracts/VideoStoryManifest.ts`
- 创建：`src/renderer/videoStories/interview/journey-v1/` 下的组件、fixture、状态构造、Story、入口与 `__test__`。
- 创建：`src/renderer/videoStories/review-plan/overview-v1/` 下的正式 Overview fixture 与入口。
- 创建：`src/renderer/videoStories/manifestRegistry.ts`
- 创建：`src/renderer/videoStories/runtimeRegistry.tsx`
- 创建：`src/renderer/videoStories/index.ts`
- 创建：`.storybook-video/main.ts`、`.storybook-video/preview.ts`
- 修改：`.storybook/main.ts`、根 `package.json`
- 修改：原 `MainScreenPrototype.stories.tsx`、ReviewPlanOverview Story/测试及 Journey 状态机测试的导入路径。
- 删除：已迁移的 `features/interview/ui/__storybooks__/MainScreenJourneyView.tsx`、`usePrototypeJourney.ts`、`prototype*Fixtures.ts`、三个状态机测试和 ReviewPlan Overview ready fixture。

Manifest 最小接口固定为：

```ts
export interface VideoStoryManifest {
  id: string;
  version: number;
  title: string;
  stateIds: readonly string[];
  anchors: readonly string[];
  formats: readonly ('landscape' | 'vertical' | 'square' | 'hero')[];
  canvas: Readonly<{ width: number; height: number }>;
}
```

- [ ] 先写失败的 Vitest 合同：Journey manifest 为 `interview.journey.v1`，版本与 ID 唯一，状态覆盖 13 个阶段，fixture 重复构造深相等。
- [ ] 串行运行 `pnpm vitest --run src/renderer/videoStories --maxWorkers=1 --no-file-parallelism`，确认目录或导出缺失导致失败。
- [ ] 用 `apply_patch` 迁移 Journey 专用 harness、三个状态机测试及完整 fixture 依赖闭包；同时迁移现有视频使用的 ReviewPlan Overview ready fixture。普通 Story 改为消费新入口，不保留双份实现。
- [ ] 增加纯数据 Manifest Registry 与 React Runtime Registry；纯数据测试不得加载 React 运行时。
- [ ] 增加 `.storybook-video` 配置，只匹配 `src/renderer/videoStories/**/*.stories.tsx`；新增 `storybook:video` 和串行 `test:video-stories` 命令。
- [ ] 依次运行目标 Vitest、原 Journey 状态机测试、`pnpm typecheck`，全部通过后提交：`refactor(video-stories): 集中管理正式视频基线`。

## 任务 3：禁止视频引用普通 Story

**文件：**

- 创建：`tools/promo-video/tests/videoStoryBoundary.test.ts`
- 修改：`tools/promo-video/src/series/s01e01-journey/index.tsx`
- 修改：`journeyBeats.ts`、`journeyDirection.ts`、`journeyTimeline.ts` 的产品导入路径。

- [ ] 写失败合同，递归扫描 `src/renderer/videoStories` 与 `tools/promo-video/src/**/*.{ts,tsx}`，禁止匹配 `renderer/**/__storybooks__/` 或相对路径进入 `__storybooks__`，并验证 Journey 只从 `renderer/videoStories/interview/journey-v1` 导入。
- [ ] 运行 `pnpm exec tsx --test --test-concurrency=1 tests/videoStoryBoundary.test.ts`，确认列出当前违规导入。
- [ ] 将所有 Journey 产品依赖切到新 Video Story 公共入口；不得增加 allowlist。
- [ ] 重跑边界测试和全部 promo 合同测试，确认通过后提交：`refactor(promo-video): 隔离正式视频故事依赖`。

## 任务 4：实现 Recipe、Timeline IR 与校验器

**文件：**

- 创建：`tools/promo-video/src/factory/contracts/videoRecipe.ts`
- 创建：`tools/promo-video/src/factory/contracts/timelineIr.ts`
- 创建：`tools/promo-video/src/factory/compiler/compileVideoRecipe.ts`
- 创建：`tools/promo-video/src/factory/validation/validateVideoRecipe.ts`
- 创建：`tools/promo-video/tests/videoRecipeCompiler.test.ts`

最小模型：

```ts
type VideoFormat = 'landscape' | 'vertical' | 'square' | 'hero';
type VideoRecipeScene = {
  id: string;
  type: 'product-state';
  storyId: string;
  stateId: string;
  beats: number;
};
type VideoRecipe = {
  id: string;
  compositionId: string;
  template: 'product-journey';
  bpm: number;
  fps: number;
  formats: readonly VideoFormat[];
  scenes: readonly VideoRecipeScene[];
};
```

- [ ] 先写失败合同：合法 Recipe 编译为零缝隙 IR；未知 Story/状态、重复 scene ID、非正拍数、不支持画幅均返回结构化错误。
- [ ] 运行目标测试确认缺少合同与编译器的红灯。
- [ ] 用 Zod 实现 `defineVideoRecipe`，用纯函数实现 `compileVideoRecipe(recipe, manifestRegistry)`；禁止导入 React、Remotion 或产品组件。
- [ ] 重跑目标测试和 `pnpm exec tsc --noEmit`，通过后提交：`feat(video-factory): 增加视频配方编译内核`。

## 任务 5：将 Journey 接入 Recipe Registry

**文件：**

- 创建：`tools/promo-video/src/productions/s01e01-journey/recipe.ts`
- 创建：`tools/promo-video/src/productions/s01e01-journey/index.ts`
- 创建：`tools/promo-video/src/factory/registry/productionRegistry.ts`
- 创建：`tools/promo-video/tests/productionRegistry.test.ts`
- 修改：`tools/promo-video/src/series/s01e01-journey/journeyBeats.ts`

- [ ] 写失败合同，要求 Recipe 的 13 个 scene ID、拍数和编译帧表与 `JOURNEY_V1_BASELINE` 完全一致，Registry ID 与 Composition ID 唯一。
- [ ] 运行目标测试确认 Journey Recipe 尚未注册。
- [ ] 创建显式 Journey Recipe；让 `journeyBeats.ts` 从编译结果取得阶段拍数，动作表、导演层和渲染层保持不变。
- [ ] Registry 项目包含 Recipe、现有 `S01E01Journey` 渲染适配和输出文件名；不得复制 Composition。
- [ ] 串行运行 Registry、Journey 全部合同与 TypeScript；通过后提交：`refactor(video-factory): 用配方注册首支基线视频`。

## 任务 6：自动注册 Composition 与统一 CLI

**文件：**

- 创建：`tools/promo-video/src/factory/runtime/RecipeComposition.tsx`
- 创建：`tools/promo-video/src/factory/cli.ts`
- 创建：`tools/promo-video/src/factory/commands/buildRenderCommand.ts`
- 创建：`tools/promo-video/tests/videoFactoryCli.test.ts`
- 修改：`tools/promo-video/src/Root.tsx`
- 修改：`tools/promo-video/package.json`

- [ ] 写失败合同：`list` 返回注册视频；`validate` 返回编译结果；`buildRenderCommand` 生成无 shell 拼接的 Remotion argv；Root 的 Recipe Composition 来自 Registry。
- [ ] 运行目标测试确认 CLI 和运行时缺失。
- [ ] 实现共享 `RecipeComposition` 与 Registry 遍历注册；历史 Composition 暂留独立 legacy 列表。
- [ ] 新增唯一脚本 `"video": "tsx src/factory/cli.ts"`；保留现有渲染脚本作为兼容入口，不再为新视频增加脚本。
- [ ] CLI 支持 `list`、`validate product/journey-v1`、`render product/journey-v1 --format landscape`；测试只验证参数构造，Agent 不执行渲染。
- [ ] 依次运行 CLI 测试、全部 promo 测试和 TypeScript；通过后提交：`feat(video-factory): 增加统一视频生产命令`。

## 任务 7：第一阶段总验收

**文件：**

- 修改：`tools/promo-video/README.md`
- 修改：`tools/promo-video/Agents.md`
- 修改：`docs/superpowers/plans/2026-07-30-video-factory-phase-1.md`

- [ ] 更新 README 的新目录、Video Story 边界、Recipe 流程和统一命令；保留“Agent 不渲染、不看视觉产物”规则。
- [ ] 串行执行根仓 `pnpm test:video-stories` 和 `pnpm typecheck`。
- [ ] 在 `tools/promo-video` 串行执行 `pnpm exec tsx --test --test-concurrency=1 tests/*.test.ts` 与 `pnpm exec tsc --noEmit`。
- [ ] 在仓库根执行一次 Biome 检查和 `git diff --check`；禁止并行测试，禁止运行 Remotion render/still。
- [ ] 确认新增视频只需 Video Story、Recipe 和 Registry 项，不修改 `Root.tsx` 或 `package.json`。
- [ ] 提交文档与验收收尾：`docs(video-factory): 完成第一阶段生产内核`。

## 明确不在第一阶段实现

- AI 自动选题和 Recipe 草拟。
- `feature-demo` 以外的模板实现。
- 竖屏、方形和 Hero 的真实布局适配。
- 外部平台发布与对象存储。
- `journeyDirection.ts`、`JourneyStage.tsx` 的模板化拆分。
- Agent 渲染或视觉验收。

## 完成记录

- 正式产品基线已集中到 `src/renderer/videoStories/`，边界测试禁止视频误引普通 Story。
- Journey v1 Recipe 编译结果与黄金基线 13 个镜头、2420 演示帧完全一致。
- `Root.tsx` 已从 Production Registry 自动注册；统一入口为 `pnpm video`。
- 最终验收仅包含串行合同测试、TypeScript、Biome 与 Git 检查，不包含任何视觉产物。
