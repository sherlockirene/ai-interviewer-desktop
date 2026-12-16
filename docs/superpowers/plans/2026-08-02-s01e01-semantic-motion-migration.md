# S01E01 完整语义运镜迁移实现计划

> **执行方式：** 当前会话内联串行执行；严格 TDD；每个任务自动化验证通过后独立提交。

**目标：** 保持 E01 文案、13 个 Story 状态和操作顺序不变，以共享语义程序重新生成全部镜头、滚动、鼠标、状态、字幕和总时长，并删除旧导演路径。

**架构：** E01 只维护语义锚点、场景和能力指令。共享编译器输出唯一 segment 时间线，`ProductStage` 与 Story/字幕适配器只消费编译结果。

**技术栈：** TypeScript、React、Remotion、Node Test、Vitest。

---

### 任务 1：补齐共享语义程序能力

**文件：**
- 修改：`tools/promo-video/src/templates/product-journey/direction/semanticAuthoring.ts`
- 修改：`tools/promo-video/src/templates/product-journey/direction/semanticMotionCompiler.ts`
- 修改：`tools/promo-video/src/templates/product-journey/direction/motionProgram.ts`
- 创建：`tools/promo-video/src/templates/product-journey/direction/semanticProgramBindings.ts`
- 测试：`tools/promo-video/tests/semanticMotionCompiler.test.ts`
- 测试：`tools/promo-video/tests/motionProgram.test.ts`

- [ ] 先增加失败合同：状态/字幕绑定 segment 边界、阶段进度、内层展示滚动、运动互斥。
- [ ] 串行运行定向测试并确认因缺少能力失败。
- [ ] 最小实现四项共享能力，不加入 E01 专属判断。
- [ ] 串行运行定向测试、全量 promo 合同和 TypeScript。
- [ ] 提交 `feat(video-motion): 补齐语义旅程编排能力`。

### 任务 2：建立完整 E01 Semantic Program

**文件：**
- 创建：`tools/promo-video/src/productions/s01e01-journey/program.ts`
- 修改：`tools/promo-video/src/productions/s01e01-journey/direction/anchors.ts`
- 修改：`src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx`（仅补永久语义锚点时需要）
- 测试：`tools/promo-video/tests/journeySemanticProgram.test.ts`
- 测试：`src/renderer/videoStories/interview/journey-v1/__test__/JourneyBaseline.motionAnchors.test.tsx`

- [ ] 先增加失败合同：13 个状态、20 个操作顺序、能力类型、单卡/整轮 tour 站点和唯一总时长。
- [ ] 挂载相关正式 Story 状态，确认缺失或重复锚点会使测试失败。
- [ ] 声明 E01 场景与语义指令，由编译器生成 Program。
- [ ] 串行运行 Program 合同、真实 Story 锚点测试、promo 全量合同和两套 TypeScript。
- [ ] 提交 `refactor(s01e01): 建立完整语义导演程序`。

### 任务 3：正式成片切换到唯一 Program

**文件：**
- 修改：`tools/promo-video/src/productions/s01e01-journey/direction/camera.ts`
- 修改：`tools/promo-video/src/productions/s01e01-journey/direction/cursor.ts`
- 修改：`tools/promo-video/src/productions/s01e01-journey/direction/scroll.ts`
- 修改：`tools/promo-video/src/productions/s01e01-journey/direction/state.ts`
- 修改：`tools/promo-video/src/productions/s01e01-journey/recipe.ts`
- 修改：`tools/promo-video/src/series/s01e01-journey/journeyCopy.ts`
- 修改：`tools/promo-video/src/series/s01e01-journey/SCRIPT.md`
- 测试：现有 `journey*.test.ts`、`productionRegistry.test.ts`、`goldenBaseline.test.ts`

- [ ] 先把现有合同改为从 Program segment 验证状态、字幕、点击、音效和能力边界，并确认旧实现失败。
- [ ] 相机、滚动和鼠标 director 改为只消费 Program；状态驱动改用 segment progress。
- [ ] Recipe 总帧数、字幕和音效边界改为 Program 投影，更新人类可读 SCRIPT。
- [ ] 串行运行 E01 定向合同、promo 全量合同、Video Story 测试和两套 TypeScript。
- [ ] 提交 `refactor(s01e01): 正式切换语义运镜时间线`。

### 任务 4：删除旧架构并锁死边界

**文件：**
- 删除或收薄：`tools/promo-video/src/series/s01e01-journey/journeyBeats.ts`
- 删除旧逻辑：E01 direction 中裸关键帧、手写滚动进度和重复帧映射
- 创建：`tools/promo-video/tests/journeySemanticBoundary.test.ts`
- 修改：`tools/promo-video/Agents.md`

- [ ] 先增加失败的静态合同，禁止 E01 出现裸 `blend`、自定义速度/缓动、`scrollTop`、手算镜头或滚动 `progress`、重复阶段帧表。
- [ ] 删除旧实现；兼容入口只允许纯 re-export 或 Program 投影。
- [ ] 串行运行 promo 全量合同、Video Story 测试、Biome 和两套 TypeScript。
- [ ] 汇总 Program 生成的新总时长和五组视觉验收时间区间。
- [ ] 提交 `refactor(s01e01): 删除旧导演架构`。

## 统一验证命令

所有命令逐条执行，前一条结束后再运行下一条：

```bash
cd tools/promo-video
pnpm exec tsx --test --test-concurrency=1 tests/*.test.ts
pnpm exec tsc --noEmit
cd ../..
pnpm test:video-stories
pnpm typecheck
git diff --name-only --diff-filter=ACM HEAD | rg '\.(ts|tsx)$' | xargs pnpm exec biome check --write
```

Agent 不运行渲染、不查看图片、视频或程序窗口。
