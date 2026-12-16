## 9.3 测试清单（Memory Retrieval & Context Assembly）

### 9.3.1 — MemoryProvider 单元测试

#### TS1.1 search 返回空数组
- GIVEN memoryProvider.search 返回 []
- WHEN 调用 search
- THEN Promise resolves []
- AND 不影响主流程

#### TS1.2 search 抛异常
- GIVEN memoryProvider.search 抛出 Error
- WHEN 调用 ContextAssembler.assemble
- THEN 不抛异常
- AND 产生日志（debug 级别）

#### TS1.3 write 可选实现
- GIVEN MemoryProvider.write 定义为 no-op
- WHEN 调用 write
- THEN 不抛异常

---

### 9.3.2 — ContextAssembler 单元测试

#### TS2.1 短期记忆启用，无长期记忆
- GIVEN shortTermEnabled=true, longTermEnabled=false
- AND cards 有多条
- WHEN 调用 assemble
- THEN 返回字符串包含 cards 内容 + question

#### TS2.2 短期记忆关闭
- GIVEN shortTermEnabled=false, longTermEnabled=false
- WHEN 调用 assemble
- THEN 返回 question

#### TS2.3 长期记忆启用，search 返回空
- GIVEN longTermEnabled=true
- AND MemoryProvider.search 返回 []
- WHEN 调用 assemble
- THEN 返回 short-term + question

#### TS2.4 长期记忆启用，search 返回数据
- GIVEN longTermEnabled=true
- AND MemoryProvider.search 返回 chunks
- WHEN 调用 assemble
- THEN prompt 包含 memory chunks 在 short-term 之前

#### TS2.5 longTerm search 异常降级
- GIVEN longTermEnabled=true
- AND MemoryProvider.search 抛异常
- WHEN 调用 assemble
- THEN 不抛异常
- AND prompt = short-term + question
- AND 产生日志（debug 级别）

#### TS2.6 shortTermN = 0
- GIVEN shortTermEnabled=true, shortTermN=0
- WHEN 调用 assemble
- THEN prompt 顺序为 memory (如 enabled) + question（无 short-term）

#### TS2.7 shortTermN > cards.length
- GIVEN shortTermEnabled=true, shortTermN > cards.length
- WHEN 调用 assemble
- THEN 返回所有 cards 内容 + question

#### TS2.8 拼接顺序验证
- GIVEN shortTermEnabled=true, longTermEnabled=true
- AND MemoryProvider.search 返回 [M1,M2]
- AND shortTerm 从 cards 提取 [C1,C2]
- WHEN 调用 assemble
- THEN prompt 顺序为 [M1,M2,C1,C2,question]

---

### 9.3.3 — Short-Term Context 抽取测试

#### TS3.1 无 cards
- GIVEN cards = []
- WHEN 提取 short-term
- THEN 返回 []

#### TS3.2 正常提取
- GIVEN cards = [Card1,Card2,Card3]
- AND shortTermN = 2
- WHEN 提取 short-term
- THEN 返回 [Card2,Card3]

#### TS3.3 shortTermN = 0
- GIVEN cards 有内容
- WHEN shortTermN = 0
- THEN short-term 为空

---

### 9.3.4 — 设置页面高级参数持久化测试

#### TS4.1 参数存储持久性
- GIVEN 用户设置 shortTermEnabled=true
- WHEN 重新进入设置页
- THEN shortTermEnabled 保持 true

#### TS4.2 默认值
- GIVEN 未设置任何记忆配置
- WHEN 展示设置页面
- THEN shortTermEnabled=false 等默认值生效

#### TS4.3 参数有效性
- GIVEN longTermTopK 设置为 5
- WHEN 保存
- THEN persist store 中 longTermTopK = 5

---

### 9.3.5 — Application 层集成测试（AI_REQUEST_ANSWER）

#### TS5.1 memory 全部关闭
- GIVEN shortTermEnabled=false, longTermEnabled=false
- WHEN Dispatch AI_REQUEST_ANSWER
- THEN 调用 ContextAssembler.assemble
- AND prompt 仅包含 question

#### TS5.2 仅 short-term 启用
- GIVEN shortTermEnabled=true, longTermEnabled=false
- AND cards 有内容
- WHEN Dispatch AI_REQUEST_ANSWER
- THEN AI 请求包含 cards 内容 + question

#### TS5.3 仅 long-term 启用
- GIVEN shortTermEnabled=false, longTermEnabled=true
- AND MemoryProvider.search 返回 [M]
- WHEN Dispatch AI_REQUEST_ANSWER
- THEN AI 请求包含 [M] + question

#### TS5.4 short-term 与 long-term 均启用
- GIVEN shortTermEnabled=true, longTermEnabled=true
- AND MemoryProvider.search 返回 [M]
- WHEN Dispatch AI_REQUEST_ANSWER
- THEN AI 请求 prompt 顺序为 [M, short-term, question]

#### TS5.5 memory search 异常降级
- GIVEN longTermEnabled=true
- AND MemoryProvider.search 抛异常
- WHEN Dispatch AI_REQUEST_ANSWER
- THEN assemble 降级
- AND AI 请求仍发送
- AND 产生日志（debug 级别）

#### TS5.6 shortTermN 影响验证
- GIVEN cards 有 > 2 条
- AND shortTermEnabled=true, shortTermN=2
- WHEN Dispatch AI_REQUEST_ANSWER
- THEN prompt 包含最近 2 条 short-term

---

### 9.3.6 — 综合场景组合测试

#### TS6.1 配置组合验证
- GIVEN configuration A → Dispatch AI_REQUEST_ANSWER
- WHEN configuration B → Dispatch AI_REQUEST_ANSWER
- THEN 两次 prompt 与各自配置一致

#### TS6.2 cards 动态变化
- GIVEN initial cards 列表
- WHEN cards 更新后 Dispatch AI_REQUEST_ANSWER
- THEN prompt 包含最新 cards 计算结果

---

### 9.3.7 — 日志输出测试

#### TS7.1 memory search exception 日志
- GIVEN longTermEnabled=true
- AND MemoryProvider.search 抛异常
- WHEN assemble
- THEN logger.debug 被调用
- AND 日志包含 “memory search error”

#### TS7.2 配置快照日志
- GIVEN shortTermEnabled=true, longTermEnabled=true
- WHEN assemble
- THEN log 输出包含配置字段值

---

## Summary of Test Focus

- MemoryProvider 基础行为
- ContextAssembler 拼接顺序与异常降级
- short-term 提取逻辑
- 设置持久化
- 全流程 AI_REQUEST_ANSWER integration
- 日志输出内容