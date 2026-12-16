# 面试页面布局优化 Phase 2 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复面试页面布局：添加 ResizableSplitter 支持拖拽调整面试列表宽度，InterviewContextPanel 添加内部滚动，PendingQuestionPanel 悬浮在 StatusBar 上方

**Architecture:** 在 Sidebar 和 Content 之间添加 ResizableSplitter；InterviewContextPanel Header 整合标题输入和按钮；InterviewContextPanel 内容区限制最大高度并内部滚动；PendingQuestionPanel 从 InterviewReplayDetail 移出改为 fixed 悬浮

**Tech Stack:** React + TypeScript + Tailwind CSS + Electron

---

## File Structure

| File | Responsibility |
|------|----------------|
| `ResizableSplitter.tsx` (新) | 可拖拽调整宽度的分割条组件 |
| `MainScreenShell.tsx` | 添加 ResizableSplitter，PendingQuestionPanel 悬浮区域 |
| `InterviewContextPanelHeader.tsx` | 调整按钮顺序 [折叠][Export][End]，添加标题输入 |
| `InterviewContextPanel.tsx` | CompactSummaryView 添加 max-height + overflow-y-auto |
| `InterviewReplayDetail.tsx` | 条件隐藏 MetaEditor，移除 PendingQuestionPanel |
| `MainScreen.view.tsx` | 集成 ResizableSplitter，传递 PendingQuestionPanel 到悬浮层 |

---

## Task 1: 创建 ResizableSplitter 组件

**Files:**
- Create: `src/renderer/features/interview/ui/layout/ResizableSplitter.tsx`

- [ ] **Step 1: 创建 ResizableSplitter 组件**

```tsx
import { useState, useCallback, useEffect } from 'react';

interface ResizableSplitterProps {
  initialWidth?: number; // 百分比 0-100
  minWidth?: number;
  maxWidth?: number;
  onWidthChange?: (widthPercent: number) => void;
}

export const ResizableSplitter: React.FC<ResizableSplitterProps> = ({
  initialWidth = 20,
  minWidth = 15,
  maxWidth = 40,
  onWidthChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [width, setWidth] = useState(initialWidth);

  const handleMouseDown = useCallback(() => {
    setIsDragging(true);
  }, []);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      const newWidth = (e.clientX / window.innerWidth) * 100;
      const clampedWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));
      setWidth(clampedWidth);
      onWidthChange?.(clampedWidth);
    },
    [isDragging, minWidth, maxWidth, onWidthChange]
  );

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div
      onMouseDown={handleMouseDown}
      className={[
        'w-1 cursor-col-resize transition-colors hover:bg-violet-500/50',
        'flex items-center justify-center',
        isDragging ? 'bg-violet-500' : 'bg-transparent',
      ].join(' ')}
      style={{ touchAction: 'none' }}
      data-resizable-splitter
      data-dragging={isDragging}
    >
      <div
        className={[
          'h-8 w-0.5 rounded-full',
          isDragging ? 'bg-violet-400' : 'bg-zinc-600/50',
        ].join(' ')}
      />
    </div>
  );
};

export default ResizableSplitter;
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/layout/ResizableSplitter.tsx
git commit -m "feat(layout): 添加 ResizableSplitter 可拖拽分割组件"
```

---

