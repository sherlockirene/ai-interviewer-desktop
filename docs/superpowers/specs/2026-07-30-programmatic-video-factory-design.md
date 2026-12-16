# 程序化产品视频工厂架构设计

## 1. 目标与原则

将 Electron、React、Storybook、Remotion 与镜头语言体系串成可持续扩展的内容
生产流水线，每周稳定产出官网宣传片、功能介绍、更新日志、教学视频、Shorts
和广告素材。

核心原则：

- 视频必须使用真实产品组件和经过批准的确定性状态，不使用截图或虚构 UI。
- Storybook 是产品画面资产来源，Recipe 是正式生产控制源。
- AI 可以发现选题并草拟 Recipe，但不能绕过 Registry、校验和人工审核。
- 内容、模板、格式和渲染运行时分离，禁止为每支视频复制一套 Composition。
- `s01e01-journey` 作为第一版黄金基线，迁移不得改变既有帧级行为。

## 2. 总体架构

```text
Git / Changelog ──→ Change Collector ──→ AI Recipe Draft
                                              ↓
Product UI ──→ Video Story Registry ──→ Approved Recipe
                                              ↓
                                 Recipe Compiler / Timeline IR
                                              ↓
                          Template + Brand + Format Adapter
                                              ↓
                              Remotion Render + Technical QA
                                              ↓
                                Versioned Publishing Package
```

职责边界：

- Video Story：声明可用于正式视频的稳定产品状态。
- Recipe：声明一支视频讲什么、镜头顺序、文案、节拍和输出格式。
- Template：声明某类视频如何表达，只接受有限的镜头类型。
- Factory：负责注册、校验、编译、时间轴、渲染和产物信息。
- Brand：统一主题、字体、文案规范、音频和运动语义。
- Publisher Adapter：只负责交付，不影响视频生产结果。

## 3. 专用 Video Story 资产层

正式视频基线集中存放，禁止与普通测试、实验、Smoke 和历史 Story 混用：

```text
src/renderer/videoStories/
├── contracts/
│   └── VideoStory.ts
├── interview/
│   └── journey-v1/
│       ├── JourneyBaseline.tsx
│       ├── journeyBaseline.fixture.ts
│       ├── journeyBaseline.stories.tsx
│       └── index.ts
├── review-plan/
├── settings/
└── registry.ts
```

每个注册项必须包含稳定 `storyId`、版本、组件、可用 `stateId`、fixture 构造器、
推荐画布和支持能力。升级产生显式新版本，旧版本保留到引用它的成片退役。

约束：

- `tools/promo-video` 只能从 `renderer/videoStories` 公共入口导入产品画面。
- 禁止直接导入任意普通 `__storybooks__`。
- fixture 禁止网络、IPC、随机数和动态时间，敏感数据不得进入视频资产。
- 普通 Storybook 可以展示 Video Story，Video Story 不依赖普通测试 Story。
- `pnpm storybook:video` 只加载该目录；`pnpm test:video-stories` 验证注册表。

自动化守卫覆盖导入路径、ID/版本唯一性、状态完整性和确定性。

## 4. Recipe 与标准时间轴

第一阶段使用 TypeScript Recipe 和 Zod 校验，不提前设计 YAML/JSON DSL。

```ts
defineVideoRecipe({
  id: 'product/journey-v1',
  template: 'product-journey',
  locale: 'zh-CN',
  formats: ['landscape'],
  scenes: [
    {
      type: 'product-state',
      storyId: 'interview.journey.v1',
      stateId: 'resume-ready',
      beats: 10,
      camera: { anchor: 'resume-card', zoom: 1.6 },
      caption: '解析简历，提取经历、技能与项目要点',
    },
  ],
});
```

Compiler 将 Recipe 转换为与 React 无关的 Timeline IR。IR 包含连续镜头区间、
产品状态引用、镜头 Cue、光标动作、字幕、音频事件、转场和格式安全区。Template
消费 IR，Remotion Composition 不直接解释业务 Recipe。

Registry 自动注册 Composition；新增成片不再修改 `Root.tsx` 或为每支视频增加
`package.json` 命令。统一命令形态：

```bash
pnpm video list
pnpm video validate product/journey-v1
pnpm video render product/journey-v1 --format landscape
```

## 5. 工厂目录

迁移期间保留 `tools/promo-video` 路径，避免无价值的整体重命名：

```text
tools/promo-video/src/
├── factory/
│   ├── contracts/
│   ├── registry/
│   ├── compiler/
│   ├── runtime/
│   └── validation/
├── brand/
├── templates/
│   ├── product-journey/
│   ├── feature-demo/
│   ├── release-notes/
│   ├── tutorial/
│   └── short-campaign/
├── productions/
│   └── s01e01-journey/
├── series/        # 当前基线，迁移期间保留
└── legacy/        # 不再演进但仍需渲染的历史作品
```

