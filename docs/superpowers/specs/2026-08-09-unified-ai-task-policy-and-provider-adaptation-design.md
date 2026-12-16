# AI 任务策略与 Provider 适配统一设计

**日期：** 2026-08-09

**状态：** 待用户确认

**关联设计：**

- [统一请求主干收口设计](./2026-04-09-unified-ai-request-mainline-convergence-design.md)
- [AI 请求统一化补充设计](./2026-04-05-ai-request-unification-supplement-design.md)
- [双音频双模式架构设计](./2026-07-02-dual-audio-dual-mode-design.md)

## 背景

程序已经有统一 AI 请求主干、`AiTaskSpec`、`AiTaskType`、公共结构化解析、
Provider Adapter、任务模型覆盖和请求资源策略。当前缺口不是缺少一套新架构，
而是现有能力尚未完整收口：

- 整轮复盘和复习计划把上下文窗口硬编码为 `8192`。
- 只有 Ollama 会把通用窗口需求翻译为 `options.num_ctx`。
- 只有整轮复盘和复习计划真正向 Provider 传递完整 JSON Schema。
- 单卡复盘等任务虽然有公共结构化解析，但 Provider 只收到“请返回 JSON”的约束。
- OpenAI 兼容、阿里云和 Claude 对结构化输出与资源参数的处理不一致。
- 当前模型能力数据没有上下文窗口、最大输出量和结构化输出等级，无法可靠校验用户设置。

这会造成两个问题：任务层出现 Provider 细节，且同一个任务切换 Provider 或模型后，
原来的参数不一定仍然正确。

## 目标

- 业务任务只表达“需要什么”，不出现 `num_ctx`、`response_format` 等 Provider 参数。
- Provider Adapter 只负责把通用语义翻译为供应商协议，不复制业务 Schema 和解析逻辑。
- 除实时 AI 回答外，其余九类任务都支持按当前 Provider、模型和任务配置上下文预算。
- 所有需要结构化结果的非实时任务都声明完整 JSON Schema。
- 保留现有公共解析、畸形恢复和业务校验，Schema 约束失败时仍能尽量恢复有效数据。
- 不把 `8192` 或任意固定值当成跨模型标准。

## 非目标

- 不新增第二套 AI 请求入口、生命周期或 Provider 实现。
- 不重写 Prompt 内容和复盘、评分、计划的业务数据结构。
- 不改变实时 STT、AI 问答并发或流式展示逻辑。
- 不把不支持运行时窗口配置的远程 Provider 伪装成支持。
- 本阶段不依靠额外 AI 请求压缩上下文。

## 核心原则

系统只维护一套通用表达：

```text
AiTaskSpec
  → 任务与模型策略解析
  → 上下文选择和输入预算
  → Provider 能力协商
  → Provider Adapter 翻译
  → Provider 请求
  → 公共结构化解析与业务校验
```

职责边界如下：

| 层级 | 负责 | 不负责 |
| --- | --- | --- |
| TaskSpec | Prompt、业务输入、输出 Schema、任务默认策略 | Provider 参数 |
| 策略解析层 | 合并用户设置、模型能力和任务默认值 | 发送网络请求 |
| 上下文预算层 | 估算 token、执行 TaskSpec 给出的选择策略 | 判断某类业务数据是否重要 |
| Provider Adapter | 翻译 Schema、窗口、推理等通用语义 | 定义业务字段 |
| 公共解析层 | JSON 提取、畸形恢复、宽松校验 | Provider 路由 |
| 业务解释器 | 领域默认值、完整度、可用性判断 | 修复供应商协议 |

## 两类“上下文数量”必须分开

### 应用侧输入预算

`inputBudgetTokens` 表示程序最多选择多少输入内容发送给模型。它对所有 Provider 有效，
用于控制简历、岗位、卡片证据、历史评价和聚合结果的数量，直接解决上下文膨胀问题。

### 模型执行窗口

