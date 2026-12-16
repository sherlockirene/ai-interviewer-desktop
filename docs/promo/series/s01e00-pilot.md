# s01e00-pilot 风格样片规格

- **状态**：待用户验收（成片与 QA 产物已输出）
- **规格**：1920×1080 @ 30fps，450 帧（15.0s），H.264 + AAC
- **产物**：`tools/promo-video/out/s01e00-pilot-cn.mp4`、`out/qa/s01e00/contact-sheet.png`

## 镜头表

| 镜头 | 帧区间 | 时长 | 内容 | 实现文件 |
| --- | --- | --- | --- | --- |
| ① open | 0–95 | 3.2s | 品牌开场卡：面试舱字标聚光亮相 + 集数标签 | `scenes/01-open.tsx` |
| ② overview | 96–331 | 7.9s | 真实 `ReviewPlanOverview`（ready fixture）2.5D 窗口慢推近 1.0→1.12，内容缓慢下移，底部字幕渐显 | `scenes/02-overview.tsx` |
| ③ outro | 332–449 | 3.9s | slogan + 面试舱字标 + 系列注记，结尾静置 | `scenes/03-outro.tsx` |

## 文案（占位草稿，可点名修改）

| 位置 | 当前文案 |
| --- | --- |
| 镜头① 副标 | 真实界面 · 系列实录 · S01E00 · 风格样片 |
| 镜头② 窗口标题 | 面试舱 · 复习计划 |
| 镜头② 字幕 | 复习计划，一眼看清下一步 |
| 镜头③ slogan | 把每一次面试，变成下一次的底气 |
| 镜头③ 注记 | 面试舱产品实录 · S01 系列 |

## 音频对拍（house-vibez，BPM 122.00，t0=7.94s，最小二乘网格残差 ±14ms）

| 轨道 | 素材 | 入点 | 说明 |
| --- | --- | --- | --- |
| BGM | `house-vibez.mp3` | 0f，trimBefore=142（0.6s 淡入 / 1.6s 淡出） | 用户选定；裁 intro 使拍 0 落在转场①（f96），转场②钉第 16 拍（f332） |
| SFX | `impact-transition.mp3` | 12f | 品牌字标落定 |
| SFX | `air-woosh-deep.mp3` | 87f | 转场①：woosh 提前 9 帧起，重音压 f96（拍 0） |
| SFX | `light-sweep-magic.mp3` | 323f | 转场②：提前 9 帧起，重音压 f332（第 16 拍） |

节拍分析脚本：`tools/promo-video/scripts/analyze-beats.py`（librosa 最小二乘网格拟合）。

## 编排变体（自动镜头编排，均以 122 BPM 节拍网格驱动）

三个变体共用素材与位姿校准值，供风格挑选；引擎为 `series/shared/beatGrid.ts`
（`orchestrateShots` 按拍生成无缝镜头表，切点全部落拍）。

| 变体 | 合成 ID / 产物 | 时长 | 编排风格 |
| --- | --- | --- | --- |
| A · 节拍快切 | `S01E00-A-BeatCut` → `out/s01e00-a-beatcut.mp4` | 708f（23.6s） | 每 8 拍硬切一镜：开场 → 广角 → 评分/排期/强化特写 → outro，每个切拍钉一枚冲击 SFX，辉光随拍脉冲 |
| B · 长镜蒙太奇 | `S01E00-B-LongTake` → `out/s01e00-b-longtake.mp4` | 708f（23.6s） | 一颗连续镜头贯穿：相机沿 b0/8/16/24/32/40/48 关键帧推扫三个模块，品牌卡与 outro 叠化进出，只用软 woosh 转场 |
| C · 现版增强 | `S01E00-C-Enhanced` → `out/s01e00-c-enhanced.mp4` | 450f（15.0s） | 保持三幕结构，镜头②内 b4/b8/b12 处 8 帧快弹跳切三个模块特写，字幕随焦点切换 |

焦点位姿校准（静帧反推，2026-07-27）：评分区 (220, -40~-60) zoom1.75–1.85、
排期区 (0, -372~-382) zoom1.6–1.7、强化区 (-225~-245, -400~-420) zoom1.75–1.85。

渲染命令：`pnpm render:s01e00-a` / `render:s01e00-b` / `render:s01e00-c`（纯本地，零 token）。

## 确定性保障

- `series/shared/determinism.ts`：Date.now 冻结为 2026-02-10 09:30 (+08:00)、
  matchMedia 声明 reduced-motion（ECharts 关闭动画）。
- fixture：`reviewPlanOverviewReadyFixture`（storybook ready 态），无 IPC/store 依赖。

## 验收记录

| 日期 | 反馈 | 处理 |
| --- | --- | --- |
| — | 待用户验收 | — |
