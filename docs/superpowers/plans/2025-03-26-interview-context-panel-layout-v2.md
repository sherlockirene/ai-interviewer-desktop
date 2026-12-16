# 面试上下文面板布局优化实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 InterviewContextPanel 移到 InterviewReplayDetail 外部作为独立顶部栏，统一展开/折叠按钮位置，简化 Header 布局

**Architecture:**
1. 在 MainScreen.view.tsx 中添加 InterviewContextPanel 作为独立顶部栏
2. 从 InterviewReplayDetail.tsx 中移除 InterviewContextPanel
3. 修改 InterviewContextPanelCollapsed 添加紫色竖条
4. 重写 InterviewContextPanelHeader 简化布局，删除"面试上下文"区域
5. 更新 InterviewContextPanel 传递 isExpanded 状态

**Tech Stack:** React + TypeScript + Tailwind CSS + Lucide Icons

---

## 文件结构

| 文件 | 变更 | 说明 |
|------|------|------|
| `MainScreen.view.tsx` | 修改 | 在 InterviewReplayDetail 上方添加 InterviewContextPanel |
| `MainScreen.container.tsx` | 修改 | 准备 InterviewContextPanel 所需的 props |
| `InterviewReplayDetail.tsx` | 修改 | 移除 InterviewContextPanel 的渲染 |
| `InterviewContextPanelCollapsed.tsx` | 修改 | 添加紫色竖条到标题前 |
| `InterviewContextPanelHeader.tsx` | 重写 | 简化布局，删除"面试上下文"区域 |
| `InterviewContextPanel.tsx` | 修改 | 传递 isExpanded 状态，更新展开态容器 |

---

## Task 1: 修改 MainScreen.view.tsx 和 MainScreen.container.tsx

**Files:**
- Modify: `src/renderer/features/interview/MainScreen.view.tsx`
- Modify: `src/renderer/features/interview/MainScreen.container.tsx`

**背景：**
将 InterviewContextPanel 移到 InterviewReplayDetail 外部，作为独立顶部栏。

- [ ] **Step 1: 修改 MainScreen.container.tsx 准备 props**

从 InterviewReplayDetail 的 props 中提取 InterviewContextPanel 所需的数据和回调，传递给 MainScreen.view.tsx。

```typescript
// MainScreen.container.tsx 需要准备以下 props 传递给 view:
- interviewContextEnabled
- resume, job, compactSummary
- resumeStatus, jobStatus
- sessionTitle
- onSessionTitleChange
- onExportSession
- onEndInterview
- 以及所有编辑相关的回调
```

- [ ] **Step 2: 修改 MainScreen.view.tsx 添加 InterviewContextPanel**

```tsx
// MainScreen.view.tsx
import { InterviewContextPanel } from '../ui/interviewContext/InterviewContextPanel';

// 在 content 渲染中，改为：
content={
  <div className="flex flex-col h-full gap-4">
    {interviewContextEnabled && (
      <InterviewContextPanel
        resume={resume}
        job={job}
        compactSummary={compactSummary}
        resumeStatus={resumeStatus}
        jobStatus={jobStatus}
        sessionTitle={sessionTitle}
        onSessionTitleChange={onSessionTitleChange}
        onExportSession={onExportSession}
        onEndInterview={onEndInterview}
        // ... 其他 props
      />
    )}
    <MainScreenPanels
      shouldShowHeaderBar={state.shouldShowHeaderBar}
      title={TEXT.title}
      description={TEXT.description}
      detailPanel={
        <InterviewReplayDetail
          // 移除 InterviewContextPanel 相关 props
          session={state.replayState.viewState.selectedSession}
          // ... 其他 props
        />
      }
    />
  </div>
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/MainScreen.view.tsx \
        src/renderer/features/interview/MainScreen.container.tsx
git commit -m "feat(layout): 将 InterviewContextPanel 移到 InterviewReplayDetail 外部

- 在 MainScreen 中添加 InterviewContextPanel 作为独立顶部栏
- 准备所需的 props 传递给 view"
```

---

## Task 2: 修改 InterviewReplayDetail.tsx

**Files:**
- Modify: `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`

**背景：**
从 InterviewReplayDetail 中移除 InterviewContextPanel 的渲染，因为它已经移到外部。

- [ ] **Step 1: 移除 InterviewContextPanel 相关代码**

```typescript
// 移除以下 import:
import { useInterviewContextSessionController } from '../hooks/useInterviewContextSessionController';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

// 移除 InterviewContextPanel 相关逻辑:
const { interviewContextEnabled } = useSettingsStore();
const { resume, jobDescription, ... } = useInterviewContextSessionController(...);
```

- [ ] **Step 2: 修改渲染部分**

移除 InterviewReplayMetaEditor 中与 InterviewContextPanel 相关的 props 传递：

