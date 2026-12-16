# 面试上下文面板布局优化设计文档

## 概述

进一步优化面试上下文面板的布局，解决三个关键问题：
1. 面板在卡片内导致顶部空白
2. 展开/折叠按钮位置分离
3. 展开态存在冗余的"面试上下文"标题

## 当前问题

### 问题 1: 面板在卡片内
当前 InterviewContextPanel 嵌套在 InterviewReplayDetail 卡片内，导致顶部有大量空白。应该作为独立顶部栏，与左侧面试列表顶部平齐。

### 问题 2: 展开/折叠按钮分离
- 折叠态：展开按钮在 InterviewContextPanelCollapsed（右上方）
- 展开态：折叠按钮在 InterviewContextPanelHeader 底部（下方区域）

用户需要在不同位置寻找按钮。

### 问题 3: 展开态冗余标题
展开态显示"面试上下文"标题，占据空间且信息价值低。紫色竖条应该与标题输入框结合。

## 目标

1. 将 InterviewContextPanel 移到 InterviewReplayDetail 外部，作为独立顶部栏
2. 展开/折叠按钮放在同一位置（顶部操作栏右侧）
3. 简化展开态布局，删除"面试上下文"区域

## 设计细节

### 布局结构调整

```
Before:
MainScreenShell
├── Sidebar (面试列表)
└── InterviewReplayDetail (卡片容器)
    └── InterviewContextPanel
        ├── InterviewContextPanelCollapsed (展开按钮在右上方)
        └── InterviewContextPanelExpanded
            ├── InterviewContextPanelHeader (折叠按钮在底部)
            └── Content

After:
MainScreenShell
├── Sidebar (面试列表)
├── InterviewContextPanel (独立顶部栏)
│   ├── InterviewContextPanelCollapsed: [竖条][标题][徽章][spacer][▼][Export][End]
│   └── InterviewContextPanelExpanded: [竖条][标题][徽章][spacer][▲][Export][End]
└── InterviewReplayDetail (问答区卡片，无 InterviewContextPanel)
```

### 折叠态设计

```
┌─────────────────────────────────────────────────────────────┐
│ ▌ [面试标题输入框]  [📄✓] [📋⏳]  spacer  [▼] [Export] [End] │
└─────────────────────────────────────────────────────────────┘
```

### 展开态设计

```
┌─────────────────────────────────────────────────────────────┐
│ ▌ [面试标题输入框] [📄 简历已提取] [📋 岗位待提取] [▲] [Export] [End] │
├─────────────────────────────────────────────────────────────┤
│ 简历输入区 / 岗位输入区 / CompactSummaryView                 │
└─────────────────────────────────────────────────────────────┘
```

### 统一的操作按钮位置

展开/折叠按钮始终位于同一位置：
- 折叠态：ChevronDown (▼) - 点击展开
- 展开态：ChevronUp (▲) - 点击折叠

按钮位置：标题输入和状态徽章右侧，Export 和 End Interview 左侧。

### Header 布局调整

**删除：**
- "面试上下文"文本区域
- 原有的状态指示器区域（紫色竖条 + 标题 + 徽章分离的布局）

**新布局：**
```tsx
<div className="flex items-center gap-4">
  {/* 紫色竖条 + 标题输入 */}
  <div className="flex items-center gap-2 flex-1">
    <div className="w-1 h-4 bg-violet-400/85 rounded-full" />
    <input className="minimal-title-input" />
  </div>

  {/* 状态徽章 */}
  <div className="flex items-center gap-2">
    <StatusBadge type="resume" ... />
    <StatusBadge type="job" ... />
  </div>

  {/* Spacer */}
  <div className="flex-1" />

  {/* 操作按钮 */}
  <div className="flex items-center gap-2">
    <button onClick={onToggleCollapse}>
      {isExpanded ? <ChevronUp /> : <ChevronDown />}
    </button>
    <button>Export</button>
    <button>End Interview</button>
  </div>
</div>
```

## 技术实现

