# 面试上下文面板布局重构设计文档

## 概述

将 InterviewContextPanel 从问答区卡片内部移出，作为独立的顶部面板，优化折叠态的信息密度和视觉表现。

## 当前问题

1. InterviewContextPanel 嵌套在问答区卡片内，视觉层级混乱
2. 折叠态显示固定文本"面试上下文"，信息价值低
3. 标题输入框样式笨重（大黑框背景）

## 目标

1. 将面板移至页面顶部，独立于问答区卡片
2. 折叠态直接显示关键信息：标题 + 提取状态
3. 优化标题输入框视觉样式

## 设计细节

### 布局结构

```
Before:
InterviewReplayDetail (卡片容器)
├── InterviewReplayMetaEditor
│   └── InterviewContextPanel (嵌套在卡片内)
│       ├── InterviewContextPanelCollapsed (显示"面试上下文")
│       └── InterviewContextPanelHeader
├── InterviewReplayCardSearch
└── InterviewReplayOverlaySection

After:
InterviewReplayDetail
├── InterviewContextPanel (独立顶部栏)
│   ├── InterviewContextPanelCollapsed: [标题][徽章][徽章][按钮]
│   └── InterviewContextPanelExpanded: [标题][完整徽章][内容区]
├── InterviewReplayCardSearch (问答区卡片)
└── InterviewReplayOverlaySection
```

### 折叠态设计

```
┌─────────────────────────────────────────────────────────────┐
│ [面试标题输入框]  [📄✓] [📋⏳]              [▼] [Export] [End] │
│                  简历    岗位                                │
└─────────────────────────────────────────────────────────────┘
```

#### 标题输入框样式

- 背景：透明 (`bg-transparent`)
- 边框：底部细线，默认透明，hover 显示 zinc-700，focus 显示 violet-500/50
- 字体：zinc-200, font-medium
- 内边距：px-1 py-0.5
- 过渡：transition-colors

#### 状态徽章（折叠态）

| 类型 | 图标 | 状态 | 颜色 | 动画 |
|------|------|------|------|------|
| 简历 | FileText | 已提取 | emerald-500/15 bg, emerald-400 text | 无 |
| 简历 | FileText | 待提取 | blue-500/15 bg, blue-400 text | pulse |
| 简历 | FileText | 未上传 | zinc-500/15 bg, zinc-400 text | 无 |
| 简历 | FileText | 提取失败 | rose-500/15 bg, rose-400 text | 无 |
| 岗位 | Briefcase | （同上） | （同上） | （同上） |

徽章尺寸：`h-6 px-2 rounded-full text-[11px]`

#### 操作按钮

- 展开/折叠：箭头图标按钮
- Export：ghost 样式文字按钮
- End Interview：红色警示样式

### 展开态设计

```
┌─────────────────────────────────────────────────────────────┐
│ [面试标题输入框]  [📄 简历已提取] [📋 岗位待提取]  [▲] [Export] [End] │
│                  完整徽章（图标+文字）                        │
├─────────────────────────────────────────────────────────────┤
│ 简历输入区 / 岗位输入区 / CompactSummaryView                 │
└─────────────────────────────────────────────────────────────┘
```

展开态徽章显示完整文字："简历已提取"、"岗位待提取"等。

## 技术实现

### 组件变更

#### 1. InterviewContextPanelCollapsed

**重写为水平工具栏布局：**

```tsx
// 新 Props
interface InterviewContextPanelCollapsedProps {
  title: string;
  onTitleChange: (title: string) => void;
  resumeState: ExtractionState;
  jobState: ExtractionState;
  onToggleCollapse: () => void;
  onExport: () => void;
  onEndInterview: () => void;
}
```

**布局结构：**
```tsx
<div className="flex items-center gap-4 px-4 py-3">
  {/* 标题输入 */}
  <input className="minimal-title-input flex-1" />

  {/* 状态徽章组 */}
  <div className="flex items-center gap-2">
    <StatusBadge type="resume" state={resumeState} />
    <StatusBadge type="job" state={jobState} />
  </div>

  {/* 分隔 spacer */}
  <div className="flex-1" />

  {/* 操作按钮 */}
  <div className="flex items-center gap-2">
    <CollapseButton />
    <ExportButton />
    <EndInterviewButton />
  </div>
</div>
```

#### 2. InterviewContextPanel

**样式调整：**

```tsx
// 移除卡片样式
// 旧: className="rounded-xl p-4 bg-zinc-900/50 ring-1 ring-white/10"
// 新: 透明背景，仅展开态有底部边框分隔
```

**逻辑调整：**
- 折叠态直接渲染新的 InterviewContextPanelCollapsed
- 展开态渲染 Header + 内容区

#### 3. InterviewContextPanelHeader

**标题输入框样式更新：**

```tsx
<input
  className="
    bg-transparent
    border-b border-transparent
    hover:border-zinc-700
    focus:border-violet-500/50 focus:outline-none
    text-zinc-200 font-medium text-base
    px-1 py-0.5
    transition-colors
    placeholder:text-zinc-600
  "
/>
```

#### 4. InterviewReplayDetail

**结构调整：**

```tsx
<section className="flex h-full w-full flex-col">
  {/* 顶部：面试上下文面板 - 移出卡片 */}
  <InterviewContextPanel {...contextProps} />

  {/* 问答区卡片 */}
  <div className="flex-1 rounded-2xl ...">
    {/* 原有内容，移除 InterviewContextPanel */}
    <InterviewReplayCardSearch />
    <InterviewReplayOverlaySection />
  </div>
</section>
```

### 状态复用

复用现有 `calculateExtractionState` 逻辑：

```tsx
import { calculateExtractionState } from './interviewContextState';

const resumeState = calculateExtractionState({
  status: resumeStatus,
  hasExtractedInfo: !!resume?.extractedInfo,
  hasContent: hasResumeContent,
});
```

### 新增组件

#### StatusBadge

```tsx
interface StatusBadgeProps {
  type: 'resume' | 'job';
  state: ExtractionState;
  compact?: boolean; // true: 仅图标, false: 图标+文字
}
```

## 文件变更列表

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `InterviewContextPanelCollapsed.tsx` | 重写 | 新布局，添加标题和按钮 |
| `InterviewContextPanel.tsx` | 修改 | 移除卡片样式，调整 props |
| `InterviewContextPanelHeader.tsx` | 修改 | 更新标题输入框样式 |
| `InterviewReplayDetail.tsx` | 修改 | 调整布局结构 |
| `InterviewReplayMetaEditor.tsx` | 修改 | 移除 InterviewContextPanel 包装 |
| `StatusBadge.tsx` | 新增 | 提取状态徽章组件 |

## 测试要点

1. 折叠态显示正确：标题、徽章状态、按钮
2. 标题输入框在折叠态可正常编辑
3. 状态徽章根据提取状态正确变化
4. 展开/折叠切换正常
5. Export 和 End Interview 按钮功能正常
6. 响应式布局适配

## 视觉参考

- 折叠态徽章：紧凑图标徽章
- 展开态徽章：完整图标+文字徽章
- 标题输入：极简无边框风格
- 整体风格：透明背景，清爽简洁
