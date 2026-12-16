### Step 9.3 — 记忆检索与上下文拼接（Memory Retrieval & Context Assembly）

#### Overview
本 Step 9.3 拆分为若干子步骤（9.3.1~9.3.7），用于按职责边界逐步实现可替换、可扩展、可关闭的记忆检索与上下文拼接能力（MVP），并在 AI 生成答案前构造增强 prompt。

#### Step 9.3.1 — MemoryProvider 接口定义与 MVP 实现

#### Goal
定义长期记忆的抽象接口，并提供最小可运行实现。

#### Behavior
- 提供 MemoryProvider.search / write（可选）
- 不影响主流程
- search 失败允许降级

#### Tests
- search 返回空数组 → Promise resolve []
- search 抛异常 → 上层捕获并降级，不向外抛
- write 为 no-op 时可安全调用、不抛异常

---

#### Step 9.3.2 — ContextAssembler 接口与默认实现

#### Goal
集中实现上下文拼接逻辑。

#### Behavior
- 按配置决定是否使用 short-term / long-term
- 调用 MemoryProvider.search
- 异常降级并记录 debug 日志
- 返回最终 prompt 字符串

#### Tests
- shortTermEnabled=true, longTermEnabled=false → short-term + question
- shortTermEnabled=false, longTermEnabled=false → 仅 question
- longTermEnabled=true, search 返回空 → short-term + question
- longTermEnabled=true, search 返回数据 → memory → short-term → question
- longTermEnabled=true, search 抛异常 → 不抛异常 + debug 日志 + 降级
- shortTermN=0 → 不拼接 short-term
- shortTermN > cards.length → 使用全部 cards
- 拼接顺序严格校验（memory → short-term → question）

---

#### Step 9.3.3 — Short-Term Context 提取规则与 Card 状态模型重构

#### Goal
明确 short-term context 的来源和提取方式。

#### Behavior
- 来源于 InterviewCard 列表
- 取最近 n 张 Card
- 不读取 PendingQuestion

#### Tests
- cards 为空 → short-term 为空
- cards=[C1,C2,C3], shortTermN=2 → 返回 [C2,C3]
- shortTermN=0 → short-term 为空

##### Step 9.3.3.1 — Intent 能力扩展与路由接入

###### Goal
新增覆盖 Card CRUD 与 active 切换的 Intent（只新增，不修改/删除既有 Intent）。

###### Output
- Intent 类型定义
- payload 规范
- intentExecution 路由分发更新

###### Tests
- Intent 规则/路由分发全覆盖（新 Intent 必测）

---

##### Step 9.3.3.2 — Repository 作为 UI 唯一来源的桥接

###### Goal
Application 写 Repository → ViewState 由 Repository 派生，UI 不再直接管理卡片数组。

###### Output
- Repository 读取 → ViewState 组装（不使用 UI store 作为来源）

###### Tests
- ViewState 生成覆盖（卡片列表、activeCard 变化）

---

##### Step 9.3.3.3 — UI 行为收敛为 Intent

###### Goal
UI 只发 Intent，不创建 cardId、不 push 卡片、不更新本地 cards。

###### Output
- UI 事件回调改为 Intent 分发（Get Answer/Regenerate/Prev/Next 等）

###### Tests
- UI 行为到 Intent 的调用覆盖（使用 mock Application Service）

---

##### Step 9.3.3.4 — Intent → Repository 写入语义落实

###### Goal
为每个新 Intent 落地 Repository 写入规则与 active 变更规则。

###### Semantics
- Get Answer：创建 + 请求 AI
- Regenerate Answer：更新 + 请求 AI
- Prev/Next：切换 active 卡
- 其余 CRUD Intent：对应 Repository 操作

###### Tests
- Intent 触发后 Repository 状态与 active 卡正确

---

##### Step 9.3.3.5 — 并发与边界校验

###### Goal
确保 Intent 并发/交错不破坏 Repository 单一来源与 prompt 绑定。

###### Tests
- 多卡并发请求
- 切换 active
- 边界（空列表/单卡/末尾切换）

---

##### Step 9.3.3.6 — 覆盖率收敛与回归

###### Goal
补齐遗漏用例与回归测试，保证所有新增 Intent 全情况覆盖。

###### Tests
- 对新 Intent 的异常/无效输入/边界情况覆盖

---

---

#### Step 9.3.4 — 设置页面高级参数设计与持久化

#### Goal
允许用户配置记忆策略并持久化。

#### Config
- shortTermEnabled
- longTermEnabled
- shortTermN
- longTermTopK

#### Tests
- 参数保存后重新进入页面仍保持
- 未配置时使用默认值
- 参数变更能被 Application 层读取
- longTermTopK / shortTermN 边界值生效

---

#### Step 9.3.5 — Application 层集成 ContextAssembler

#### Goal
在 AI_REQUEST_ANSWER 路径中集成 ContextAssembler。

#### Behavior
- 根据配置调用 assemble
- assemble 失败不可阻断 AI 请求
- 产生日志（debug）

#### Tests
- shortTermEnabled=false, longTermEnabled=false → prompt=question
- 仅 short-term → cards + question
- 仅 long-term → memory + question
- short + long 同时开启 → memory → short-term → question
- long-term search 异常 → AI 请求仍发送 + debug 日志
- shortTermN 正确影响拼接结果

---

#### Step 9.3.6 — 组合与回归测试

#### Goal
验证不同配置组合和动态变化下的稳定性。

#### Tests
- 不同记忆配置组合连续 AI_REQUEST_ANSWER → 各自 prompt 正确
- cards 列表发生变化后 → 使用最新 cards 计算 short-term
- 记忆开启/关闭切换不产生状态污染

---

#### Step 9.3.7 — 日志与文档约束

#### Goal
统一记忆相关日志与文档约定。

#### Behavior
- memory search 异常必须记录 debug 日志
- assemble 过程输出配置快照（debug）

#### Tests
- `DefaultContextAssembler` 记录 `memory assemble config` 且输出当前配置快照，长/短期参数如 shortTermEnabled 等都囊括，测试在 [src/lib/memory/__test__/DefaultContextAssembler.test.ts#L33-L57](src/lib/memory/__test__/DefaultContextAssembler.test.ts#L33-L57)
- memoryProvider.search 抛异常时记录 `memory assemble degraded` 并携带相同配置快照，测试覆盖 [src/lib/memory/__test__/DefaultContextAssembler.test.ts#L110-L149](src/lib/memory/__test__/DefaultContextAssembler.test.ts#L110-L149)

---
