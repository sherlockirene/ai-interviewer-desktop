# Step 9.8 — 长期记忆治理（Aging / Merge / Cost Control）

## Overview

在 Step 9.7 已完成长期记忆语义检索接入的基础上，本步骤引入**长期记忆治理机制**，确保长期记忆在规模增长、时间推移和成本约束下依然保持**高信噪比、可控成本与稳定检索质量**。

本步骤关注“记忆如何被管理”，而非“如何检索或生成”。

---

## Goal

- 防止长期记忆无限增长导致检索质量下降
- 降低 embedding 与向量存储的长期成本
- 确保 Prompt 中注入的长期记忆始终高相关、低噪音
- 为未来更高级的记忆策略提供治理基础

---

## Non-Goals

- 不引入新的向量数据库或 Embedding 模型
- 不修改 ContextAssembler 的拼接结构
- 不在本阶段引入 Agent 或自动决策系统
- 不要求实时治理（允许异步 / 离线执行）

---

## Governance Dimensions

长期记忆治理分为三个正交维度：

1. Aging（老化 / 衰减）
2. Merge（合并 / 聚合）
3. Cost Control（成本控制）

每个维度均可独立启用、逐步推进。

---

## Step 9.8.1 — 记忆 Aging（老化与衰减）

### Overview

随着时间推移，部分长期记忆的相关性会自然下降，需要通过 Aging 机制降低其检索权重或淘汰。

### Goal

- 防止陈旧记忆持续影响当前回答
- 控制向量库中“历史噪音”的比例

### Implementation Plan

- 为 MemoryEntry 增加时间相关元数据（如 createdAt / lastAccessedAt）
- 在检索阶段引入时间衰减因子（recency bias）
- 定义 Aging 策略：
  - 软衰减：降低相似度权重
  - 硬淘汰：超过阈值直接删除

### Test Acceptance

- 新写入记忆优先于旧记忆被检索
- Aging 不影响 short-term-only 场景
- Aging 失败不影响 search 主流程

---

## Step 9.8.2 — 记忆 Merge（合并与去重）

### Overview

长期运行后，语义相近或重复的记忆会大量出现，需要进行合并与压缩。

### Goal

- 减少向量库规模
- 提升单条记忆的信息密度
- 降低 Prompt token 消耗

### Implementation Plan

- 定期执行离线 Merge 任务
- 使用语义相似度或关键词规则识别可合并记忆
- 合并策略：
  - 多条记忆 → 一条摘要记忆
  - 保留代表性结论，丢弃冗余表述
- 更新向量索引以反映合并结果

### Test Acceptance

- 合并后向量数量减少
- 合并不引入语义偏移
- 合并失败不影响在线检索

---

## Step 9.8.3 — 成本控制（Embedding / Storage）

### Overview

长期记忆系统的主要成本来自 embedding 调用和向量存储，需要显式控制。

### Goal

- 控制 embedding API 调用次数
- 防止向量存储无限扩容
- 提供可配置的成本上限

### Implementation Plan

- 仅对“高价值内容”生成 embedding
- 批量生成 embedding，减少调用频率
- 限制每用户 / 每卡片 / 每域的最大记忆条数
- 定期清理低访问频率记忆

### Test Acceptance

- 成本控制策略生效但不影响核心功能
- 超限时系统自动降级而非失败

---

## Step 9.8.4 — Prompt 注入控制

### Overview

即使长期记忆存在，也不应无条件注入 Prompt。

### Goal

- 确保 Prompt 中的长期记忆条数与长度可控
- 避免 Prompt token 爆炸

### Implementation Plan

- 严格限制注入条数（topK 上限）
- 对单条记忆内容进行裁剪
- 必要时仅注入摘要版本

### Test Acceptance

- Prompt 长度在预期范围内
- 不出现 Memory context 过长的情况

---

## Step 9.8.5 — 治理任务调度与执行模式

### Overview

记忆治理不应影响在线请求。

### Goal

- 将治理任务与在线请求解耦
- 支持异步或离线执行

### Implementation Plan

- 治理任务以定时或后台任务形式执行
- 支持手动触发治理（debug / admin）
- 治理失败不影响在线检索

### Test Acceptance

- 在线请求不感知治理任务存在
- 治理任务失败有明确日志

---

## Step 9.8.6 — 可观测性与治理审计

### Overview

治理行为需要可追踪、可回溯。

### Goal

- 提供治理操作的可观测性
- 支持问题排查与策略调整

### Implementation Plan

- 为 Aging / Merge / Cleanup 增加独立日志事件
- 记录治理前后记忆数量变化
- 记录被淘汰或合并的记忆标识

### Test Acceptance

- 治理日志可用于重放与分析
- 不泄露 Prompt 或敏感内容

---

## Completion Criteria

- 长期记忆规模可控，不随时间线性膨胀
- Prompt 注入的长期记忆始终高相关、低噪音
- 成本与性能可预测
- 治理机制不影响 AI 主流程稳定性

---

## Summary

Step 9.8 的目标不是让长期记忆“更聪明”，而是让它**长期可用、可控、可维护**。

通过 Aging、Merge 与 Cost Control，长期记忆从“能用”进化为“可持续系统能力”，为后续更复杂的智能记忆与 Agent 行为奠定基础。