## Task 2: 修改 InterviewContextPanelHeader 布局

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx:24-139`

- [ ] **Step 1: 重新设计 Header 布局**

```tsx
export const InterviewContextPanelHeader: React.FC<InterviewContextPanelHeaderProps> = ({
  resumeStateLabel,
  resumeStateTone,
  jobStateLabel,
  jobStateTone,
  onToggleCollapse,
  title,
  onTitleChange,
  onExport,
  onEndInterview,
  showActions = false,
  text = defaultInterviewContextPanelText,
}) => (
  <div className="mb-4">
    {/* Title editing row */}
    {showActions && (
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1">
          <label className="sr-only" htmlFor="interview-title">{text.titleLabel}</label>
          <input
            id="interview-title"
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
            className="w-full bg-transparent border-b border-transparent hover:border-zinc-700 focus:border-violet-500/50 focus:outline-none text-zinc-200 font-medium text-base px-1 py-0.5 transition-colors placeholder:text-zinc-600"
          />
        </div>
      </div>
    )}

    {/* Status indicators and action buttons row */}
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <div className="w-1 h-4 bg-violet-400/85 rounded-full" />
        <h2 className="text-zinc-100 font-medium text-sm">{text.panelTitle}</h2>
        <span
          className={`px-1.5 py-0.5 rounded-full text-[10px] ${
            resumeStateTone === 'success'
              ? 'bg-emerald-500/15 text-emerald-400'
              : resumeStateTone === 'error'
                ? 'bg-red-500/15 text-red-400'
                : 'bg-zinc-800 text-zinc-400'
          }`}
        >
          {text.resumePrefix}{resumeStateLabel}
        </span>
        <span
          className={`px-1.5 py-0.5 rounded-full text-[10px] ${
            jobStateTone === 'success'
              ? 'bg-blue-500/15 text-blue-400'
              : jobStateTone === 'error'
                ? 'bg-red-500/15 text-red-400'
                : 'bg-zinc-800 text-zinc-400'
          }`}
        >
          {text.jobPrefix}{jobStateLabel}
        </span>
      </div>

      {/* Action buttons - 按钮顺序: [折叠] [Export] [End] */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          data-collapse-toggle
          className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors"
          aria-label="折叠"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
          </svg>
        </button>

        {showActions && (
          <>
            <button
              type="button"
              onClick={onExport}
              disabled={!onExport}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700/40 hover:text-zinc-100 disabled:opacity-50 transition"
            >
              {text.exportLabel}
            </button>
            <button
              type="button"
              onClick={onEndInterview}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-rose-500/20 text-rose-200 ring-1 ring-rose-300/40 hover:bg-rose-500/30 hover:text-rose-100 transition"
            >
              {text.endInterviewLabel}
            </button>
          </>
        )}
      </div>
    </div>
  </div>
);
```

- [ ] **Step 2: 运行测试验证**

```bash
pnpm test --run src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanelHeader.text.test.tsx
```

Expected: 测试通过（文本和按钮渲染正确）

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx
pnpm typecheck && pnpm lint && git commit -m "feat(layout): InterviewContextPanelHeader 调整按钮顺序为[折叠][Export][End]"
```

---

## Task 3: InterviewContextPanel 添加最大高度和滚动

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx:279-391`

- [ ] **Step 1: 修改展开态容器样式**

```tsx
// 修改展开态容器，添加最大高度和内部滚动
<div
  data-interview-context-panel
  data-expanded
  className="max-h-[35vh] overflow-y-auto px-4 py-3"
>
  <InterviewContextPanelHeader ... />

  {showSummary ? (
    <CompactSummaryView ... />
  ) : (
    <>
      <InterviewContextPanelInputs ... />
      {/* Extraction buttons */}
      ...
    </>
  )}
</div>
```

- [ ] **Step 2: 运行测试验证**

```bash
pnpm test --run src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanel.rendering.test.tsx
```

Expected: 测试通过

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx
pnpm typecheck && pnpm lint && git commit -m "fix(layout): InterviewContextPanel 添加最大高度35vh和内部滚动"
```

---

## Task 4: InterviewReplayDetail 移除 PendingQuestionPanel 和条件隐藏 MetaEditor

**Files:**
- Modify: `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`

- [ ] **Step 1: 添加 interviewContextEnabled prop**

在 InterviewReplayDetailProps 中添加：
```tsx
export interface InterviewReplayDetailProps {
  // ... 现有 props
  /** Whether interview context panel is enabled */
  interviewContextEnabled?: boolean;
}
```

- [ ] **Step 2: 条件渲染 MetaEditor 和移除 PendingQuestionPanel**

```tsx
export const InterviewReplayDetail = ({
  // ... 其他 props
  interviewContextEnabled = false,
  ...
}: InterviewReplayDetailProps) => {
  // ... handlers

  return (
    <section
      className={[
        'flex h-full w-full flex-col rounded-2xl px-3 pt-3 backdrop-blur',
        UI_SURFACE.surface1,
        UI_SURFACE.ring,
        UI_SURFACE.shadow,
      ].join(' ')}
    >
      <div
        data-testid="replay-scroll-area"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1 pb-3"
      >
        {session ? (
          <div className="flex min-h-full flex-1 flex-col gap-3">
            {/* 当 InterviewContextPanel 开启时隐藏 MetaEditor */}
            {!interviewContextEnabled && (
              <InterviewReplayMetaEditor
                session={session}
                text={{ header: TEXT.header, form: TEXT.form }}
                onExportSession={onExportSession}
                onUpdateSession={onUpdateSession}
              />
            )}
            <InterviewReplayCardSearch ... />
            <InterviewReplayOverlaySection ... />
          </div>
        ) : (
          <InterviewReplayEmptyState ... />
        )}
      </div>
      {/* PendingQuestionPanel 已移除 - 移到 MainScreenShell 悬浮层 */}
    </section>
  );
};
```

- [ ] **Step 3: 移除 PendingQuestionPanel 相关代码**

删除：
- PendingQuestionPanel 导入
- 所有 pending 相关的 props (pendingSttState, pendingPartialTranscript 等)
- 所有 pending 相关的 handler 函数
- PendingQuestionPanel JSX

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/InterviewReplayDetail.tsx
pnpm typecheck && pnpm lint && git commit -m "refactor(layout): InterviewReplayDetail 条件隐藏 MetaEditor，移除 PendingQuestionPanel"
```

---

## Task 5: MainScreenShell 添加 ResizableSplitter 和 PendingQuestionPanel 悬浮区

**Files:**
- Modify: `src/renderer/features/interview/ui/layout/MainScreenShell.tsx`

- [ ] **Step 1: 扩展 MainScreenShellProps**

```tsx
type MainScreenShellProps = {
  isReplayListCollapsed: boolean;
  sidebar: ReactNode;
  content: ReactNode;
  statusBar: ReactNode;
  pendingQuestion: ReactNode; // 新增
  dialogs: ReactNode;
  quickControls: ReactNode;
  notifications: ReactNode;
  sidebarWidthPercent?: number; // 新增
  onSidebarWidthChange?: (widthPercent: number) => void; // 新增
};
```

- [ ] **Step 2: 修改 MainScreenShell 渲染**

```tsx
export const MainScreenShell = ({
  isReplayListCollapsed,
  sidebar,
  content,
  statusBar,
  pendingQuestion,
  dialogs,
  quickControls,
  notifications,
  sidebarWidthPercent = 20,
  onSidebarWidthChange,
}: MainScreenShellProps) => {
  const [startupUiScale] = useState(() => resolveMainScreenStartupScaleFromWindow());
  const compensatedWidthVw = Number((100 / startupUiScale).toFixed(2));
  const compensatedHeightVh = Number((100 / startupUiScale).toFixed(2));

  return (
    <main
      className={[
        'app-drag relative flex h-screen w-screen flex-col pt-6',
        UI_SURFACE.surface0,
      ].join(' ')}
      style={{
        zoom: startupUiScale,
        width: `${compensatedWidthVw}vw`,
        height: `${compensatedHeightVh}vh`,
      }}
    >
      <div className="flex min-h-0 flex-1 px-6">
        {/* Sidebar with dynamic width */}
        <div
          className={[
            'app-no-drag h-full transition-none',
            isReplayListCollapsed ? 'w-0' : '',
          ].join(' ')}
          style={{
            width: isReplayListCollapsed ? undefined : `${sidebarWidthPercent}%`,
          }}
        >
          {sidebar}
        </div>

        {/* ResizableSplitter - 只在 sidebar 展开时显示 */}
        {!isReplayListCollapsed && (
          <ResizableSplitter
            initialWidth={sidebarWidthPercent}
            minWidth={15}
            maxWidth={40}
            onWidthChange={onSidebarWidthChange}
          />
        )}

        {/* Content area */}
        <div className="app-no-drag flex min-w-0 flex-1 flex-col">
          {content}
        </div>
      </div>

      {/* StatusBar at bottom */}
      <div className="app-no-drag w-full mt-auto">{statusBar}</div>

      {/* PendingQuestionPanel - 悬浮在 StatusBar 上方 */}
      <div className="app-no-drag fixed bottom-12 left-0 right-0 z-30 px-6">
        <div className="ml-auto mr-0" style={{ marginLeft: `${sidebarWidthPercent}%` }}>
          {pendingQuestion}
        </div>
      </div>

      {dialogs}
      {quickControls}
      {notifications}
    </main>
  );
};
```

- [ ] **Step 3: 导入 ResizableSplitter**

```tsx
import { ResizableSplitter } from './ResizableSplitter';
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/layout/MainScreenShell.tsx
git add src/renderer/features/interview/ui/layout/ResizableSplitter.tsx
pnpm typecheck && pnpm lint && git commit -m "feat(layout): MainScreenShell 添加 ResizableSplitter 和 PendingQuestionPanel 悬浮区"
```

---

## Task 6: MainScreen.view.tsx 集成修改

**Files:**
- Modify: `src/renderer/features/interview/MainScreen.view.tsx`

- [ ] **Step 1: 添加 sidebarWidth 状态**

```tsx
import { useState } from 'react';

export function MainScreenView({ state, interviewContext }: MainScreenViewProps) {
  const [sidebarWidthPercent, setSidebarWidthPercent] = useState(20);

  // ...
}
```

- [ ] **Step 2: 创建 PendingQuestionPanel 元素**

在 MainScreenView 内部创建：
```tsx
const pendingQuestionPanel = (
  <PendingQuestionPanel
    pendingQuestion={state.overlayViewState.pendingQuestion}
    selectedSessionId={state.replayState.viewState.selectedSession?.id ?? null}
    sttState={getPendingSttState(state.viewState)}
    partialTranscript={state.viewState.stt.partialText ?? null}
    finalTranscript={state.viewState.stt.finalText ?? null}
    sttAudioLevel={state.viewState.stt.audioLevel}
    sttSpeechActive={state.viewState.stt.speechActive}
    sttWindowBufferedSec={state.viewState.stt.windowBufferedSec ?? 0}
    sttWindowDurationSec={
      state.viewState.stt.windowDurationSec ??
      state.sttSentenceWindowSec ??
      state.sttProviderCapability.maxWindowSec ??
      60
    }
    sttProviderId={state.sttProvider ?? undefined}
    sttCommitInFlight={state.overlayViewState.stt.commitInFlight ?? false}
    sttCommitFailed={state.overlayViewState.stt.commitFailed ?? false}
    sttControlEnabled={state.sttControlEnabled}
    sttControlHint={state.sttControlHint}
    onChange={(text) => state.handleUserAction({ type: 'SET_PENDING_QUESTION', text, source: 'user' })}
    onGetAnswer={(text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      state.handleUserAction({ type: 'AI_REQUEST_ANSWER', question: trimmed, forceCreateCard: true });
      state.handleUserAction({ type: 'DISMISS_PENDING_QUESTION' });
    }}
    onToggleStt={state.quickControlHandlers.onToggleStt}
    onCommitWindow={() => state.handleUserAction({ type: 'STT_WINDOW_COMMIT' })}
    onPreviewAudio={(input) => {
      if (input?.mode === undefined && input?.startSeconds === undefined) {
        state.handleUserAction({ type: 'STT_WINDOW_PREVIEW' });
        return;
      }
      state.handleUserAction({ type: 'STT_WINDOW_PREVIEW', mode: input?.mode, startSeconds: input?.startSeconds });
    }}
    onDebugRefineNow={() => state.handleUserAction({ type: 'STT_WINDOW_DEBUG_REFINE' })}
    onOverwrite={(text) => state.handleUserAction({ type: 'SET_PENDING_QUESTION', text, source: 'user' })}
    onMerge={(text) => state.handleUserAction({ type: 'SET_PENDING_QUESTION', text, source: 'user' })}
    onClear={() => state.handleUserAction({ type: 'DISMISS_PENDING_QUESTION' })}
    onUndo={() => state.replayState.onUndoSttAppend?.()}
    onResetTranscript={() => {
      state.replayState.onResetTranscript();
      state.handleUserAction({ type: 'CLEAR_STT_TRANSCRIPT' });
    }}
  />
);
```

- [ ] **Step 3: 更新 MainScreenShell 调用**

```tsx
return (
  <MainScreenShell
    isReplayListCollapsed={state.isReplayListCollapsed}
    sidebarWidthPercent={sidebarWidthPercent}
    onSidebarWidthChange={setSidebarWidthPercent}
    sidebar={...}
    content={
      <div className="flex flex-col h-full gap-4">
        {interviewContext.interviewContextEnabled && (
          <InterviewContextPanel ... />
        )}
        <MainScreenPanels
          ...
          detailPanel={
            <InterviewReplayDetail
              ...
              interviewContextEnabled={interviewContext.interviewContextEnabled}
              // 移除所有 pending 相关的 props
            />
          }
        />
      </div>
    }
    statusBar={...}
    pendingQuestion={pendingQuestionPanel}
    dialogs={...}
    quickControls={...}
    notifications={...}
  />
);
```

- [ ] **Step 4: 从 InterviewReplayDetail props 中移除 pending 相关属性**

移除传递给 InterviewReplayDetail 的：
- pendingSttState
- pendingPartialTranscript
- pendingFinalTranscript
- pendingSttWindowBufferedSec
- pendingSttWindowDurationSec
- pendingSttControlEnabled
- pendingSttControlHint
- sttProviderId
- onTogglePendingStt
- onResetTranscript
- onUndoSttAppend

- [ ] **Step 5: 导入 PendingQuestionPanel**

```tsx
import { PendingQuestionPanel } from './ui/PendingQuestionPanel';
import { getPendingSttState } from './container'; // 如果已存在
```

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/interview/MainScreen.view.tsx
pnpm typecheck && pnpm lint && git commit -m "feat(layout): MainScreen.view 集成 ResizableSplitter 和悬浮 PendingQuestionPanel"
```

---

## Task 7: 运行完整验证

- [ ] **Step 1: TypeScript 类型检查**

```bash
pnpm typecheck
```

Expected: 无错误

- [ ] **Step 2: Lint 检查**

```bash
pnpm lint
```

Expected: 无错误

- [ ] **Step 3: 运行测试**

```bash
pnpm test --run src/renderer/features/interview
```

Expected: 所有测试通过

- [ ] **Step 4: 最终提交（如有未提交更改）**

```bash
git status
# 如有更改则提交
git add -A && git commit -m "feat(layout): 完成面试页面布局优化 Phase 2"
```

---

## 测试验证清单

手动测试场景：

1. **ResizableSplitter**
   - [ ] 可以拖拽调整面试列表宽度
   - [ ] 最小宽度 15%，最大宽度 40%
   - [ ] 拖拽时有视觉反馈

2. **InterviewContextPanel Header**
   - [ ] 按钮顺序：[折叠][Export][End Interview]
   - [ ] 标题输入在左侧
   - [ ] 简历/岗位状态在中间

3. **InterviewContextPanel 展开态**
   - [ ] 最大高度 35vh
   - [ ] 内容超出时可内部滚动
   - [ ] 不挤压左侧面试列表

4. **InterviewReplayDetail**
   - [ ] InterviewContextPanel 开启时隐藏 MetaEditor
   - [ ] InterviewContextPanel 关闭时显示 MetaEditor
   - [ ] 卡片区域可滚动

5. **PendingQuestionPanel**
   - [ ] 悬浮在 StatusBar 上方
   - [ ] 不随 InterviewReplayDetail 滚动
   - [ ] 左侧对齐面试列表右侧

6. **StatusBar**
   - [ ] 固定在 App 最底部
   - [ ] 不被任何内容覆盖
