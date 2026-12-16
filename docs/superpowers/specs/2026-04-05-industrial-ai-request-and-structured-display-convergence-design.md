# 工业级 AI 请求与结构化展示收口设计

**版本**: 1.0  
**日期**: 2026-04-05  
**状态**: Implemented（2026-04-05）

---

## 1. 目标与范围

本设计用于在当前 `universal-layout-migration` 分支一次性完成“统一收口”，避免继续叠加临时兼容逻辑导致漂移。

本轮范围包含三条链路：

1. AI 请求编排链路（Interview + Replay + Extraction）
2. 提取解析链路（parse/unwrap/adapter）
3. 结构化展示链路（primitives 单一路径）

本轮策略：

- **编排与解析硬切**（删除旧链路）
- **展示混合**（主路径统一 + 最小只读适配保留 1 版）

---

## 2. 单一验收门槛

本轮仅使用一个验收门槛，必须同时满足：

1. 旧入口引用数 = 0
2. 旧模块已物理删除（非仅 deprecated 注释）
3. lint/structure 禁入规则生效并在 CI fail-fast
4. 指定回归测试集全绿（`pnpm test --run`）

任一项不满足，视为未完成。

---

## 3. 统一架构

### 3.1 唯一请求入口

唯一入口：

- `UnifiedAiRequestOrchestrator.execute(input)`

输入：

```ts
interface UnifiedAiRequestInput {
  mode: 'qa' | 'extraction';
  question: string;
  source: 'interview' | 'replay';
  aiInput?: AiQuestionInput;
  cardId?: string;
  requestId?: number;
  groupId?: string;
}
```

约束：

- Interview / Replay / Extraction 都必须通过该入口
- 严禁新增任何“绕过 orchestrator 的直接 aiFacade 调用路径”

### 3.2 统一处理流水线

`mode=qa` 与 `mode=extraction` 共用前两层，仅 adapter 不同：

```text
execute(input)
  -> TaskSpec(mode)
  -> ProviderResult
  -> Parse
  -> Unwrap (recursive)
  -> Adapter(mode)
  -> Domain Output
  -> UI/ViewModel
```

说明：

- `parse + unwrap` 是通用前置（qa 与 extraction 都走）
- adapter 是 mode 插件：
  - `QaAdapter` -> `AiAnswer`（可带扩展字段）
  - `ExtractionAdapter` -> `ExtractedResumeInfo | ExtractedJobInfo`

### 3.3 三层契约

为降低 prompt 漂移对全链路影响，采用三层契约：

1. `AiAnswer`（运行时契约）
2. `ExtractedDomainModel`（提取领域契约）
3. `DisplayModel`（展示契约，primitives 唯一输入）

约束：

- 编排层只依赖运行时契约，不直接依赖展示结构
- 展示层只消费 `DisplayModel`
- `QaAdapter` 与 `ExtractionAdapter` 都负责输出可渲染的 `DisplayModel`
- `AiAnswer` 沿用现有模型，不新增并行命名；新语义仅通过扩展字段演进

---

## 4. 解析层职责与策略

### 4.1 Parser 层

Parser 只负责把 provider 输出变成可处理对象，不定义业务语义。

策略：

1. 合法 JSON：原生 `JSON.parse` 优先（防止过度修正）
2. 非法 JSON：`RobustJsonParser` 回退（修复单引号、尾逗号、重复 key 等）
3. 输出统一 `Record<string, unknown>` + warnings

### 4.2 Unwrap 层

Unwrap 是 parse 与 adapter 之间的独立步骤。

职责：

- 白名单优先递归剥离 wrapper：`extractedInfo` / `payload` / `data` / `resume` / `job`
- 支持 `extractedInfo.extractedInfo` 这类深层嵌套
- 动态兜底（受控）：白名单未命中时，仅允许“单子对象容器”继续下钻
- 最大深度保护（默认 8）
- 循环引用/重复路径保护
- 输出 unwrap 诊断信息（命中路径、深度）

### 4.3 Adapter 层

Adapter 负责语义映射与结构保真。

- `QaAdapter`: 输出 `AiAnswer(summary/keyPoints/explanation/...)`，并可选输出 `DisplayModel`
- `ExtractionAdapter`: 输出 schema 驱动结构化对象
- `DisplayAdapter`: 将 `AiAnswer` 或 `ExtractedDomainModel` 统一映射为 `DisplayModel`
- 禁止在 UI 层直接做“业务字段推断”

---

## 5. 展示层收口策略

### 5.1 本轮目标

- 主路径统一为 `PrimitivesStructuredInfoCard + primitives` 组件族
- Resume/Job 结构化卡片不再走旧 smartLayout 渲染器

### 5.2 混合保留（仅 1 版）

允许保留“最小只读适配”用于桥接，不允许继续演进：

- schema 配置类型桥接（例如 `SchemaConfig`/field config）
- 不允许保留旧渲染组件逻辑分支

下版必须删除该桥接层。

---