`contextWindowTokens` 表示模型一次请求可容纳的输入与输出总窗口：

- Ollama 支持运行时配置时，由 Adapter 翻译为 `options.num_ctx`。
- 远程模型窗口固定时，只用于预算校验，不向 Provider 发送不存在的参数。
- 输入预算不得超过“模型窗口减去预留输出空间”。

因此，用户配置的是通用预算，不是直接填写某个 Provider 的参数。

## 通用策略结构

以下是对现有 `AiRequestResourcePolicy` 和模型能力数据的扩展方向，
不是另建一套平行请求结构。

```ts
type AiTaskLatencyClass =
  | 'realtime'
  | 'interactive'
  | 'background';

type AiRequestResourcePolicy = {
  /** 应用侧允许发送给模型的最大输入 token 数。 */
  inputBudgetTokens?: number;
  /** 任务期望使用的模型总上下文窗口；仅由支持的适配器翻译。 */
  contextWindowTokens?: number;
  /** 为模型输出预留的 token 数，防止输入占满整个窗口。 */
  reservedOutputTokens?: number;
  /** 任务对延迟的要求，用于选择默认预算而不是决定业务流程。 */
  latencyClass?: AiTaskLatencyClass;
};

type AiStructuredOutputLevel =
  | 'json_schema'
  | 'json_object'
  | 'prompt_only';

type AuthModelCapability = {
  /** 模型接受的输入类型。 */
  inputModalities: Array<'text' | 'image'>;
  /** 模型声明的总上下文窗口；未知时不虚构默认上限。 */
  contextWindowTokens?: number;
  /** 模型允许或建议的最大输出 token 数。 */
  maxOutputTokens?: number;
  /** Provider 和模型支持的结构化输出等级。 */
  structuredOutput?: AiStructuredOutputLevel;
  /** 是否允许请求在运行时调整模型上下文窗口。 */
  runtimeContextWindowConfigurable?: boolean;
  /** 模型的推理能力。 */
  reasoning?: {
    /** 是否支持推理模式。 */
    supported: boolean;
    /** 未单独设置时是否默认开启。 */
    defaultEnabled?: boolean;
  };
};
```

关键数据仍沿用现有 `AiQuestionInput.outputJsonSchema`、
`AiQuestionInput.resourcePolicy` 和 `AiRequestMeta.taskType` 跨层传递。

## 安全扩展现有可插拔 Provider

本设计不修改 `AiProvider.generateAnswer` 的核心接口，也不在公共请求链增加
`providerId` 分支。只扩展现有 Provider Manifest 和 `ProviderCapabilityPlan`：

```ts
type ProviderRequestCapability = {
  /** Provider 默认支持的结构化输出等级。 */
  structuredOutput?: AiStructuredOutputLevel;
  /** Provider 是否允许请求在运行时调整上下文窗口。 */
  runtimeContextWindowConfigurable?: boolean;
};
```

扩展遵循以下兼容规则：

- 新能力字段全部可选，旧 Manifest 不需要同步修改才能继续运行。
- 未声明新字段但已有 `prefersJsonObjectResponse: true` 时兼容解析为 `json_object`；两者都未声明时
  才按 `prompt_only` 处理。未声明运行时窗口能力时按不可配置处理。
- `ProviderCapabilityPlanner` 继续作为唯一能力解析入口，合并 Manifest 默认能力和模型级能力。
- Adapter 只读取解析后的能力计划并翻译协议，不重新判断业务任务。
- 核心请求层不允许出现 `if (providerId === ...)`；新增 Provider 仍通过 Manifest、注册表和 Adapter 接入。
- 自动注册、control-plane、计费、取消、超时和现有 Provider 生命周期保持不变。

## 上下文选择规则

不同任务的数据语义不同，公共层不能规定简历、岗位、聚合结果、当前回答或历史记录中
哪一类必须保留。选择权归具体 TaskSpec：

