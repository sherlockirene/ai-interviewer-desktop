# 复习与回放文案国际化设计

## 目标

让复习计划、回放复盘和复盘洞察的用户可见文案都经过已有的 i18next 资源层解析，英文环境不再回退到中文硬编码；同时保留领域模型的语义值，避免把语言文本作为状态判断依据。

## 设计

### 资源边界

新增独立的 `reviewPlan` namespace，放置复习计划界面及其展示模型需要的文案；回放复盘和复盘洞察继续归入已有的 `interview` namespace。两种语言的资源必须保持相同的叶子键集合，`src/i18n/resources.ts` 显式注册新 namespace。

### 文案访问

UI 常量使用 `createI18nTextProxy`，使已有的组件结构和插值参数保持不变；需要在纯展示 mapper 中产生文案的地方，改为返回语义值或使用同一 namespace 的翻译代理，不再用中文字符串比较状态。日期、数字、单位和相对时间通过 `Intl` 或 i18next 插值格式化，语言从当前 i18n 实例读取。

### 兼容与错误路径

补齐当前 `replayReview` 已被运行时使用但资源缺失的 `errorCode` 和 `retrySessionNarrative`；补齐或删除未使用的 `replayDetail.coverage` 死键，避免代理 fallback 暗中掩盖缺失翻译。默认语言仍为 `zh-CN`，资源缺失时保留开发期 missing-key 告警。

### 验证

增加资源键集合平等测试和代理覆盖测试；扩展静态扫描，使其识别 `createI18nTextProxy`、展示映射表及复习功能目录中的 JSX 表达式。运行复习相关 Vitest、i18n 结构测试、TypeScript 检查和结构扫描，记录剩余仅限测试 fixture/领域数据的字符串。

## 遗留文案清理设计

### 范围

第二阶段处理扫描器登记的 29 个复习计划生产文件，共 398 条历史硬编码字符串。验收标准是这些文件全部移出 `KNOWN_VIOLATIONS`，`check-hardcoded-strings` 不再输出遗留项；技术标识、CSS class、测试 fixture 和非用户可见的领域值继续由现有排除规则处理。

### 分层方案

- 模型和 mapper 使用 `reviewPlanModelText('legacy.<module>.<key>', fallback, params)`；返回文案的状态分支继续由语义枚举驱动，日期、时间、数字和单位使用现有 `formatReviewPlan*` 或 i18next 插值。
- UI 使用 `createI18nTextProxy('reviewPlan', 'ui.legacy.<module>', fallbackObject)`；动态 `aria-label`、错误提示和带插值的短句使用 `translateI18nText`，不在 JSX 中直接拼接中文。
- 英文和简体中文资源在 `model.legacy`、`ui.legacy` 下按模块组织，保持叶子键集合一致；已有 `model`、`ui` 公共键不重复定义。

### 批次和依赖

先处理模型展示层，再处理方向/生成/调整页面，最后处理成长、练习和工作区。每批先从静态扫描白名单移除目标文件并运行红灯，再迁移代码和资源；这样每个批次都有明确的文件级完成信号，不会用扩大白名单掩盖遗漏。

### 兼容性

不改变业务状态、队列排序、训练阶段门控或操作路由。保留现有 fallback 文案作为开发期缺失资源保护，但所有生产 fallback 都必须同时在 `en` 和 `zh-CN` 资源中有对应叶子键；模块级文案常量不得在模块初始化时读取固定语言，必须在调用或渲染时解析当前语言。
