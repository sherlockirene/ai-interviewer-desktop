# 完整面试流程中文宣传视频实现计划

> **面向 AI 代理的工作者：** 必需子技能：在当前隔离 worktree 内按 TDD 内联实现。步骤使用复选框（`- [ ]`）语法跟踪进度。

**目标：** 在第一支视频已提交的基础上，新增一支从简历/岗位上传到整轮复盘的 43 秒中文宣传视频。

**架构：** 复用 `tools/promo-video` 的 Remotion 依赖、视觉原语和程序化音频工具，新增独立时间线、九个场景与 `InterviewFlowPromo` 组合。场景只消费冻结的虚构演示数据，不导入业务运行时。

**技术栈：** TypeScript、React 19、Remotion 4、Node test runner、ffmpeg/ffprobe。

---

### 任务 1：锁定第二支视频时间线合同

**文件：**
- 创建：`tools/promo-video/tests/flowTimeline.test.ts`
- 创建：`tools/promo-video/src/flowTimeline.ts`

- [x] **步骤 1：编写失败测试**

测试 `FLOW_SHOTS` 包含 `flow-open/upload-materials/extract-structure/context-hub/live-stt/teleprompter/interview-finish/session-review/flow-outro` 九个镜头；相邻镜头首尾相接；总长 1290 帧；43 秒转换为 1290 帧。

- [x] **步骤 2：运行测试确认红灯**

运行：`pnpm --dir tools/promo-video exec tsx --test tests/flowTimeline.test.ts`
预期：FAIL，`src/flowTimeline.ts` 不存在。

- [x] **步骤 3：实现最小时间线模块**

导出 `FLOW_SHOTS` 和 `FLOW_TOTAL_FRAMES`，复用 `timeline.ts` 的 `FPS` 与 `frameAt`；镜头起点由持续帧数前缀和推导。

- [x] **步骤 4：重跑测试确认绿灯**

运行：`pnpm --dir tools/promo-video exec tsx --test tests/flowTimeline.test.ts`
预期：4 项断言通过，0 项失败。

### 任务 2：实现准备与上下文镜头

**文件：**
- 创建：`tools/promo-video/src/flowScenes/FlowOpenScene.tsx`
- 创建：`tools/promo-video/src/flowScenes/UploadMaterialsScene.tsx`
- 创建：`tools/promo-video/src/flowScenes/ExtractStructureScene.tsx`
- 创建：`tools/promo-video/src/flowScenes/ContextHubScene.tsx`

- [x] **步骤 1：实现流程开场**

绘制六节点细线流程与“从准备，到回答，再到复盘”，用字距展开和路径描画完成 3.2 秒开场。

- [x] **步骤 2：实现简历与岗位双上传**

两张文件卡从画外飞入独立槽位，文件名、大小与上传状态使用冻结虚构数据；落位后按钮切换为“已上传”。

- [x] **步骤 3：实现 AI 结构化提取**

从左右文档行中错峰抽出技能、经验、职责与考察重点标签，中心显示“AI 正在提取关键结构”并最终变为“结构化完成”。

- [x] **步骤 4：实现上下文与知识库汇流**

简历、岗位、`React 工程笔记` 和 `系统设计案例` 四源沿 SVG 路径进入中心上下文节点，落定后显示“搜索已启用”和“面试上下文已就绪”。

### 任务 3：实现实时面试与提词器镜头

**文件：**
- 创建：`tools/promo-video/src/flowScenes/LiveSttScene.tsx`
- 创建：`tools/promo-video/src/flowScenes/TeleprompterFlowScene.tsx`
- 创建：`tools/promo-video/src/flowScenes/InterviewFinishScene.tsx`

- [x] **步骤 1：实现实时 STT 镜头**

使用 64 根确定性声纹条呈现说话/停顿，按 2 帧一个汉字逐字形成“请讲讲你如何保证缓存与数据库的一致性？”，同时展示稳定、待确认和实时三层状态。

- [x] **步骤 2：实现上下文驱动提词器**

左侧显示问题和四条上下文证据汇入；右侧提词器按舒适行距展示摘要、三条关键点与解释，并在后半段缓慢上移模拟自动滚动。

- [x] **步骤 3：实现结束面试**

三张问题卡依次变为完成态，计时停在 `32:18`，结束按钮触发后界面有序收拢为“本轮证据已保存”。

### 任务 4：实现复盘与品牌收尾

**文件：**
- 创建：`tools/promo-video/src/flowScenes/SessionReviewScene.tsx`
- 创建：`tools/promo-video/src/flowScenes/FlowOutroScene.tsx`
- 创建：`tools/promo-video/src/InterviewFlowPromo.tsx`
- 修改：`tools/promo-video/src/Root.tsx`

- [x] **步骤 1：实现整轮复盘数据页**

总体分从 0 滚至 78；五维分数条依次增长；逐题趋势用 SVG path 描画；优势、缺口和优先复习卡按 bento 顺序点亮。

- [x] **步骤 2：实现六节点品牌收尾**

简历、岗位、知识库、STT、提词器和复盘六个标签从四周收拢，淡出后品牌符号与“从材料到复盘，一路有据可循”保持至少 30 帧。

- [x] **步骤 3：组装 `InterviewFlowPromo`**

主组合按 `FLOW_SHOTS` 注册九个场景，复用背景并装载独立 `flow-bed.wav`、`impact.wav` 与 `whoosh.wav`；所有声音使用显式帧号。

- [x] **步骤 4：注册第二个 Composition 并类型检查**

运行：`pnpm --dir tools/promo-video typecheck`
预期：退出码 0，无 TypeScript 错误。

### 任务 5：音频、渲染与交付门禁

**文件：**
- 修改：`tools/promo-video/scripts/generate-audio.mjs`
- 创建：`tools/promo-video/public/audio/flow-bed.wav`
- 创建：`tools/promo-video/out/interview-flow-promo-cn.mp4`
- 创建：`tools/promo-video/out/qa/interview-flow-contact-sheet.jpg`
- 创建：`tools/promo-video/out/qa/interview-flow-validation.txt`
- 修改：`tools/promo-video/README.md`

- [x] **步骤 1：生成 43 秒独立音床**

在现有低频拍点上加入低音量 6kHz 以上脉冲与完整首尾淡化，峰值限制在 0.42。

- [x] **步骤 2：渲染第二支 MP4**

运行：`pnpm --dir tools/promo-video remotion render src/index.ts InterviewFlowPromo out/interview-flow-promo-cn.mp4 --codec=h264 --audio-codec=aac --crf=17 --pixel-format=yuv420p`
预期：1290 帧全部渲染并编码完成。

- [x] **步骤 3：验证媒体规格与黑帧**

用工程自带 ffprobe 验证 H.264、1920×1080、30fps、AAC 48kHz 双声道、约 43 秒；用 blackdetect 验证不存在持续 0.25 秒以上黑帧。

- [x] **步骤 4：生成并检查 16 帧联系表**

使用工程自带 ffmpeg 以约 2.7 秒间隔抽帧并组成 4×4 联系表，检查上传、提取、知识库、STT、提词器、结束态、复盘数据与品牌收尾均可见且无裁切。

- [x] **步骤 5：运行最终新鲜门禁**

运行两个时间线测试、TypeScript 检查、媒体探测、截图素材搜索和业务目录 diff 检查；全部证据成立后才能交付第二支视频。
