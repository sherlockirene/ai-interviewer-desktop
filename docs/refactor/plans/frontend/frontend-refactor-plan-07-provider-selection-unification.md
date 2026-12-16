# Provider 选中态统一治理实施计划（TDD + 冗余清理强约束）

> 日期：2026-03-09  
> 范围：`src/renderer`（settings store / auth session sync / settings UI 编排）  
> 目标：修复 Provider 卡片与模型持久化漂移，并在重构中删除冗余与迁移残留代码，防止未来再次漂移。

---

## 1. 问题定义（当前已观测）

1. 重启后 Provider 选中态回退到默认 server（AI 阿里云、STT 腾讯）。
2. Embedding 上次已选 BYOK provider，但模型下拉重启后变占位，具体模型未恢复。
3. Embedding 上次选 BYOK 后，重启出现 server 卡红错（如“API Key 无效”），与实际配置不一致。

---

## 2. 强约束（必须满足）

1. 严格 TDD：先红测，再最小实现变绿，再重构；无红测禁止改业务逻辑。
2. 冗余代码必须删除：不允许“新旧双轨长期并存”。
3. 迁移兼容仅允许短期过渡：同一 PR 内完成“迁移 + 调用切换 + 删除旧路径”。
4. 单一真相源（Single Source of Truth）：Provider/Model 选中态仅允许一个权威结构负责读写。
5. 每一步必须有可复现的自动化证据（测试名 + 通过结果）。

---

## 3. 架构治理目标

### 3.1 统一状态模型（权威源）

以 domain 维度为唯一权威：

- `selectedProviderByDomain`
- `selectedModelByDomain`
- `providerSourceByDomain`
- `availableProvidersByDomain`
- `serverManagedProvidersByDomain`
- `lastValidatedAtByDomain`

### 3.2 禁止直接依赖 legacy 字段

以下字段降级为“迁移期镜像”，最终删除或仅在 migration 中一次性读取：

- `aiProvider` / `sttProvider` / `embeddingProvider`
- `embeddingModel`
- `aiProviderSource` / `sttProviderSource` / `embeddingProviderSource`

---

## 4. 分步实施（每步独立提交）

## Step A：建立回归红测矩阵（不改业务代码）

目标：先把 3 类故障固化为失败用例。

新增测试：

1. 重启后保留用户最后选择（AI/STT/Embedding provider）。
2. 重启后保留 `selectedModelByDomain.embedding.{provider}`。
3. catalog 未就绪阶段不应清空已持久化 embedding model。
4. 未发生真实凭证校验时，不应出现“API Key 无效”类红错。
5. auth catalog sync 不得覆盖已持久化且仍合法的用户选择。

验收：

- 新增测试在当前代码下失败（红）。

---

## Step B：先修 migration 漏洞并删除迁移残留分支

目标：解决重启恢复基础数据丢失（尤其 embedding.aliyun）。

动作：

1. 修复 migration 对 embedding provider/model 的不完整映射（覆盖 `openai/ollama/aliyun`）。
2. 迁移优先读取 domain 字段；legacy 仅兜底。
3. 删除 migration 中已无意义的 legacy 分支与重复赋值。

验收：

1. Step A 对应 migration 相关用例转绿。
2. 快照测试确认无意外字段回写。

---

## Step C：引入 ProviderSelectionReconciler（统一写入口）

目标：消除“多处各自 set 状态”导致的漂移。

动作：

1. 新建 `ProviderSelectionReconciler`（纯函数 + 小型策略模块）：
   - 输入：当前快照 + 事件（rehydrate / catalogSync / userSelect / userModelChange）
   - 输出：唯一状态补丁
2. 将 `providerCatalogSync`、settings handlers、初始化副作用改为调用 reconciler。
3. 删除原先分散写入逻辑中的重复分支与镜像写法。

验收：

1. Step A 全部相关场景转绿。
2. 对同一事件重复触发幂等（新增幂等测试）。

---

## Step D：加 Hydration Gate，消除启动时序覆盖

目标：避免“默认值先写回覆盖持久化值”。

动作：

1. 在 settings 持久化层暴露 hydration ready 信号（复用 persist API 模式）。
2. `AuthSessionService` 在 settings hydrated 后再执行 provider catalog sync。
3. 删除无 gate 的启动写入路径。

验收：

1. 启动时序测试转绿（包括 delayed storage / delayed auth snapshot）。
2. 无 hydration 前不触发 provider fallback 覆盖。

---

## Step E：修正 Embedding 模型清空策略与错误语义

目标：杜绝“options 暂空即清空模型并报 key 错”。

动作：

1. 将“模型不在 options”判断改为：仅在 catalog ready 且明确不包含时才清空。
2. 错误码语义拆分：`provider_not_configured` 与 `model_not_available`。
3. 删除把模型缺失误映射为凭证错误的 UI 文案与分支。

验收：

1. 重启后 options 延迟加载场景模型保持不变。
2. 错误文案与错误码映射测试全绿。

---

## Step F：删除 legacy 冗余字段的业务读写（收口）

目标：完成架构收敛，不留未来漂移点。

动作：

1. 清理业务层对 legacy 字段的读取与写入。
2. 保留最小迁移兼容（若必须），并标注移除版本窗口。
3. 删除无调用的 setter / selector / mapper 与对应测试噪音。
4. 更新文档：状态权威源、事件流、禁止项。

验收：

1. `rg` 检查 legacy 字段仅出现在 migration 或兼容注释允许位置。
2. 全量相关测试通过，且无行为回归。

---

## 5. 提交策略（强制）

1. 每个 Step 一次提交，不跨 Step 混提。
2. 提交信息遵循仓库规范：`<type>(<what>): <一句话中文总结>`。
3. 每个提交附最小验证命令与结果。

---

## 6. 验证清单（每步执行）

1. 目标测试文件（精确到本步新增/变更）。
2. `pnpm -C ai-interviewer typecheck`。
3. 必要时补充 settings 相关集成测试。

---

## 7. 风险与回滚

1. 风险：启动链路与 auth sync 改动耦合高，可能影响匿名/登录切换。
2. 兜底：每步小提交，可按 step 粒度回滚。
3. 回滚优先级：先回 UI 副作用，再回 sync 策略，最后回 migration。

---

## 8. 完成定义（DoD）

1. 用户重启后 provider/model 选择稳定恢复，无回退漂移。
2. Embedding 不再出现“模型丢失触发 API key 错误”假阳性。
3. 冗余字段不再作为业务真相源。
4. 文档、测试、实现三者一致。

