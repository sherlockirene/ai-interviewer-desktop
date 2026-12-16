# Step 10.1 — 消息通知系统（Notification Center）

## Overview

在当前系统中，错误与提示信息散落在多个组件与流程中，用户常见到模糊提示（如 `please retry`），但无法快速理解原因与恢复动作。本步骤建立统一消息通知系统，在不使用打断式弹窗的前提下，实现**统一来源、统一映射、统一展示与统一行为策略**。

本步骤关注“消息如何被组织、分发与呈现”，而非具体业务功能本身。

---

## Goal

- 建立单一消息入口，统一管理 info/success/warning/error
- 让前端能准确识别业务原因（如 `auth_required`），并显示产品化文案
- 在面试场景中避免打断用户：默认非模态、非抢焦点、低遮挡
- 为后续跨模块复用（Auth/AI/STT/Memory）提供稳定通知基础设施

---

## Non-Goals

- 不引入系统级通知权限或桌面推送
- 不改造业务 API 协议（仅消费现有错误码与原因字段）
- 不在本步骤实现复杂消息编排（如工作流通知、消息中心分页）
- 不改变现有 Application/Facade 分层边界

---

## Governance Dimensions

消息通知治理分为三个正交维度：

1. Source Normalization（来源归一化）
2. Display Policy（显示策略）
3. Actionability（可恢复动作）

每个维度均可独立推进、逐步增强。

---

## Step 10.1.1
### Overview
合并原 `10.1.1 + 10.1.3`：先打通消息系统的数据结构、核心逻辑与关键业务链路，优先解决“提示不准确”问题。

### Goal
- 从数据结构到核心逻辑实现闭环，形成可用通知主干
- 打通 Auth/AI 关键错误链路，确保前端拿到明确原因（如 `auth_required`）
- 所有核心逻辑具备单元测试覆盖

### Implementation Plan
- 定义统一 `NotificationMessage` 契约：`level`、`code`、`reason`、`message`、`action`、`ttlMs`、`dedupeKey`
- 在 renderer application 层建立 `NotificationCenter`（store + service）和唯一 `notify(...)` 入口
- 建立错误映射表：`{ code, reason } -> { level, text, action }`
- 优先接入 Auth/AI 主链路：
  - 匿名请求 AI：`auth_required -> 请先登录`
  - `rate_limited -> 稍后重试`
  - `provider_not_configured -> 前往设置`
- 约束业务层：仅上报结构化消息，不在各组件内散落硬编码文案

### Test Acceptance
- 单测覆盖消息入队、去重、过期移除、优先级策略
- 单测覆盖关键映射分支（`auth_required`/`rate_limited`/`provider_not_configured`）
- 单测覆盖 Auth/AI 接入链路，确保能产出正确消息语义
- lint/typecheck/vitest 通过

## Step 10.1.2
### Overview
专注页面逻辑：完成通知系统接数与正确显示，保证不打断面试流程，并提供完整 Storybook 展示。

### Goal
- 页面端正确消费通知数据并按策略展示
- 在不使用 modal 的前提下提供清晰、低干扰反馈
- Storybook 覆盖通知全状态

### Implementation Plan
- 接入位置（全局）：
  - 在 `MainScreen` 根容器接入 `NotificationHost`，统一覆盖 `Interviews / Replay / Settings`。
- 接入位置（局部锚点）：
  - 顶部状态条右侧：`inline banner`（`warning/error/fatal` 长驻，不遮挡主内容）。
  - 底部中间：`toast stack`（`info/success` 与短错误，自动消失）。
- UI 形态（非模态、低打扰）：
  - `inline banner`：单行主文案 + 1 个主动作（如“去登录/重试/打开设置”）+ 关闭按钮。
  - `toast`：最多同时显示 2 条，超出合并为“+N 条通知”。
  - `toast` 默认 2.5~4 秒自动消失，hover 暂停计时。
- 显示优先级与降噪：
  - 优先级：`fatal > error > warning > info/success`。
  - 面试进行中仅显示最高优先级一条，避免消息瀑布。
- 显示策略：
  - `info/success`：短暂 toast（自动消失）
  - `warning/error`：状态栏可见 + 可选短暂提示
  - `fatal`：长驻提示 + 恢复动作（非 modal）
- 增加面试场景降噪：限频、同类去重、摘要展示
- 将现有页面中的散落错误提示迁移到统一通知消费路径
- 首批消息映射目标：
  - `auth_required`：长驻 banner，文案“请先登录后再生成答案”，动作“去设置登录”
  - `rate_limited`：短提示或长驻（按频率策略），动作“稍后重试”
  - `provider_not_configured`：长驻 banner，动作“打开 Settings”
  - `retryable`：短暂 toast，允许快速恢复

### Test Acceptance
- 组件/集成测试覆盖：接数、显示、自动消失、手动关闭、长驻消息
- Storybook 覆盖 normal/processing/error/fatal/auth_required 等状态
- UI 回归验证：不遮挡核心面试区域、不抢焦点、不出现弹窗打断
- 验收时必须明确验证：
  - `MainScreen` 三个页签下通知均可见且样式一致
  - `inline banner` 与 `toast stack` 分工符合消息级别策略
