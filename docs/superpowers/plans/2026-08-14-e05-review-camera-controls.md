# E05 复盘镜头与点击可见性实现计划

> **面向 AI 代理的工作者：** 只修改 E05 相关文件；先写失败断言，再写最小实现。不得改其他剧集、BGM 或已确认台词。

**目标：** 让 E05 的揭晓后复盘、掌握度选择、保存下一张、通关条件和 FSRS 结尾形成清楚且可播放的镜头链。

**架构：** 保留现有 E05 独立 Story 和共享导演工厂。复盘阶段用外层滚动表达内容变化，第一次分两段，后续一次到底；掌握度与提交在同一大特写内连续点击。总览阶段卡与条件使用真实 DOM 锚点，FSRS 只保留一次镜头放大并随后滚动内容。

**技术栈：** React、TypeScript、Remotion、Node test runner、Edge TTS Xiaoxiao。

## 文件职责

- 修改 `tools/promo-video/src/productions/s01e05-review-training-exam/program.ts`：声明 E05 的复盘滚动、点击顺序、通关条件和 FSRS 镜头。
- 修改 `tools/promo-video/src/productions/s01e05-review-training-exam/direction/anchors.ts`：登记复盘控件、阶段条件和 FSRS 内容锚点。
- 修改 `src/renderer/features/reviewPlan/ui/overview/ReviewPlanStages.tsx`：给当前阶段条件增加稳定数据锚点。
- 修改 `tools/promo-video/src/series/s01e05-review-training-exam/reviewTrainingExamNarration.ts`：保留已确认 Cue，更新已批准的 2473 文案并新增 3027–3505 的旁白 Cue。
- 修改 `tools/promo-video/tests/reviewTrainingExamProgram.test.ts`、`tests/reviewTrainingExamNarration.test.ts`、`src/renderer/videoStories/review-training-exam-v1/__test__/reviewTrainingExamStory.test.tsx`：锁定镜头顺序、字幕/旁白和锚点。
- 更新 `tools/promo-video/public/audio/narration/` 中对应 E05 MP3：逐条串行生成，使用 Xiaoxiao；不改 BGM。

## 任务 1：建立失败合同

1. 在 E05 Program 测试中断言：揭晓之后第一次只有两次 scroll，后续复盘各只有一次 scroll；所有 rating/submit 点击之间没有 camera 段；rating 点击和 submit 点击在同一固定特写窗口内；`focus-passed-path` 不存在；FSRS 只有一个 focus 和一个后续 scroll；阶段卡之后出现 `focus-reinforcement-gate`。
2. 在 Narration 测试中断言两句确认文本、Cue 顺序以及字幕文本与旁白文本完全一致。
3. 在 Story 测试中断言当前阶段条件锚点和 FSRS 内容锚点在对应状态可见。
4. 先运行定向测试并确认失败原因是缺少上述行为，而不是导入或类型错误。

## 任务 2：实现最小 E05 改动

1. 第一次基线复盘：揭晓后滚动到复盘详情，再滚动到 `practiceSubmit`；rating 和 submit 点击保持同一镜头。
2. 强化、考试、薄弱点和第二次考试：揭晓后一次滚动到 `practiceSubmit`；rating 与 submit 连续点击，不再各自 focus。
3. 给阶段条件增加真实 selector，阶段卡到条件使用一次左下方向的固定倍率平移。
4. 删除通过后训练路径的重复 focus；保留一次 `focus-fsrs-result`，随后以滚动让记忆状态/间隔位于视觉中心。
5. 只更新用户确认的两处文案，并逐条生成对应 Xiaoxiao 音频；其他文案、语音和 BGM 不动。

## 任务 3：验证

1. 运行 E05 定向测试（点模式）；失败时再展开对应测试。
2. 运行 `pnpm narration:check`、类型检查和 E05 Story 测试。
3. 在 Remotion Studio 拖动首尾和关键点击帧，确认无 Router、布局锚点、镜头方向和更新深度错误。
4. 最后运行唯一一次完整验证：`pnpm video render product/review-training-exam-v1 --format landscape --draft`，确认 MP4、帧数和音轨存在。