- TaskSpec 声明本任务接受哪些输入。
- TaskSpec 决定本任务内部的保留顺序、聚合方式、原子数据和可裁剪边界。
- 公共预算层只提供 token 估算和预算内选取工具，并执行任务给出的规则。
- 公共预算层不得直接截断最终 JSON，也不得改变任务输入的业务含义。

公共层只提供无业务语义的复用工具：

```ts
type AiContextBudgetTools = {
  /** 估算给定文本的 token 数。 */
  estimateTokens: (content: string) => number;
  /** 按任务提供的排序和取值函数，在预算内选择完整条目。 */
  selectWithinBudget: <T>(
    items: readonly T[],
    options: AiBudgetSelectionOptions<T>
  ) => readonly T[];
};

type AiBudgetSelectionOptions<T> = {
  /** 本次选择允许使用的 token 数。 */
  budgetTokens: number;
  /** 由 TaskSpec 提供的条目排序，公共层不推断业务价值。 */
  compare: (left: T, right: T) => number;
  /** 由 TaskSpec 把一个完整条目转换为待计数文本。 */
  serialize: (item: T) => string;
};
```

例如，单卡复盘、整轮复盘、计划生成和简历提取分别维护自己的选择策略，不能共享一套
“必需/可选数据”名单。上下文选择必须是确定性程序行为，不额外调用 AI；未来如需 AI 摘要，
应作为独立能力设计。

## 策略解析顺序

一次请求的最终策略按以下顺序确定：

1. 当前 Provider 和模型的已知能力上限。
2. 用户为当前 Provider、模型和任务设置的覆盖值。
3. TaskSpec 的延迟等级与默认预算比例。
4. Provider 不支持的运行参数被忽略，但应用侧预算仍然执行。

如果模型能力未知：

- 使用 Provider 默认行为，不虚构模型窗口。
- 用户可以设置保守的自定义输入预算。
- 调试记录标明 `model_capability_unknown`。

## Provider 翻译与降级

| 通用能力 | Ollama | OpenAI 兼容/火山 | 阿里云 | Claude |
| --- | --- | --- | --- | --- |
| 输入预算 | 应用侧执行 | 应用侧执行 | 应用侧执行 | 应用侧执行 |
| 运行时窗口 | 支持时翻译为 `num_ctx` | 固定窗口，不发送伪参数 | 固定窗口，不发送伪参数 | 固定窗口，不发送伪参数 |
| 完整 Schema | 翻译为 `format: schema` | 能力允许时翻译为原生 Schema | 能力允许时使用原生方式 | 能力允许时使用原生方式 |
| 仅 JSON Object | `format: 'json'` | `json_object` | `json_object` | 使用支持的 JSON 约束 |
| 不支持结构化参数 | Prompt 约束 | Prompt 约束 | Prompt 约束 | Prompt 约束 |

降级顺序固定为：

```text
json_schema → json_object → prompt_only
```

降级只影响 Provider 约束强度，不跳过公共解析和业务校验。Adapter 必须记录实际采用的
结构化输出等级及降级原因，不能静默丢弃 `outputJsonSchema`。

### 请求前能力降级

结构化输出模式优先根据已解析的 Provider 和模型能力确定，避免先发送已知不支持的参数：

- `json_schema`：Adapter 使用 Provider 原生 Schema 参数。
- `json_object`：Adapter 只启用 JSON Object 模式；公共模块把 Schema 转换为统一输出说明并注入 Prompt。
- `prompt_only`：不发送结构化输出参数，只注入相同的公共输出说明和“仅返回 JSON”约束。

Schema 转换为 Prompt 说明的实现只能有一份，任务和 Provider 都不得各自复制。

### 返回后数据恢复

无论请求采用哪一级结构化能力，响应都进入同一处理链：

```text
原始响应
  → 公共 JSON 提取
  → 畸形对象恢复
  → Schema 基础校验
  → 任务恢复配置
  → 业务完整度判断
```

