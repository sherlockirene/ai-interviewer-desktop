# 宣传片提词器与聚焦模式匀速滚动设计

## 背景

S01E01 Journey 在 `streaming` 阶段依次展示标准、提词器和聚焦模式。
宣传片当前复用了面向正常阅读的 `scrollEase`：短展示窗口内前段位移极小，
中段再快速追赶；同时，内滚动距离按实时 `scrollHeight` 计算，流式内容增长
会改变每一帧的像素位移。最终观感是滚动不明显、速度不稳定。

## 目标

- 提词器和聚焦模式在各自展示窗口内持续、明显、丝滑地滚动。
- 从视图切换实际生效的第一帧开始滚动，到下一次视图切换实际生效时结束。
- 每一帧移动固定像素距离，不使用缓入、缓出或提前停稳平台期。
- 不要求滚动到底部；短镜头优先清楚展示“可滚动”能力。
- 正常产品运行和宣传片其他阅读型滚动保持现有慢速曲线。

## 非目标

- 不修改桌面端提词器的真实自动滚动速度或设置。
- 不延长 `streaming` 阶段，也不移动三次视图切换的既有拍点。
- 不为展示段增加回滚、循环滚动或滚到底部的特殊处理。
- 不改变镜头、光标、音效或 UI 布局。

## 方案选择

采用固定像素匀速方案。导演层为宣传展示段输出线性进度、固定像素距离和
`showcase` 语义；渲染层只对该语义跳过全片共享的阅读型 `scrollEase`。

未采用以下方案：

- 按动态最大滚动距离乘线性进度：流式内容增长会改变最大距离，导致跳速。
- 调快全局 `scrollEase`：会连带改变详情、答案和复盘报告的阅读型滚动。
- 使用 CSS 动画或组件 `requestAnimationFrame`：Remotion 逐帧渲染无法保证
  确定性，且会重新引入视频时间轴与真实时间轴之间的偏差。

## 导演层合同

`ScrollCue` 增加两个可选字段：

- `feel?: 'showcase'`：标记宣传片展示型匀速滚动；未设置时仍是阅读型滚动。
- `distancePx?: number`：当前窗口从头到尾计划移动的固定像素距离。

提词器窗口为：

`view-teleprompter + UI_RESPONSE_DELAY_FRAMES`（含）到
`view-focus + UI_RESPONSE_DELAY_FRAMES`（不含）。

聚焦窗口为：

`view-focus + UI_RESPONSE_DELAY_FRAMES`（含）到
`exit-focus + UI_RESPONSE_DELAY_FRAMES`（不含）。

两段使用同一个导出的像素速度常量。对包含首尾采样帧的窗口，导演层计算
`movingIntervals = windowFrames - 1`、
`distancePx = speedPxPerFrame * movingIntervals`，并用当前帧计算线性
`progress`。因此 `distancePx * progress` 的逐帧增量恒定，且只在窗口最后一个
可见帧到达 `progress = 1`。窗口内不设置平台期，光标起飞和点击期间滚动仍
继续，直到 UI 视图真正切换。

## 渲染层行为

`JourneyStage.applyScrollCue` 根据 cue 语义选择映射：

- `showcase`：直接使用线性 `progress`。
- 默认阅读型：继续使用 `scrollEase(progress)`。

`inner + showcase` 的目标位移为
`min(distancePx * progress, scrollHeight - clientHeight)`；它不再把进度乘以
动态最大滚动距离。浏览器钳制仍作为内容不足时的安全边界，不增加异常分支。

每个视图拥有独立 DOM 滚动容器。既有滚动记忆在容器切换时复位旧容器，
新窗口从顶部开始按相同像素速度滚动。

## 内容时序

聚焦窗口开始前完成 explanation 的流式生成，使聚焦展示建立在稳定内容高度
上。提词器窗口仍保留流式生成观感；固定像素距离使其滚动速度不依赖内容高度
增长。若可滚内容暂时不足，滚动位置只会被浏览器钳制，不产生超界。

## 测试策略

严格执行红→绿：

1. 先调整 `tests/journeyDirection.test.ts` 中已有但未提交的展示滚动合同，验证
   两个窗口都带 `showcase` 和固定距离，且整个窗口内逐帧位移恒定、持续到
   视图切换，只在最后一个可见帧到达 `progress = 1`。
2. 在 `tests/motion.test.ts` 增加进度映射合同：`showcase` 保持线性，默认阅读
   型仍使用 `scrollEase`，避免全局滚动观感回归。
3. 验证聚焦点击帧的 explanation 已完成。
4. 运行宣传片完整 node 合同测试、TypeScript 类型检查、Biome、Journey 静帧
   冒烟和完整 MP4 渲染。

## 文档同步

同步更新：

- `tools/promo-video/src/series/s01e01-journey/SCRIPT.md`：将两段描述为固定
  像素匀速展示滚动，明确持续到切换生效。
- `tools/promo-video/Agents.md`：补充阅读型滚动与宣传展示型滚动的双语义，
  保持共享曲线只服务默认阅读型滚动。

## 文件范围

- 修改 `tools/promo-video/tests/journeyDirection.test.ts`。
- 修改 `tools/promo-video/tests/motion.test.ts`。
- 修改 `tools/promo-video/src/series/s01e01-journey/journeyDirection.ts`。
- 修改 `tools/promo-video/src/series/s01e01-journey/JourneyStage.tsx`。
- 修改 `tools/promo-video/src/series/shared/motion.ts`，导出可测试的展示/阅读
  进度映射，不改变既有三条曲线。
- 修改 `tools/promo-video/src/series/s01e01-journey/SCRIPT.md`。
- 修改 `tools/promo-video/Agents.md`。

不修改桌面端产品运行时提词器实现。

## 验收标准

- 提词器与聚焦窗口的理论逐帧像素增量恒定且大于零。
- 两段滚动覆盖各自完整展示窗口，没有缓入缓出或提前停稳。
- 滚动距离与动态 `scrollHeight` 解耦，不要求到达内容底部。
- 普通阅读型滚动合同保持不变。
- 完整视频成功渲染，可供人工确认最终观感。
