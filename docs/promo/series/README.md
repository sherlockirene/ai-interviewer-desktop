# 面试舱宣传片系列规范（S01）

Spotlight Dark 风格系列宣传片的命名规范、分工表与验收流程。所有分集在
`tools/promo-video/src/series/` 下制作，基于 [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)
skill（安装于 `~/.claude/skills/video-shotcraft`）的镜头卡、审美准则与授权音频。

## 风格定调：Spotlight Dark

- 深色底 `#09090b` + 紫色强调 `#8b5cf6` + 聚光辉光（`SpotlightStage`）。
- 真实产品组件直连渲染：Remotion 侧经 webpack 别名 `renderer/*`、`shared/*`
  直接 import 主项目组件 + storybook fixture，零截图、零虚构 UI。
- 相机语言：布局级 `zoom` 慢推近（保文字锐度），宁慢勿快。
- 音频：只用 skill 授权音频（`public/audio/bgm/`、`public/audio/sfx/`），
  合成音频路线已废弃（见 `scripts/generate-audio.mjs` 归档说明）。

## 命名规范

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 分集目录 | `src/series/s01eXX-<slug>/` | `s01e00-pilot/` |
| 合成 ID | `S01EXX-<Slug>`（PascalCase） | `S01E00-Pilot` |
| 成片产物 | `out/s01eXX-<slug>-cn.mp4` | `out/s01e00-pilot-cn.mp4` |
| QA 产物 | `out/qa/s01eXX/` | `out/qa/s01e00/` |
| 镜头文件 | `scenes/NN-<name>.tsx`（序号即镜头号） | `scenes/02-overview.tsx` |
| 规格文档 | `docs/promo/series/s01eXX-<slug>.md` | `s01e00-pilot.md` |

## 目录结构

```
tools/promo-video/src/series/
├── shared/                  # 系列级共享组件（样片验收后冻结为规范）
│   ├── determinism.ts       # 确定性垫片：冻结时钟 + reduced-motion shim
│   ├── theme.ts             # Spotlight Dark 主题令牌
│   ├── SpotlightStage.tsx   # 聚光舞台底座
│   ├── BrandOpen.tsx        # 品牌开场卡
│   ├── BrandOutro.tsx       # 统一 outro
│   └── AppWindowLive.tsx    # 2.5D 应用窗口（布局级 zoom 推近）
└── s01eXX-<slug>/
    ├── index.tsx            # 合成：镜头序列 + BGM + SFX 帧号表
    ├── timeline.ts          # 帧表（TDD：tests/sXXeXXTimeline.test.ts 先红后绿）
    └── scenes/NN-<name>.tsx # 逐镜头实现
```

## 分工表（每集固定流程）

| 阶段 | Agent 做 | 用户做 |
| --- | --- | --- |
| ① 大纲 | 起草镜头表 + 文案草稿写入分集规格文档 | 审文案、点名改镜头 |
| ② 时间线 | TDD 写帧表测试红→绿 | — |
| ③ 实现 | 场景组件 + 真实组件桥接 + 音频对拍 | — |
| ④ QA | 渲染成片 + contact sheet 到 `out/qa/` 自检审美准则 | 看成片，按镜头序号提修改 |
| ⑤ 验收 | 按反馈修改后更新规格文档状态 | 验收通过 → 下一集 |

修改意见格式：按 **镜头序号** 点名，如“镜头②推近再慢一点”“镜头③slogan 换成…”。

## 验收流程

1. Agent 渲染 `out/s01eXX-<slug>-cn.mp4` + `out/qa/s01eXX/contact-sheet.png`。
2. 用户试看成片与 contact sheet，按镜头序号反馈；无反馈即验收通过。
3. 验收通过后在分集规格文档标记状态为“已验收”，冻结该集。
4. s01e00 样片验收即冻结 `shared/` 模板为系列规范。

## BGM 候选（5 首，位于 `tools/promo-video/public/audio/bgm/`）

| 文件 | 风格 | 备注 |
| --- | --- | --- |
| `bgm-tech-house.mp3` | 科技感 house，强鼓点 | **当前默认（Agent 推荐）** |
| `house-vibez.mp3` | 轻快 house | 备选 |
| `cat-walk.mp3` | 律动感 | 备选 |
| `g-eazy-nba-type.mp3` | 嘻哈节拍 | 备选 |
| `tonight-hiphop.mp3` | 嘻哈慢拍 | 备选 |

试听后指定 1 首，Agent 会按 music-beat-sync 重新对拍转场。

## 分集大纲（e01–e06，样片验收后逐集制作）

| 集数 | 主题 | 核心真实模块 |
| --- | --- | --- |
| e01 | 复习计划：从面试到下一步 | `ReviewPlanOverview` 全景 |
| e02 | 实时面试舱：捕获与提示 | 面试进行时主界面 |
| e03 | 复盘回放：逐题精析 | replay/review 界面 |
| e04 | 强化练习：薄弱项击破 | 强化建议 + 复习队列 |
| e05 | 数据看板：成长曲线 | 图表与趋势组件 |
| e06 | 系列收官：完整工作流串联 | 多模块蒙太奇 |

（分集主题为草案，制作前逐集与用户确认镜头表。）

## 渲染命令

```bash
cd tools/promo-video
pnpm test                 # 帧表测试
pnpm typecheck
pnpm render:s01e00        # 成片 → out/s01e00-pilot-cn.mp4
pnpm still:s01e00         # 单帧抽样 → out/qa/s01e00/preview.png
```