```tsx
// 移除 InterviewContextPanel 相关 props:
interviewContextEnabled={interviewContextEnabled}
resume={resume}
job={jobDescription}
// ... 等等
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/InterviewReplayDetail.tsx
git commit -m "refactor(interview-detail): 从 InterviewReplayDetail 中移除 InterviewContextPanel

- InterviewContextPanel 已移到 MainScreen 独立渲染"
```

---

## Task 3: 修改 InterviewContextPanelCollapsed 添加紫色竖条

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx`

**背景：**
在标题输入框前添加紫色竖条，与展开态保持一致。

- [ ] **Step 1: 修改布局**

```tsx
// 在标题 input 前添加紫色竖条:
<div className="flex items-center gap-4 px-4 py-3">
  {/* 紫色竖条 */}
  <div className="w-1 h-4 bg-violet-400/85 rounded-full flex-shrink-0" />

  {/* Title Input - Minimal Style */}
  <input
    data-testid="interview-title-input"
    type="text"
    value={sessionTitle}
    onChange={(e) => onSessionTitleChange(e.target.value)}
    placeholder="输入面试标题..."
    className="..."
  />

  {/* Status Badges */}
  <div className="flex items-center gap-2">
    <StatusBadge type="resume" state={resumeState} compact isLoading={resumeStatus === 'loading'} />
    <StatusBadge type="job" state={jobState} compact isLoading={jobStatus === 'loading'} />
  </div>

  {/* Spacer */}
  <div className="flex-1" />

  {/* Action Buttons (保持不变) */}
  <div className="flex items-center gap-2">
    <button type="button" onClick={onToggleCollapse}>
      <ChevronDown className="w-5 h-5" />
    </button>
    <button>Export</button>
    <button>End Interview</button>
  </div>
</div>
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx
git commit -m "style(interview-context): 在折叠态标题前添加紫色竖条"
```

---

## Task 4: 重写 InterviewContextPanelHeader

**Files:**
- Rewrite: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx`

**背景：**
删除"面试上下文"标题区域，改为单行布局：紫色竖条 + 标题 + 状态徽章 + spacer + 操作按钮。

- [ ] **Step 1: 更新 Props 接口**

```typescript
export interface InterviewContextPanelHeaderProps {
  // 标题和状态
  title?: string;
  onTitleChange?: (title: string) => void;
  resumeState: ExtractionState;
  jobState: ExtractionState;
  resumeStatus: 'idle' | 'loading' | 'success' | 'error';
  jobStatus: 'idle' | 'loading' | 'success' | 'error';

  // 操作按钮
  onToggleCollapse: () => void;
  isExpanded: boolean;
  onExport?: () => void;
  onEndInterview?: () => void;

  // i18n
  text?: InterviewContextPanelText;
}
```

- [ ] **Step 2: 重写组件布局**

```tsx
export const InterviewContextPanelHeader: React.FC<InterviewContextPanelHeaderProps> = ({
  title,
  onTitleChange,
  resumeState,
  jobState,
  resumeStatus,
  jobStatus,
  onToggleCollapse,
  isExpanded,
  onExport,
  onEndInterview,
  text = defaultInterviewContextPanelText,
}) => (
  <div className="flex items-center gap-4">
    {/* 左侧：紫色竖条 + 标题输入 */}
    <div className="flex items-center gap-2 flex-shrink-0">
      <div className="w-1 h-4 bg-violet-400/85 rounded-full" />
      <input
        type="text"
        value={title ?? ''}
        onChange={(e) => onTitleChange?.(e.target.value)}
        onBlur={(e) => {
          const trimmed = e.target.value.trim();
          if (trimmed && trimmed !== title) {
            onTitleChange?.(trimmed);
          }
        }}
        placeholder={text.titlePlaceholder}
        className="
          bg-transparent
          border-b border-transparent
          hover:border-zinc-700
          focus:border-violet-500/50 focus:outline-none
          text-zinc-200 font-medium text-base
          px-1 py-0.5 min-w-[200px] max-w-[300px]
          transition-colors
          placeholder:text-zinc-600
        "
      />
    </div>

    {/* 状态徽章 - 完整模式 */}
    <div className="flex items-center gap-2">
      <StatusBadge type="resume" state={resumeState} compact={false} isLoading={resumeStatus === 'loading'} />
      <StatusBadge type="job" state={jobState} compact={false} isLoading={jobStatus === 'loading'} />
    </div>

    {/* Spacer */}
    <div className="flex-1" />

    {/* 操作按钮 */}
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onToggleCollapse}
        className="p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors rounded-lg hover:bg-zinc-800/50"
        title={isExpanded ? "折叠" : "展开"}
      >
        {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
      </button>

      <button
        type="button"
        onClick={onExport}
        disabled={!onExport}
        className="
          rounded-lg px-3 py-1.5 text-xs font-medium
          text-zinc-400 hover:text-zinc-200
          hover:bg-zinc-800/50
          disabled:opacity-50 disabled:cursor-not-allowed
          transition
        "
      >
        {text.exportLabel}
      </button>

      <button
        type="button"
        onClick={onEndInterview}
        className="
          rounded-lg px-3 py-1.5 text-xs font-semibold
          bg-rose-500/20 text-rose-200
          ring-1 ring-rose-500/30
          hover:bg-rose-500/30 hover:text-rose-100
          transition
        "
      >
        {text.endInterviewLabel}
      </button>
    </div>
  </div>
);
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx
git commit -m "refactor(interview-context): 重写 Header 布局

- 删除\"面试上下文\"标题区域
- 改为单行布局：竖条+标题+徽章+spacer+按钮
- 状态徽章使用完整模式显示"
```