共享镜头原语包括品牌开场、产品状态、产品状态切换、光标操作、功能标注、步骤
说明、前后对比、指标证据、更新项、结果总结和 CTA。模板只能组合其允许的原语，
不建设万能模板。

## 6. 模板与格式

| 模板 | 时长 | 结构 | 产物 |
| --- | ---: | --- | --- |
| `product-journey` | 45–90 秒 | 品牌、完整流程、价值总结 | 首发宣传片、产品介绍 |
| `feature-demo` | 20–45 秒 | 问题、操作、结果 | 功能介绍、官网功能区 |
| `release-notes` | 30–60 秒 | 版本变化、产品证据、升级提示 | 更新日志 |
| `tutorial` | 60–180 秒 | 目标、步骤、结果检查 | 教学和帮助中心 |
| `short-campaign` | 10–35 秒 | Hook、单一价值、证据、CTA | Shorts、广告变体 |

格式与叙事分离，首批支持 `landscape`，随后增加 `vertical`、`square` 和静音可
循环 `hero`。禁止机械裁剪；镜头必须声明格式支持和安全区，不兼容时校验失败并
要求提供 format override。

运动曲线仍统一由 cursor、camera、scroll 三类公共函数提供。模板只能选择
`calm`、`standard`、`punchy` 等语义节奏档位，不得创建私有缓动函数。

## 7. 每周生产流程

1. Change Collector 读取上个版本以来的 commits、PR 标签、changelog、Video Story
   变化和人工重点。
2. AI 只能基于白名单 Story、模板、品牌词库和真实 ChangeSet 草拟候选 Recipe。
3. 人工审核选题、模板、镜头顺序、文案、格式和生产许可。
4. 静态校验 Recipe Schema、Story 引用、锚点、时间轴、字幕阅读速度、格式安全区
   和 fixture 确定性。
5. CI 编译并渲染批准的 Recipe，检查 bundle、时长、fps、编码、音轨、黑帧、
   冻结帧、异常静音和空文件。
6. 用户查看成片确认视觉质量；机器检查不能替代视觉验收。
7. 生成版本化发布包，MVP 不自动发布到外部平台。

发布包至少包含视频、字幕、发布文案、QA 报告、Recipe 快照和 provenance。
provenance 记录产品 commit、Story ID/版本/fixture hash、Recipe、模板、品牌包、
Remotion 版本、渲染参数和产物 checksum。

## 8. 迁移里程碑

### Milestone 0：冻结黄金基线

记录 `s01e01-journey` 总帧数、动作帧、字幕边界、品牌文案、Story 状态、产品
commit、fixture hash 和依赖版本。后续迁移必须通过基线合同。

### Milestone 1：Video Story 隔离层

建立集中式目录、Registry、版本和确定性合同、导入守卫及独立 Storybook 命令；
迁移 Journey 所需组件包装、状态和 fixture。

### Milestone 2：Recipe 与 Compiler 骨架

建立 Schema、Registry、Timeline IR、统一 CLI 和自动 Composition 注册；用适配层
将 Journey 变为第一份 Recipe，同时保留旧命令兼容。

### Milestone 3：抽取 `product-journey` 模板

按 cursor、camera、scroll、state director 拆分 `journeyDirection.ts`；按 DOM
测量、Cue 应用和视觉层拆分 `JourneyStage.tsx`。模板仅暴露标准 Cue 与入口。

### Milestone 4：第二模板与多格式

实现 `feature-demo`，用一个小功能证明新增视频只需 Video Story 与 Recipe，并让
同一 Recipe 生成横版和官网 Hero。

### Milestone 5：每周更新流水线

接入 Change Collector、AI Recipe 草拟、人工审核、CI 发布包和归档；稳定后再开发
Publisher Adapter。

## 9. 第一阶段范围与验收

第一阶段只完成 Milestone 0–2：

- 视频只能引用专用 `videoStories`，错误目录导入由测试阻止。
- Story、状态、Recipe 和输出 ID 均可注册、查询和验证。
- 新增视频不修改 `Root.tsx` 和 `package.json`。
- `s01e01-journey` 的总帧、动作、字幕和文案合同保持不变。
- 一条统一命令可以列出、校验并渲染任意已注册 Recipe。
- 不实现 AI 自动选题、外部平台自动发布、全部模板和全部画幅。

第一阶段完成后，项目应形成稳定的视频构建内核；后续模板、格式和自动化均通过
注册协议扩展，而不是继续增加单片专用代码。
