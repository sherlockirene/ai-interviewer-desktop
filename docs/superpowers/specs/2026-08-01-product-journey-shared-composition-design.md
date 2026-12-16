# E01/E02 公共视频能力提取设计

## 目标

只整理正式 E01 与 E02 已经验证过的公共能力，减少重复代码，让品牌、舞台、字幕、
音频、画幅和镜头参数更容易统一修改。

本次是既有代码重构，不建设新的视频生产系统，不制作第三支视频，也不改变两支视频
现有的帧数、动作、字幕、镜头、滚动和视觉行为。

`s01e01-journey-x` 是实验变体，不纳入本轮迁移。

## 当前问题

E01 与 E02 的 series 入口重复实现了同一套结构：

- 8 拍品牌开场、产品演示段、8 拍品牌收尾；
- SpotlightStage、AppWindowLive 和固定产品窗口；
- 产品窗口适配、横竖屏布局和字幕安全区；
- BGM 对拍、淡入淡出、幕转场与点击音效；
- 字幕逐段淡入、停留和淡出；
- Remotion 环境初始化和产品根容器。

与此同时，每支视频真正不同的部分——beats、actions、camera、scroll、state、copy、
产品 Story——应该继续保留在各自目录中，便于直接调整镜头语言。

## 共享 Composition 壳

新增 `templates/product-journey/ProductJourneyComposition.tsx`，只负责三幕结构和公共
渲染能力。

它接收：

- 已计算好的 open、demo、outro 帧区间；
- fps、总帧数和点击音效帧；
- 品牌开场与收尾文案；
- 产品窗口标题、尺寸和舞台布局；
- 字幕帧表；
- 由剧集提供的产品内容组件；该组件只渲染 ProductStage 与 Video Story 内容，
  不再重复 SpotlightStage、AppWindowLive、字幕或音频。

它统一渲染：

- BrandOpen / BrandOutro；
- SpotlightStage / AppWindowLive；
- 字幕样式与透明度节奏；
- BGM、转场音效和点击音效；
- landscape/vertical 的字幕安全区与舞台缩放。

共享壳不读取具体 Story 状态，不生成 camera、cursor 或 scroll cue，也不包含 E01/E02
选择器。

共享壳通过明确 props 接线，不使用全局注册或隐式上下文：

```text
ProductJourneyComposition
  timing + presentation + captions + clickFrames
  renderProduct({frame, window, layout, format})
```

`renderProduct` 返回剧集专属的 ProductStage/Video Story 子树；共享壳拥有产品窗框和
视频舞台，职责边界保持单向。

## 每支视频保留的内容

E01 与 E02 继续分别拥有：

- Recipe 与 Timeline；
- beats、actions 和状态切换；
- camera、cursor、scroll、entrance 和其他帧驱动状态；
- Video Story 组件与 fixture；
- FIT_CSS、断点锁定清单和产品专属 beforeMeasure；
- SCRIPT.md 与黄金基线；
- 品牌文案和字幕文本。

两支视频的 `index.tsx` 只负责组装这些专属配置，并把产品演示组件交给共享壳。

## ProductStage 内部拆分

`ProductStage.tsx` 保持现有 props 和行为，不引入新的上层协议。内部按职责拆分：

```text
templates/product-journey/
  ProductStage.tsx             公共组件入口与 JSX
  stageDom.ts                  锚点、滚动目标和滚动祖先查询
  stageMeasurement.ts          DOM 坐标、pose 中心和测量缓存
  stageScroll.ts               reveal/inner/tour cue 的 DOM 消费
  stageGeometry.ts             继续保存纯数学函数
```

拆分后 `ProductStage.tsx` 仍接收 `ProductStageDirection`，E01/E02 的 JourneyStage /
ReviewPlanStage 适配器无需改变调用方式。

## 参数集中

新增 `productJourneyPresentation.ts` 保存两支正式视频共用且需要统一调整的参数：

- 产品窗口宽高与标题栏高度；
- 品牌开场/收尾拍数；
- 字幕字号、padding、淡入/淡出帧；
- BGM、转场、点击音效路径与音量上限；
- 默认 caption band、margin 和舞台背景参数。

画幅相关值继续由 `stageLayout.ts` 负责；速度曲线继续只来自 `series/shared/motion.ts`。
不得再建立第二套布局或缓动事实源。

剧集允许显式覆盖少量参数，例如 E02 的 60fps 缩放、竖屏 camera zoom boost 和断点
锁定；覆盖必须在对应 series 入口可见，不能藏进共享壳。

## 迁移方式

按低风险顺序迁移：

1. 用源代码边界合同冻结共享壳不得含 E01/E02 产品知识。
2. 提取字幕、音频、三幕和窗口布局配置，并先迁移 E01。
3. 运行 E01 金表、导演、时间轴和 TypeScript 回归。
4. 再迁移 E02，保留其竖屏、断点锁定和 frame-synced CSS 特例。
5. 拆分 ProductStage 内部文件，公共 API 保持不变。
6. 清理 README、Agents 和注释中的 30/60fps、九态/十二场等口径漂移。

不同时重写 E01 与 E02；每次只迁移一支并独立提交。

## 测试与完成标准

严格串行 TDD，不运行或查看视觉产物：

- 新增共享 Composition 壳的结构与参数合同；
- E01/E02 黄金帧表、动作、字幕、camera、scroll 合同保持绿色；
- Registry id、Composition id、totalFrames 和输出路径不变；
- landscape/vertical Composition 派生不变；
- promo 全部 Node 测试显式 `--test-concurrency=1`；
- TypeScript、Biome 与 diff check 串行通过；
- 最后只运行 `remotion compositions` 验证代码可编译，不渲染视频。

完成后，E01/E02 的 series 入口应主要剩下产品 Story 接线与专属配置；修改品牌头尾、
字幕样式、音量、窗口尺寸和通用舞台参数时，只需要改共享模块。

## 明确不做

- Production Spec、doctor、脚手架或自动 catalog；
- Manifest 锚点协议升级；
- SCRIPT 自动生成；
- Registry 架构重写；
- AI 选题、文案或自动发布；
- 第三支视频；
- `s01e01-journey-x` 整理；
- 改变两支正式视频的镜头语言与视觉参数。
