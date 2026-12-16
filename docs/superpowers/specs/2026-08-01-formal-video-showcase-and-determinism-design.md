# 正式产品视频展示策略与确定性设计

## 目标

宣传视频工程只保留正式 E01、E02，以及未来基于 `product-journey`
共享模板的视频。提取 E02 已验证的两类内容展示策略，固化全局渲染档位，
并建立不受输出分辨率与渲染并发影响的确定性边界。

本次不扩展为通用视频工厂，也不改变 E01/E02 的分镜内容和总帧数。

## 保留与删除边界

保留：

- E01、E02 的 series、production、正式 Video Story 与基线合同。
- `product-journey` 共享 Composition、舞台、导演 cue 与公共视觉组件。
- Production Registry、统一 CLI、Recipe 编译与格式映射。
- 公共音频、主题、节拍、运动曲线和确定性工具。

删除：

- S01E00 全部版本、旧 S01E01-Interview、Journey-X。
- `feature-demo`、旧 `scenes/`、`flowScenes/` 及孤立入口。
- 上述内容的注册项、package scripts、测试和文档说明。

删除后 Composition 清单只包含 E01、E02 各自声明的正式画幅。

## 两类公共展示策略

共享方向层提供两个纯配置构造器，输出已有 `CameraCue` 与 `ScrollCue`，
不增加新的舞台运行时：

### `scroll-tour`

用于超出视口的长内容。展示期间镜头保持固定 pose，内容按 selector 站点
分段滚动。配置包括起止帧、站点、停留比例、滚动对齐和进入/离开节奏。

### `camera-tour`

用于无需滚动的短内容。内容滚动位置保持固定，镜头使用统一 zoom、主容器
target 和多个 `panYTo` 站点巡览。配置包括起止帧、站点、停留比例、基础 pose
和镜头混合节奏。

E02 的总览长内容迁移到 `scroll-tour`，侧栏短内容迁移到 `camera-tour`。
迁移必须保持现有站点顺序、边界帧和最终 cue 行为。

## 全局渲染档位

统一 CLI 继续支持默认、`--draft`、`--hq` 三档，参数集中在 Render Profile
常量中。档位只能改变输出 scale、JPEG 质量、CRF、并发和输出文件名；不得改变：

- Composition ID 与画幅选择
- fps、总帧数和时间轴
- 产品状态、镜头、滚动、光标或字幕参数
- 传入 Composition 的内容参数

任何新增 Registry 项自动获得三档支持。`--draft` 与 `--hq` 保持互斥。

## 确定性边界

防抖能力归属 `ProductJourneyComposition`，自动覆盖 E01、E02 和未来共享模板：

- 所有画面状态只由 `frame`、`fps` 和静态配置推导。
- CSS animation 统一暂停，并以 `frame / fps` 固定相位。
- 产品内容范围内统一禁用 CSS transition。
- 字体和必要异步资源完成后才允许 Remotion 截帧。
- DOM 测量在 Composition 坐标系计算并固定数值精度，避免不同 scale
  造成亚像素漂移。
- 正式模板和正式 Video Story 禁止使用墙钟、普通随机数和定时器驱动画面；
  随机效果必须使用固定 seed。

并发只影响渲染速度，不得改变任意帧的输出状态。

## 测试与提交

严格串行、分阶段执行：

1. Registry 先锁定只剩 E01/E02，再清理历史内容并提交。
2. 为两类策略写失败合同，迁移 E02，验证 cue 等价后提交。
3. 固化 Render Profile，遍历所有 Production × Format 验证并提交。
4. 建立确定性门禁与资源等待，验证同帧、跨档位一致后提交。
5. 更新 README/Agents，运行全部 node 合同、TypeScript、Biome 和
   Composition 清单编译后提交。

不运行视频渲染、静帧、预览、程序窗口或任何视觉检查。
