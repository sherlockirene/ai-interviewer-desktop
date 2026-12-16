# 宣传片 Focus 转场首轮迁移实现计划

> **面向 AI 代理的工作者：** 在当前 worktree 内联串行执行；禁止子代理、并行测试和视觉检查。每个视觉验收门禁必须等待用户确认。

**目标：** 增加局部场景渲染参数，并用共享 `focus/return-wide` 能力迁移 E01 `resume` 与 E02 `overview-updated` 代表镜头。

**架构：** 保留现有 `ProductStage` 和 Director 合同。共享策略按归一化平移/缩放距离计算固定感知速度，将时长吸附到 1/2/4 拍；迁移窗口只接管 camera 通道，其他通道继续走旧实现。

**技术栈：** TypeScript、Remotion、Node test runner、Biome。

---

## 文件职责

- `src/factory/commands/sceneRange.ts`：按 Timeline scene 计算带上下文的局部帧区间与输出后缀。
- `src/factory/cli.ts`、`buildRenderCommand.ts`：支持 `render ... --scene <id> --draft`，不改变正式渲染。
- `src/templates/product-journey/direction/cameraMotionPolicy.ts`：根据已测量的起终变换计算归一化距离、统一速度和拍点吸附。
- `src/templates/product-journey/direction/cameraTransition.ts`：生成带标准能力标记的 `focus/return-wide` CameraKey。
- `src/templates/product-journey/direction/contracts.ts`、`cameraDirector.ts`：让新 CameraKey 携带开始帧和能力类型；旧 blend key 保持兼容。
- `src/templates/product-journey/stageMeasurement.ts`：DOM 测量完成后为标准能力计算运动进度，继续复用现有相机插值和量化。
- E01/E02 `direction/camera.ts`：只接入代表镜头；其余 CameraKey 保持旧路径。
- `tests/`：锁定 CLI、归一化速度、互斥接管和两支视频使用同一策略。

### 任务 1：局部 scene 渲染参数

- [ ] 在 `tests/videoFactoryCli.test.ts` 先增加失败合同：已注册 scene 生成 Remotion `--frames=<from>-<to>`，输出名带 scene 与 draft 后缀；未知 scene 在启动 Remotion 前失败。
- [ ] 串行运行 `pnpm exec tsx --test --test-concurrency=1 tests/videoFactoryCli.test.ts`，确认新合同失败。
- [ ] 创建 `src/factory/commands/sceneRange.ts`，由 `production.timeline.scenes` 解析 scene，前后各补 4 拍以覆盖标准镜头最大窗口，并限制在 `[0, totalFrames - 1]`。
- [ ] 修改 `src/factory/commands/buildRenderCommand.ts` 和 `src/factory/cli.ts`，只在显式 `--scene` 时追加帧区间和局部输出名；`release/draft/hq` 原参数保持不变。
- [ ] 依次串行运行 CLI 合同、全量测试、`pnpm exec tsc --noEmit` 和只针对改动文件的 Biome。
- [ ] 提交 `feat(video-cli): 支持按场景渲染局部预览`。Agent 不执行渲染。

### 任务 2：共享 Focus 运动策略与代表镜头

