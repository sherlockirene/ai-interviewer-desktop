# Product Journey 模板与第二支样片设计

## 目标

完成视频工厂 Milestone 3，并用新框架生成第二支可编译样片，证明框架不依赖
Journey 单片硬编码。全程保持首支视频黄金基线不变，不进行视觉验收或渲染。

## 方案选择

采用“通用引擎 + production 配置 + 兼容出口”：

- `templates/product-journey/` 提供 cursor、camera、scroll Cue 引擎和 DOM 测量舞台。
- `productions/s01e01-journey/` 保存 Journey 专属动作、镜头、滚动和状态导演。
- 原 `series/s01e01-journey` 导出保持兼容，现有合同无需迁移调用方。
- 不把设备、STT、AI 流式等业务状态塞进通用模板。

未采用“一次把全部导演字段塞进 Recipe”的大迁移，也未保留继承式单片舞台；前者
风险过大，后者无法证明模板复用。

## 通用接口

通用层只认识 `CursorCue`、`CameraCue`、`ScrollCue`、锚点选择器和帧号。
`ProductStage` 接收三个 cue resolver，负责 DOM 测量、滚动、相机变换、光标与点击
波纹。纯 Cue 计算不导入 React 或产品组件。

Journey 拆为四个专属 director：cursor、camera、scroll、state。兼容文件只转出口，
黄金基线继续锁定 2656 总帧、13 个镜头、20 个动作和 18 段字幕。

## 第二支样片

选题：`复习计划：从复盘结果到科学训练`。

理由：已有批准的 `review-plan.overview.v1` 正式 Story，页面包含最近结果、今日队列、
成长诊断和 FSRS 排期解释，能在不虚构 UI 的前提下形成完整的“结果 → 行动 → 依据”
叙事。

实现 `feature-demo` 模板和 `product/review-plan-overview-v1` Recipe。样片采用横版，
约 20–35 秒，四段产品镜头共用同一 Ready 状态，通过通用 camera/scroll Cue 依次
展示：最近结果、今日队列、成长诊断、科学排期，外加品牌开场与 CTA 收尾。

## 校验与完成标准

- 通用 Cue 引擎和舞台有 Node/源代码边界合同，Journey 原合同全部保持通过。
- 第二 Recipe 只能引用正式 Story、已注册模板和支持画幅。
- Production Registry 出现第二个唯一 ID、Composition ID 和输出文件。
- `pnpm video list`、`validate product/review-plan-overview-v1` 与 render argv 合同通过。
- 根 Video Story、promo 全部合同、两套 TypeScript、Biome 和 diff check 串行通过。
- 不运行 Remotion render/still，不打开或分析任何视觉产物。