- 能恢复出最低业务结构时，保留有效字段并计算完整度。
- 部分字段缺失时，展示已有结果并沿用模型能力不足提示。
- 无法形成最低业务结构时，返回该任务已有的稳定错误。
- 模型已成功生成但内容不合格时，默认不再次请求 AI，避免额外费用和等待。
- 只有 Provider 明确拒绝结构化参数时，Adapter 才允许协议级降级一次；该过程必须进入现有
  请求生命周期、计费与 debug 记录，不能变成业务层的隐式重试。

## Schema 的唯一来源

每个结构化任务只在 TaskSpec 附近维护一份业务 JSON Schema，并同时用于：

- Provider 原生结构化输出约束。
- Debug 中标识本次输出契约及版本。
- 公共解析后的基础字段校验。

现有结构化解析配置继续承担弱模型恢复、别名、默认值和局部畸形修复。
JSON Schema 定义“正确输出”，恢复配置定义“不正确时还能救回多少”，两者不互相替代。

## 任务范围

当前权威 `AiTaskType` 共十类：

| 任务 | 延迟等级 | 上下文设置 | 完整 Schema | 本次处理 |
| --- | --- | --- | --- | --- |
| `interview-answer` | 实时 | 保持现有低延迟自动策略 | 沿用回答协议 | 不迁移到后台策略 |
| `interview-context-resume` | 后台 | 支持 | 补齐 | 必须改造 |
| `interview-context-job` | 后台 | 支持 | 补齐 | 必须改造 |
| `replay-card-review` | 后台 | 支持 | 补齐 | 必须改造 |
| `replay-session-review` | 后台 | 支持 | 已有 | 移除 `8192` 硬编码 |
| `review-plan-generation` | 后台 | 支持 | 已有 | 移除 `8192` 硬编码 |
| `interviewer-candidate-assessment` | 后台 | 支持 | 补齐 | 必须改造 |
| `interviewer-session-review` | 后台 | 支持 | 补齐 | 必须改造 |
| `interviewer-first-question` | 交互 | 支持，默认预算较小 | 补齐 | 复用同一基础设施 |
| `interviewer-next-question-suggestion` | 交互 | 支持，默认预算较小 | 补齐 | 复用同一基础设施 |

最终是九类非实时回答任务接入统一策略，其中七类需要新增完整 Schema，
两类已有 Schema 只需移除硬编码并接入策略解析。

## 设置体验

设置页沿用现有“按 AI 任务覆盖模型”的高级区域，不新建 Provider 专属页面。

每个非实时回答任务支持：

- `自动`：根据任务延迟等级和模型能力计算，作为默认值。
- `自定义`：用户填写输入预算；界面展示模型已知上限和预留输出空间。

设置必须绑定当前 Provider、模型和任务。切换模型后重新解析，不把 Ollama 的数值直接套用到
其他模型。非法值、超过已知窗口或不足以容纳核心输入时，在保存前给出明确说明。

## 可观测性

每次请求至少记录以下非敏感字段：

- `taskType`、`providerId`、`model`。
- 用户配置值、最终输入预算、估算输入 token、预留输出 token。
- 已知模型窗口、是否发送 Provider 运行时窗口参数。
- 请求的 Schema 版本、实际结构化输出等级、降级原因。
- 被省略的上下文类别和数量，不记录完整简历、回答或 Prompt。

这些信息进入现有 AI debug 和日志链路，不建立第二套调试系统。

## 错误与兼容策略

- 已知不支持原生 Schema 时直接使用解析后的降级等级，不进行试探请求。
- Provider 明确拒绝结构化参数时只允许协议级降级一次，避免无限重试。
- 协议级降级仍走现有生命周期、计费和审计规则，不能被标记成免费业务重试。
- 用户旧设置没有任务预算时视为 `自动`，无需一次性迁移固定数值。
- 删除任务中的 `8192` 后，Ollama 仍可通过当前模型与任务设置得到 `num_ctx`。
- 结构化结果不完整时继续沿用当前完整度和可恢复结果，不把全部可用内容判为失败。