## 6. 旧代码删除清单

### 6.1 本轮必须删除

1. 旧编排调用残留（任何绕开 `UnifiedAiRequestOrchestrator.execute` 的路径）
2. `smartNormalizer` 及其测试（确认引用为 0 后删除）
3. 旧结构化 helper 已替换项（保留新文件，删除旧文件）

### 6.2 本轮可保留（只读适配）

1. 展示配置桥接（仅类型/配置，不含渲染行为）

### 6.3 本轮实际删除结果（已完成）

1. `smartLayout` 目录中所有旧渲染组件与旧测试
2. locales 中仅供 smartLayout 使用但无消费方的键

---

## 7. 防漂移治理

### 7.1 禁入规则

扩展 `lint:structure` 守门：

1. 禁止新代码调用 legacy `generateAnswer` 路径
2. 禁止直接从业务层跳过 orchestrator
3. 禁止绕过 adapter 直接把原始解析对象推给 UI
4. 禁止新增对已标记下线目录的 import

### 7.2 观察性

统一日志字段（qa/extraction 一致）：

- `requestId`, `scopeKey`, `mode`, `source`, `provider`, `durationMs`
- `streamDeltaCount`, `firstTokenLatencyMs`, `fallbackOccurred`
- `parseSourceField`, `unwrapDepth`, `adapterWarningsCount`

### 7.3 失败处理一致性

- 取消：统一 `cancelGenerateAnswer(reason, { scopeKey })`
- 超时：统一错误类型 + 统一产品态映射
- partial answer：统一“有意义内容”判定标准

---

## 8. 分阶段实施（编排优先）

### 阶段 A：编排硬切

1. `execute(input)` 按 `mode` 真正分流
2. 删除 facade 对 legacy 的业务回退依赖
3. Interview/Replay/Extraction 调用面统一
4. 新增禁入规则并让 CI fail-fast

### 阶段 B：解析硬切

1. 固化 `parse -> unwrap -> adapter(mode)` 链路
2. 删除 `smartNormalizer` 和对应测试
3. 补齐 A/B/C/D payload 回归样本

### 阶段 C：展示收口

1. 完成 primitives 单一路径
2. 删除 smartLayout 已无引用的渲染组件与测试
3. 保留最小只读适配并列入下版删除表

---

## 9. 测试与验收矩阵

### 9.1 编排回归

1. interview 请求成功/取消/超时/fallback
2. replay 请求成功/取消/超时/fallback
3. extraction 请求成功/失败/超时
4. `mode=qa` 与 `mode=extraction` 均经过 `parse -> unwrap -> adapter`

### 9.2 解析回归

样本必须覆盖：

1. 格式 A：嵌套结构
2. 格式 B：扁平结构
3. 格式 C：重复 key/损坏 JSON
4. 格式 D：`extractedInfo.extractedInfo` 深层 wrapper

### 9.3 展示回归

1. objectArray timeline/table 路由正确
2. 超长字段不横向击穿
3. unknown object 字段不会导致 UI 崩溃
4. qa 与 extraction 最终都通过 `DisplayModel` 渲染

### 9.4 守门回归

1. 旧入口禁入脚本测试
2. 旧模块 import 禁入脚本测试
3. `lint:structure` 全绿

---

## 10. 本轮收口结果

1. 编排链路：统一到 `UnifiedAiRequestOrchestrator.execute(input)`，`qa/extraction` 真分流。
2. 解析链路：统一为 `parse -> unwrap -> adapter(mode)`，并删除 `smartNormalizer`。
3. 展示链路：引入 `DisplayModel`，Resume/Job 卡片改为 `DisplayModel` 直传 primitives。
4. 旧渲染：`smartLayout/**` 已物理删除，`src` 内 legacy 引用扫描为 0。
5. 守门：新增 `check-no-legacy-ai-paths` 并接入 `lint:structure`。
6. 验收：目标回归集 `132/132` 通过，`lint:structure` 通过。

## 10. 风险与回滚

### 10.1 风险

1. 硬切时存在短期调用面不一致风险
2. 删除旧模块后可能出现遗漏 import
3. 展示桥接保留 1 版期间仍有误用风险

### 10.2 控制措施

1. 每阶段后执行最小回归集
2. 删除前先做引用计数检查
3. 桥接模块加“只读适配”注释和 lint 禁入新增消费

### 10.3 回滚策略

- 以阶段为单位回滚（A/B/C）
- 不允许“恢复旧主路径”，只允许回退到上一阶段稳定提交

---

## 11. 非目标

1. 本轮不扩展新的 provider 能力
2. 本轮不引入新的 UI 主题系统
3. 本轮不重构与本目标无关的业务模块

---

## 12. 完成定义（Definition of Done）

当且仅当以下全部成立，本设计视为完成实现：

1. 单一验收门槛四项全部满足
2. 代码中不存在旧链路可执行路径
3. 两条主 spec（请求与展示）在实现中无冲突
4. 新增与改造逻辑均有对应自动化测试
