# Primitives Soft Surface UI Design

## 1. Goal

在不修改数据结构、业务逻辑和组件对外语义的前提下，统一美化 interview 场景下的 primitives 组件视觉表现，消除“横线分割感”，提升信息分组的可读性与整体质感。

本设计仅覆盖 UI 层（样式、布局、视觉层级、交互反馈），不涉及数据流、schema、提取逻辑、渲染决策逻辑。

## 2. Scope

### In Scope

- `src/renderer/shared/ui/primitives/`
  - `FieldGroup.tsx`
  - `Text.tsx`
  - `ChipCloud.tsx`
  - `BulletList.tsx`
  - `CollapsiblePanel.tsx`
  - `DataTable.tsx`
  - `Timeline.tsx`
- 对应 storybook 与测试中的视觉断言更新（仅在必要时）。

### Out of Scope

- 不修改任何数据结构与类型契约。
- 不修改组件输入/输出语义与事件行为。
- 不改 `ResumeInfoCard/JobInfoCard/GroupedUniversalLayout` 的业务分组策略。
- 不改外层卡片容器结构（用户已明确“外层先不动”）。

## 3. Design Principles

- 统一风格：采用 `Soft Surface` 视觉方向。
- 去线条化：减少硬边线依赖，改用留白、弱背景、轻边框组织层次。
- 密度可读：在保持信息密度的同时，通过字号、间距、色阶建立清晰层级。
- 兼容优先：保持现有 data attributes 与 API 兼容，避免破坏调用方。

## 4. Visual System

### 4.1 Surface Layers

- Base surface：透明背景承载（不新增明显边框）。
- Group surface：`bg-zinc-900/35` 级别弱底。
- Interactive surface：hover/focus 使用 `bg-zinc-800/40`。

### 4.2 Borders and Separation

- 默认不使用整行 `border-t` / `border-b` 作为主要分隔。
- 仅在需要结构边界时使用 `border-white/8~10` 弱边框。
- 优先通过 `space-y-*` 与内边距建立组内节奏。

### 4.3 Typography Hierarchy

- Title：`text-zinc-200`，中等字重。
- Label / meta：`text-zinc-500~600`，较小字号。
- Body：`text-zinc-300`，舒适行高。

### 4.4 Rhythm

- 统一垂直节奏为 8/12/16 px 体系。
- 同类元素的间距策略在所有 primitives 中一致。

## 5. Component-Level UI Changes

### 5.1 FieldGroup

- 从“标题 + 生硬线性分段”改为“标题行 + 轻表面内容区”。
- 标题弱大写风格调整为更自然、可读性更高的标题样式。
- 组间主要通过间距分隔，不依赖整条横线。

### 5.2 Text

- 统一 variant 的字号/字重/行高梯度。
- `hero/title/subtitle/body/caption` 层次更清晰。
- 保持 `variant/color/align/truncate/lines` API 不变。

### 5.3 ChipCloud

- 统一 chip 的圆角、内边距、字重与边框透明度。
- `default/skill/tag/status` 使用统一饱和度策略，避免视觉噪点。
- 提升换行后的整体块感，减少“零碎贴片”感。

### 5.4 BulletList

- bullet 点尺寸、对齐与文本基线统一。
- 多行条目优化缩进对齐，阅读顺序更顺滑。

### 5.5 CollapsiblePanel

- Header hover/focus 反馈变柔和。
- 展开区域与标题区共享层次语言，避免开合后“断层”。
- 动效节奏统一，不改变开合语义。

### 5.6 DataTable

- 降低网格线存在感，保留表格可读性。
- 表头轻底色 + 行 hover 的弱强调。
- 统一 cell padding 与垂直对齐。

### 5.7 Timeline

- 节点与连接线降低对比度，减少抢眼程度。
- 标题、时间、描述层次重排，提升扫描效率。
- 条目内容改为轻面板化承载，增强整体一致性。

## 6. Non-Functional Constraints

- 不修改 props 类型定义。
- 不改变任何组件的空态返回规则（如空数组返回 `null`）。
- 不新增业务依赖。
- 保持现有测试使用的选择器/data attributes 可用。

## 7. Validation Plan

### 7.1 Visual Validation

- Storybook 全量检查 primitives stories。
- 核对重点页面：简历/岗位结构化信息展示（用户截图对应路径）。
- 验证“去横线割裂感”与“组内可读性”目标达成。

### 7.2 Regression Validation

- primitives 相关单测通过。
- smartLayout + interviewContext 关键 UI 测试通过（避免布局类回归）。

## 8. Risks and Mitigations

- 风险：视觉调整导致快照或 class 相关测试波动。
  - 缓解：优先保留 data attributes，仅修正必要视觉断言。
- 风险：统一风格后某组件信息密度下降。
  - 缓解：保留紧凑 spacing 档位（通过 class 微调，不改 API）。

## 9. Acceptance Criteria

- 简历/岗位页面不再呈现密集“横线切割”观感。
- primitives 在同一页面中具备统一视觉语言。
- 所有改动均为 UI 样式与布局，不涉及数据结构/业务逻辑改动。
- 相关测试与故事检查通过。