---

## Task 5: 更新 InterviewContextPanel

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx`

**背景：**
1. 更新折叠态容器样式
2. 更新展开态使用新的 Header
3. 传递 isExpanded 状态

- [ ] **Step 1: 更新折叠态渲染**

折叠态已经通过 InterviewContextPanelCollapsed 实现，无需更改。

- [ ] **Step 2: 更新展开态渲染**

```tsx
// 展开态容器移除 mb-4 等样式
<div
  data-interview-context-panel
  data-expanded
  className="px-4 py-3"
>
  {/* 使用新的 Header */}
  <InterviewContextPanelHeader
    title={sessionTitle}
    onTitleChange={onSessionTitleChange}
    resumeState={resumeState}
    jobState={jobState}
    resumeStatus={resumeStatus}
    jobStatus={jobStatus}
    onToggleCollapse={handleToggleCollapse}
    isExpanded={true}
    onExport={onExportSession}
    onEndInterview={onEndInterview}
    text={text}
  />

  {/* 内容区域（保持不变） */}
  {showSummary ? (
    <CompactSummaryView ... />
  ) : (
    <InterviewContextPanelInputs ... />
  )}
</div>
```

注意：需要在组件内部计算 resumeState 和 jobState：

```typescript
const resumeState = calculateExtractionState({
  status: resumeStatus,
  hasExtractedInfo: !!resume?.extractedInfo,
  hasContent: hasResumeContent,
});
const jobState = calculateExtractionState({
  status: jobStatus,
  hasExtractedInfo: !!job?.extractedInfo,
  hasContent: hasJobContent,
});
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx
git commit -m "feat(interview-context): 更新 InterviewContextPanel 使用新的 Header

- 传递 isExpanded 状态
- 使用简化后的 Header 布局"
```

---

## Task 6: 运行测试和验证

**Files:**
- All modified files

- [ ] **Step 1: 运行 TypeScript 检查**

```bash
pnpm typecheck
```

Expected: No errors

- [ ] **Step 2: 运行 Lint**

```bash
pnpm lint
```

Expected: No errors

- [ ] **Step 3: 运行测试**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewContext
```

Expected: All tests pass (可能需要更新一些测试)

- [ ] **Step 4: 修复失败的测试**

如果有测试失败，修复 InterviewContextPanelHeader 相关的测试。

- [ ] **Step 5: Commit**

```bash
git commit -m "test(interview-context): 修复测试

- 更新测试以适应新的 Header 布局"
```

---

## 验证清单

完成所有任务后，手动验证以下场景：

1. **布局结构**
   - [ ] InterviewContextPanel 显示在 InterviewReplayDetail 上方
   - [ ] 面板与左侧 Sidebar 顶部平齐
   - [ ] InterviewReplayDetail 内不再渲染 InterviewContextPanel

2. **折叠态显示**
   - [ ] 紫色竖条在标题左侧
   - [ ] 紧凑图标徽章显示正确
   - [ ] 展开按钮在右侧按钮组

3. **展开态显示**
   - [ ] 紫色竖条在标题左侧
   - [ ] 完整徽章（图标+文字）显示正确
   - [ ] 折叠按钮在右侧按钮组（与折叠态位置一致）
   - [ ] 没有"面试上下文"标题区域

4. **交互功能**
   - [ ] 展开/折叠按钮功能正常
   - [ ] 标题输入框在两种状态下可编辑
   - [ ] Export 和 End Interview 按钮功能正常

---

## 注意事项

1. **数据传递**：MainScreen.container.tsx 需要准备所有 InterviewContextPanel 所需的 props
2. **状态管理**：确保编辑状态、提取状态等正确传递
3. **样式一致性**：折叠态和展开态的紫色竖条、标题输入框样式保持一致
4. **测试覆盖**：确保更新后的测试覆盖新的布局