## 实施边界

后续实现分为三个可独立验证的阶段：

1. **通用策略与能力协商**：补齐模型能力、任务预算解析、应用侧 token 预算和 debug 字段。
2. **Provider Adapter 收口**：统一翻译 Schema 与窗口能力，建立明确降级行为。
3. **任务迁移**：先迁移单卡复盘作为基线，再迁移整轮复盘、评分、提取、计划和题目生成。

每个阶段均严格 TDD、串行运行测试并独立提交。不会启动桌面程序或进行截图验收；本次没有 UI
视觉改造，设置页仅复用现有高级任务配置布局。

## 验收标准

- 业务 TaskSpec 中不存在 `num_ctx`、`response_format` 等 Provider 参数。
- Provider 扩展只通过现有 Manifest、CapabilityPlan 和 Adapter 完成，公共请求层没有
  `providerId` 特判。
- 任务代码中不再硬编码 `8192` 或其他模型窗口值。
- 九类非实时回答任务都能解析自动或自定义输入预算。
- 每个 TaskSpec 独立定义本任务的上下文选择规则，公共层没有跨任务的必需/可选数据名单。
- 用户切换 Provider 或模型后，预算重新按对应能力解析。
- Ollama 正确翻译 `contextWindowTokens`，固定窗口 Provider 不发送无效参数。
- 九类任务均有完整 JSON Schema；Provider 能力不足时按固定顺序降级。
- 不支持 Schema 的模型仍能通过公共输出说明、公共恢复解析和业务完整度返回可用结果。
- Schema、公共恢复解析和业务完整度计算能在同一响应上协同工作。
- Debug 能说明“选择了多少上下文、为什么降级、实际发送了什么能力”，但不泄露原始内容。
- 实时 `interview-answer` 的并发、流式和首 token 延迟路径不受改造影响。
- 现有 control-plane、计费、取消、超时和任务模型覆盖行为保持兼容。

## 2026-08-09 设置体验与预算诊断补充

本节补充设置页验收后发现的体验与可观测性缺口，不改变既有 Provider 插件边界和任务策略架构。

- 展开按钮保持单行；任务配置按任务划分紧凑区块，模型覆盖与资源预算在区块内明确分组。
- `自动`、`自定义`、三项预算名称、能力未知及运行时支持说明全部进入现有 i18n。
- 已知模型能力时，切换到自定义以当前自动解析结果初始化输入预算、上下文窗口和预留输出；未知时不虚构窗口值，允许用户从空值手工填写。
- 输入预算控制应用侧上下文选择；上下文窗口经 Provider Adapter 翻译（Ollama 为 `num_ctx`）；预留输出从可用输入空间扣除，但不冒充 Provider 的输出上限参数。
- 现有 AI debug 追加配置值、最终策略、估算输入量、裁剪情况及 Provider 是否真正支持运行时窗口参数。远程 Provider 不支持时明确标记为仅用于客户端预算，Ollama 显示最终生效窗口。
- 继续复用统一任务策略解析、现有 Provider Adapter 和现有 debug 文件，不建立新的设置真相源、请求旁路或调试链路。

### 预算安全修补

- 模型设置与上下文预算改为上下布局，预算字段获得完整横向空间。
- 模型最大输出是能力上限，不作为自动预留量；自动预留由任务延迟等级决定，再受模型能力约束。
- 三项自定义值必须保持可执行关系；旧的非法组合要安全归一，不能把可用输入静默压成 1 token。
- 请求准备或流启动同步失败时，必须退出 loading 并进入既有错误通知链路，不能因尚未调用 Provider 而永久等待。
- 参数化测试覆盖全部非实时任务的预算不变量；岗位/简历提取额外覆盖请求前同步失败与状态收敛。