- [ ] 创建 `tests/cameraTransition.test.ts` 失败合同，锁定：平移按画幅对角线归一化、缩放按 `abs(log2(to/from))` 归一化、组合运动取两者所需时长最大值、自然时长吸附到 1/2/4 拍、所有转场共用一条曲线、相机结束后保持稳定。
- [ ] 在 `tests/journeyDirection.test.ts` 和 `tests/reviewPlanDirection.test.ts` 增加失败合同：E01 `resume` 与 E02 `overview-updated` 由共享策略产生；E02 的推近、站点切换和回全貌不允许自定义 blend；非代表镜头保持旧路径。
- [ ] 串行运行以上三个测试文件，确认共享能力尚不存在或代表镜头仍使用旧参数。
- [ ] 创建 `cameraMotionPolicy.ts`，以 `0.75 画幅对角线/秒` 和 `1.4 zoom stops/秒` 为首轮共享速度，使用现有唯一 `cameraEase`，将自然时长吸附到最近的 1/2/4 拍。
- [ ] 扩展 CameraKey/Cue 合同：标准能力携带 `kind`、`startFrame`、`fps`、`bpm`，禁止再提供 `blend`；未标记的 CameraKey 继续使用 legacy blend。
- [ ] 创建 `cameraTransition.ts`，提供 `focus` 与 `return-wide` Planner；修改 `stageMeasurement.ts`，在目标 DOM 测量后根据起终 CameraTransform 计算标准能力进度，旧 Cue 的计算路径保持不变。
- [ ] 修改 direction 公共出口以及 E01/E02 camera 配置，只迁移 `resume`、`overview-updated`，删除这两个镜头的局部 blend/速度覆盖。
- [ ] 逐帧合同验证代表镜头内 camera 与 scroll/state 主运动不重叠，镜头落定后坐标和 zoom 不再变化。
- [ ] 依次串行运行三个定向测试、`pnpm test`、`pnpm exec tsc --noEmit` 和只针对改动文件的 Biome。
- [ ] 提交 `refactor(video-direction): 统一首批 focus 转场节奏`。
- [ ] 停止实现并汇报两支原片及局部预览的精确时间区间、预期效果、未改变内容和用户渲染命令；等待用户视觉确认。

### 任务 3：同能力全量迁移门禁

此任务只有在用户确认任务 2 的视觉效果正确后才能开始，期间不得实现其他能力。

- [ ] 用测试枚举 E01/E02 剩余 `focus/return-wide` 镜头，先锁定它们必须引用共享 Motion Policy，且不再声明局部运动速度、blend 或 easing。
- [ ] 将同类型 CameraKey 逐个改为共享 Planner；业务专属状态、滚动、鼠标、字幕和帧区间保持不变。
- [ ] 串行运行定向合同、全量测试、TypeScript 和 Biome。
- [ ] 提交 `refactor(video-direction): 统一正式片 focus 转场能力`。
- [ ] 汇报每个迁移区间的正式时间、局部时间、预期效果和局部渲染命令，再次等待用户视觉确认；确认前不得进入 `camera-first-click`。

## 串行验证命令

```bash
pnpm exec tsx --test --test-concurrency=1 tests/videoFactoryCli.test.ts
pnpm exec tsx --test --test-concurrency=1 tests/cameraTransition.test.ts tests/journeyDirection.test.ts tests/reviewPlanDirection.test.ts
pnpm test
pnpm exec tsc --noEmit
cd ../.. && pnpm exec biome check --write \
  tools/promo-video/src/factory/commands/sceneRange.ts \
  tools/promo-video/src/factory/commands/buildRenderCommand.ts \
  tools/promo-video/src/factory/cli.ts \
  tools/promo-video/src/templates/product-journey/direction/cameraMotionPolicy.ts \
  tools/promo-video/src/templates/product-journey/direction/cameraTransition.ts \
  tools/promo-video/src/templates/product-journey/direction/cameraDirector.ts \
  tools/promo-video/src/templates/product-journey/direction/contracts.ts \
  tools/promo-video/src/templates/product-journey/direction/index.ts \
  tools/promo-video/src/templates/product-journey/stageMeasurement.ts \
  tools/promo-video/src/productions/s01e01-journey/direction/camera.ts \
  tools/promo-video/src/productions/s01e02-review-plan/direction/camera.ts \
  tools/promo-video/tests/videoFactoryCli.test.ts \
  tools/promo-video/tests/cameraTransition.test.ts \
  tools/promo-video/tests/journeyDirection.test.ts \
  tools/promo-video/tests/reviewPlanDirection.test.ts
```

每条命令必须等待上一条完成。Agent 不运行 Remotion、不打开程序、不读取图片或视频。
