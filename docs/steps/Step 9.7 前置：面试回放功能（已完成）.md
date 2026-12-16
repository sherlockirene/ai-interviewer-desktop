# Step 9.7 前置：面试回放功能实现计划

## Overview

在长期记忆（Step 9.7）之前引入“面试回放”作为一个独立功能模块，支持用户按 interviewId 回放某次面试的所有 QA 卡片、展示时间顺序和筛选行为，为后续语义记忆、智能检索和增强生成提供结构化数据基础。

---

## Goal

- 实现面试回放核心功能
- 提供可靠的结构化存储和回放 API
- 支持基本筛选、搜索、分页等功能
- 为 Step 9.7 的语义检索写入打基础

---

## Non-Goals

- 语义检索 / 向量数据库集成（留给 Step 9.7）
- AI 生成提示强化（留给后续步骤）
- 自动摘要生成（可由未来逻辑处理）

---

## Data Model

### 存储方案（SQLite）

- 存储位置：`app.getPath('userData')/interview-replay.sqlite`
- 数据格式：
  - `tags` 使用 JSON 字符串存储（TEXT）
  - `metadata` 使用 JSON 字符串存储（TEXT）

### InterviewSessions 表

字段 | 类型 | 描述
---- | ---- | ----
id | TEXT | 面试唯一标识
title | TEXT | 面试标题
description | TEXT | 面试描述
interviewer | TEXT | 面试官
startedAt | INTEGER | 面试开始 UTC ms
endedAt | INTEGER | 面试结束 UTC ms
tags | TEXT | 标签列表（JSON 字符串）
metadata | TEXT | 其他结构化信息（JSON 字符串）

建议索引：

CREATE INDEX idx_interview_startedAt ON InterviewSessions(startedAt);

SQLite DDL:

CREATE TABLE IF NOT EXISTS InterviewSessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  interviewer TEXT NOT NULL DEFAULT '',
  startedAt INTEGER NOT NULL,
  endedAt INTEGER,
  tags TEXT NOT NULL DEFAULT '[]',
  metadata TEXT NOT NULL DEFAULT '{}'
);

---

### Cards 表（基于 InterviewCardSnapshot）

字段 | 类型 | 描述
---- | ---- | ----
cardId | TEXT PRIMARY KEY | 卡片唯一 ID
interviewId | TEXT NOT NULL | 所属面试主键
questionText | TEXT NOT NULL | 问题文本
answerText | TEXT | 回答文本（可选）
summary | TEXT | 摘要（可选）
createdAt | INTEGER NOT NULL | UTC ms 时间戳
tags | TEXT | 标签（JSON 字符串，可选）
metadata | TEXT | 附加结构化信息（JSON 字符串，可选）

建议索引：

CREATE INDEX idx_cards_interviewId ON Cards(interviewId);
CREATE INDEX idx_cards_createdAt ON Cards(createdAt);

SQLite DDL:

CREATE TABLE IF NOT EXISTS Cards (
  cardId TEXT PRIMARY KEY,
  interviewId TEXT NOT NULL,
  questionText TEXT NOT NULL,
  answerText TEXT,
  summary TEXT,
  createdAt INTEGER NOT NULL,
  tags TEXT,
  metadata TEXT,
  FOREIGN KEY (interviewId) REFERENCES InterviewSessions(id) ON DELETE CASCADE
);

---

## API 设计

### GET /interviews

描述：列出所有面试  
参数：
- limit?: number
- offset?: number
- order?: "asc" | "desc"
返回：InterviewSessions[]

### GET /interviews/:id

描述：获取指定面试基本信息  
返回：InterviewSessions

### GET /interviews/:id/cards

描述：获取指定面试的卡片按时间顺序  
参数：
- page?: number
- pageSize?: number
- query?: string  // 按 questionText/answerText 搜索
- tags?: string[]  // 按标签过滤
返回：Cards[]

### PATCH /interviews/:id

描述：更新面试元信息（title、description、tags 等）  
返回：InterviewSessions

### DELETE /interviews/:id

描述：删除面试及其卡片  
返回：{ success: boolean }

### PUT /interviews/:id/cards/:cardId

描述：修改单张卡片  
返回：Cards

---

## UI 设计（Electron）

### 面试列表页

- 展示所有历史面试项
- 支持按照日期、面试官、标签排序、搜索
- 可分页展示
- 点击进入“回放详情页”

### 面试回放页

- 按时间顺序显示所有卡片（问题 + 回答）
- 支持按关键字搜索（questionText / answerText）
- 支持按标签过滤
- 支持跳转到指定卡片
- 提供导出 JSON/Markdown 按钮

---

## Data Flow（运行时）

用户选择某次面试 → GET /interviews/:id → 显示基本信息
→ GET /interviews/:id/cards → 按序渲染 QA 列表

---

## Error Handling

- interviewId 不存在 → 返回 404
- cards 查询失败 → 返回 500 + 错误消息
- 分页参数越界 → 返回空列表
- 输入验证错误 → 400

---

## Migration Strategy

- 初始上线版本不需要复杂 migration
- 若未来需要扩展字段，可使用数据迁移方案
示例：

ALTER TABLE Cards ADD COLUMN newField TEXT;

---

## Test Plan

### 单元测试

- InterviewSessions 插入/查询
- Cards 插入/按 interviewId 查询
- GET /interviews/:id/cards 按顺序和筛选条件返回
- API 输入参数错误验证

### 集成测试

- 创建多条面试 → 写入卡片 → 查询回放
- 搜索/分页/过滤行为测试
- 删除面试及其级联卡片

---

## 与 Step 9.7 的关系

- 结构化回放数据是语义记忆写入的**基础数据来源**
- Step 9.7 会从 Cards 表生成 embedding 并写入向量库
- 语义检索结果可以补充回放体验（例如语义帮助提示）

---

## Engineering Tasks

- [ ] 定义数据库 schema（InterviewSessions、Cards）
- [ ] 编写 DB 操作层模块（CRUD）
- [ ] 编写 API 处理逻辑（或 IPC bridge）
- [ ] 编写前端页面组件（列表页、回放页）
- [ ] 编写测试覆盖（单元 + 集成）
- [ ] 编写导出功能（JSON/Markdown）
- [ ] 撰写开发文档与使用说明

---

## Completion Criteria

- 所有 API 返回正确且可用
- UI 支持面试回放与筛选
- 数据库 schema 能按预期保存并返回 Cards
- 自动化测试通过
- 与长期记忆 Step 9.7 无结构与语义冲突