### 文件变更

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `MainScreen.view.tsx` | 修改 | 在 InterviewReplayDetail 上方添加 InterviewContextPanel |
| `InterviewReplayDetail.tsx` | 修改 | 移除 InterviewContextPanel 的渲染 |
| `InterviewContextPanelCollapsed.tsx` | 修改 | 调整布局，将展开按钮移到按钮组 |
| `InterviewContextPanelHeader.tsx` | 重写 | 简化布局，删除"面试上下文"区域，添加紫色竖条 |
| `InterviewContextPanel.tsx` | 修改 | 传递 isExpanded 状态给 Header |

### InterviewContextPanelCollapsed 修改

当前折叠态布局：
```tsx
<div className="flex items-center gap-4 px-4 py-3">
  <input /> {/* 标题 */}
  <StatusBadge /> {/* 徽章 */}
  <div className="flex-1" /> {/* spacer */}
  <div>
    <button onClick={onToggleCollapse}>▼</button> {/* 展开按钮 */}
    <button>Export</button>
    <button>End Interview</button>
  </div>
</div>
```

需要添加紫色竖条：
```tsx
<div className="flex items-center gap-4 px-4 py-3">
  <div className="w-1 h-4 bg-violet-400/85 rounded-full" /> {/* 添加 */}
  <input /> {/* 标题 */}
  <StatusBadge /> {/* 徽章 */}
  <div className="flex-1" /> {/* spacer */}
  <div>
    <button onClick={onToggleCollapse}>▼</button>
    <button>Export</button>
    <button>End Interview</button>
  </div>
</div>
```

### InterviewContextPanelHeader 重写

当前展开态 Header 有两层：
1. 标题输入 + Export + End Interview（上部）
2. 紫色竖条 + "面试上下文" + 状态徽章 + 折叠按钮（下部）

新设计合并为一行：
```tsx
<div className="flex items-center gap-4">
  {/* 左侧：紫色竖条 + 标题 */}
  <div className="flex items-center gap-2">
    <div className="w-1 h-4 bg-violet-400/85 rounded-full" />
    <input className="minimal-title-input" value={title} />
  </div>

  {/* 状态徽章（使用 StatusBadge 组件） */}
  <StatusBadge type="resume" state={resumeState} compact={false} />
  <StatusBadge type="job" state={jobState} compact={false} />

  {/* Spacer */}
  <div className="flex-1" />

  {/* 操作按钮 */}
  <button onClick={onToggleCollapse}>▲</button>
  <button>Export</button>
  <button>End Interview</button>
</div>
```

### MainScreen.view.tsx 调整

当前结构：
```tsx
<MainScreenPanels
  detailPanel={<InterviewReplayDetail ... />}
/>
```

新结构：
```tsx
<div className="flex flex-col h-full">
  {/* 顶部：面试上下文面板 */}
  <InterviewContextPanel ... />

  {/* 问答区卡片 */}
  <div className="flex-1">
    <InterviewReplayDetail ... />
  </div>
</div>
```

注意：需要在 MainScreen.view.tsx 或 MainScreenPanels 中获取 InterviewContextPanel 所需的 props。

### Props 传递

InterviewContextPanel 需要从 MainScreen 获取数据，可能通过以下方式：
1. 直接在 MainScreen.view.tsx 中使用 hook 获取数据
2. 从 MainScreen.container.tsx 传递数据

推荐方案：在 MainScreen.container.tsx 中准备 InterviewContextPanel 所需的 props，传递给 MainScreen.view.tsx。

## 测试要点

1. 折叠态布局正确：紫色竖条、标题、徽章、按钮
2. 展开态布局正确：紫色竖条、标题、完整徽章、按钮
3. 展开/折叠按钮位置一致，功能正常
4. 标题输入框在两种状态下都可编辑
5. Export 和 End Interview 按钮功能正常
6. InterviewReplayDetail 不再渲染 InterviewContextPanel

## 视觉参考

- 折叠态：紧凑图标徽章 + 竖条 + 标题
- 展开态：完整徽章（图标+文字）+ 竖条 + 标题
- 按钮位置统一在右侧
- 整体风格：透明背景，清爽简洁
