# 中文复习计划宣传视频实现计划

> **面向 AI 代理的工作者：** 步骤使用复选框（`- [ ]`）语法跟踪进度，在当前隔离 worktree 内内联执行。

**目标：** 产出一支无截图、不修改业务逻辑、可直接播放的中文产品宣传 MP4。

**架构：** `tools/promo-video` 是独立 Remotion 工程。镜头只消费本地时间线与虚构演示数据，通过 React/CSS/SVG 生成界面，运行时不连接 Electron、IPC 或业务存储。

**技术栈：** TypeScript、React 19、Remotion 4、Node test runner、ffmpeg/ffprobe。

---

### 任务 1：锁定时间线合同

**文件：**
- 创建：`tools/promo-video/tests/timeline.test.ts`
- 创建：`tools/promo-video/src/timeline.ts`
- 创建：`tools/promo-video/package.json`

- [x] **步骤 1：编写失败测试**

测试八个镜头按顺序相连，首帧为 0，相邻镜头无重叠也无空洞，总帧数为 1065。

- [x] **步骤 2：运行测试确认因模块缺失而失败**

运行：`pnpm exec tsx --test tools/promo-video/tests/timeline.test.ts`
预期：FAIL，报错找不到 `src/timeline.ts`。

- [x] **步骤 3：实现最小时间线**

导出 `FPS`、`SHOTS`、`TOTAL_FRAMES` 和 `frameAt(seconds)`，所有镜头起点由前缀和推导，避免两份时间真相。

- [x] **步骤 4：重跑测试确认通过**

运行：`pnpm exec tsx --test tools/promo-video/tests/timeline.test.ts`
预期：PASS，4 项时间线断言全部通过。

### 任务 2：建立可渲染组合

**文件：**
- 创建：`tools/promo-video/src/index.ts`
- 创建：`tools/promo-video/src/Root.tsx`
- 创建：`tools/promo-video/src/PromoVideo.tsx`
- 创建：`tools/promo-video/src/styles.css`
- 创建：`tools/promo-video/remotion.config.ts`
- 创建：`tools/promo-video/tsconfig.json`

- [x] **步骤 1：注册 `ReviewPlanPromo` 组合**

组合固定为 1920×1080、30fps、1065 帧，长度只从 `TOTAL_FRAMES` 读取。

- [x] **步骤 2：实现全片公共视觉原语**

实现背景纹理、应用窗口、徽章、紧凑按钮、进度条、评分胶囊和逐字标题；颜色仅使用设计 spec 中的 tokens。

- [x] **步骤 3：完成八个镜头并通过 `Sequence` 组装**

每个镜头只接收局部帧数，使用 `interpolate`、`spring` 和 SVG path 动画；所有演示文案使用 spec 中已冻结的中文内容。

- [x] **步骤 4：运行类型检查**

运行：`pnpm --dir tools/promo-video typecheck`
预期：退出码 0，无 TypeScript 错误。

### 任务 3：声音与渲染

**文件：**
- 创建：`tools/promo-video/scripts/generate-audio.mjs`
- 创建：`tools/promo-video/public/audio/bed.wav`
- 创建：`tools/promo-video/out/review-plan-promo-cn.mp4`

- [x] **步骤 1：程序生成可循环音床**

使用 ffmpeg `lavfi` 合成 35.5 秒的低频拍点、轻微高频和 pad，峰值保持在 -6dB 以下。

- [x] **步骤 2：将音床与声效提示加入组合**

用 Remotion `Audio` 引入音床，转场与落位音效由同一个生成脚本输出，并以显式帧号的 `Sequence` 定位。

- [x] **步骤 3：渲染完整 MP4**

运行：`pnpm --dir tools/promo-video render`
预期：生成 `out/review-plan-promo-cn.mp4`，Remotion 退出码 0。

### 任务 4：终检与交付

**文件：**
- 创建：`tools/promo-video/out/qa/contact-sheet.jpg`
- 创建：`tools/promo-video/out/qa/validation.txt`

- [x] **步骤 1：验证容器、视频流和音频流**

运行：`ffprobe -v error -show_entries format=duration:stream=codec_name,codec_type,width,height,r_frame_rate -of default=nw=1 tools/promo-video/out/review-plan-promo-cn.mp4`
预期：H.264 1920×1080 30fps 视频，AAC 音频，时长约 35.5 秒。

- [x] **步骤 2：抽帧制作 contact sheet 并视觉检查**

运行：`ffmpeg -i tools/promo-video/out/review-plan-promo-cn.mp4 -vf "fps=1/2.5,scale=480:-1,tile=4x4" -frames:v 1 tools/promo-video/out/qa/contact-sheet.jpg`
预期：16 张代表帧无黑帧、文字截断、界面越界或意外截图素材。

- [x] **步骤 3：重跑全部新鲜验证**

运行：`pnpm exec tsx --test tools/promo-video/tests/timeline.test.ts && pnpm --dir tools/promo-video typecheck && ffprobe ...`
预期：测试、类型检查和媒体规格全部通过。
