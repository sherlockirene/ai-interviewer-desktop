# UI/UX 优化实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复5个UI/UX问题：面试详情页状态同步、顶部空间优化、提词器滚动冲突、提词器移除thinking内容、Pending Question工具栏位置调整。

**Architecture:** 通过修改现有组件的props传递、CSS样式调整和布局重构来解决问题，保持向后兼容。

**Tech Stack:** React, TypeScript, Tailwind CSS

---

## 文件结构概览

| 文件 | 职责 | 修改类型 |
|------|------|----------|
| `InterviewContextPanelCollapsed.tsx` | 折叠状态面板，显示状态摘要 | 修改props和状态计算逻辑 |
| `InterviewContextPanel.tsx` | 主面板，协调折叠/展开状态 | 修改collapsed状态传递 |
| `InterviewContextPanelHeader.tsx` | 面板头部，显示状态标签 | 可能需添加标题栏元素 |
| `InterviewReplayMetaEditor.tsx` | 面试详情元数据编辑器 | 修改布局，整合标题栏 |
| `TeleprompterPanel.tsx` | 提词器面板 | 移除reasoning显示，添加滚动隔离 |
| `InterviewReplayOverlaySection.tsx` | 提词器布局容器 | 检查滚动行为 |
| `PendingQuestionEditor.tsx` | 问题编辑器工具栏 | 调整工具栏位置样式 |

---

## 任务1: 修复面试详情页折叠状态显示不一致

**问题**: 折叠时显示"已提取简历和岗位信息[已就绪]"，但展开后状态可能不同（如提取失败时）

**根因**: `InterviewContextPanelCollapsed` 使用简化的 `hasExtractedData` 判断，而展开视图使用更详细的 `resumeStatus`/`jobStatus` + `extractedInfo` 判断

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx:1-80`
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx:240-248`
- Test: `src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanel.interaction.test.tsx`

### Task 1.1: 更新 InterviewContextPanelCollapsed Props

- [ ] **Step 1: 添加详细状态props到Collapsed组件**

```typescript
// 在 InterviewContextPanelCollapsed.tsx 修改 Props 接口
export interface InterviewContextPanelCollapsedProps {
  resumeStatus: 'idle' | 'loading' | 'success' | 'error';
  jobStatus: 'idle' | 'loading' | 'success' | 'error';
  hasResumeExtractedInfo: boolean;
  hasJobExtractedInfo: boolean;
  hasResumeContent: boolean;
  hasJobContent: boolean;
  onToggleCollapse: () => void;
}
```

- [ ] **Step 2: 在组件内部计算显示状态**

```typescript
// 在 InterviewContextPanelCollapsed 组件内
const getResumeState = () => {
  if (resumeStatus === 'error') return { label: '提取失败', tone: 'error' as const };
  if (hasResumeExtractedInfo) return { label: '已提取', tone: 'success' as const };
  if (hasResumeContent) return { label: '待提取', tone: 'neutral' as const };
  return { label: '未上传', tone: 'neutral' as const };
};

const getJobState = () => {
  if (jobStatus === 'error') return { label: '提取失败', tone: 'error' as const };
  if (hasJobExtractedInfo) return { label: '已提取', tone: 'success' as const };
  if (hasJobContent) return { label: '待提取', tone: 'neutral' as const };
  return { label: '未上传', tone: 'neutral' as const };
};

const resumeState = getResumeState();
const jobState = getJobState();
const allReady = resumeState.tone === 'success' && jobState.tone === 'success';
const hasError = resumeState.tone === 'error' || jobState.tone === 'error';
```

- [ ] **Step 3: 更新UI显示逻辑**

```typescript
// 替换原有逻辑
<div>
  <h3 className="text-zinc-200 font-medium text-sm">面试上下文</h3>
  <p className="text-zinc-500 text-xs">
    {hasError
      ? '部分提取失败，请检查'
      : allReady
        ? '已提取简历和岗位信息'
        : hasResumeContent && hasJobContent
          ? '待提取信息'
          : '请上传简历和岗位描述'}
  </p>
</div>

// 状态标签
{allReady && (
  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs">
    已就绪
  </span>
)}
{hasError && (
  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 text-xs">
    提取失败
  </span>
)}
```

- [ ] **Step 4: 更新 InterviewContextPanel 传递新props**

```typescript
// 在 InterviewContextPanel.tsx 的 collapsed 渲染部分
<InterviewContextPanelCollapsed
  resumeStatus={resumeStatus}
  jobStatus={jobStatus}
  hasResumeExtractedInfo={!!resume?.extractedInfo}
  hasJobExtractedInfo={!!job?.extractedInfo}
  hasResumeContent={hasResumeContent}
  hasJobContent={hasJobContent}
  onToggleCollapse={handleToggleCollapse}
/>
```

- [ ] **Step 5: 运行测试确保无回归**

Run: `pnpm vitest src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanel.interaction.test.tsx --run`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/
git commit -m "fix(interview-context): 修复折叠状态与展开状态不一致的问题

- 添加详细状态props到Collapsed组件
- 使用与展开视图一致的逻辑计算状态
- 支持错误状态显示"
```

---

## 任务2: 优化顶部空间布局 - 整合标题栏到面试上下文面板

**问题**: 顶部有[标题][Export][End Interview]，下面又有面试上下文面板，空间臃肿

**方案**: 将标题栏整合到面试上下文面板Header中，或让面试上下文面板折叠状态承载这些操作

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx`
- Modify: `src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx:191-237`

### Task 2.1: 扩展 InterviewContextPanelHeader 支持标题编辑

- [ ] **Step 1: 更新 InterviewContextPanelHeader Props**

```typescript
// 在 InterviewContextPanelHeader.tsx 添加新props
export interface InterviewContextPanelHeaderProps {
  // 原有props
  resumeStateLabel: string;
  resumeStateTone: 'error' | 'success' | 'neutral';
  jobStateLabel: string;
  jobStateTone: 'error' | 'success' | 'neutral';
  onToggleCollapse: () => void;
  // 新增props
  title?: string;
  onTitleChange?: (title: string) => void;
  onExport?: () => void;
  onEndInterview?: () => void;
  showActions?: boolean;
}
```

- [ ] **Step 2: 在Header中添加标题编辑和操作按钮**

```typescript
// 重构Header布局
return (
  <div className="mb-4">
    {/* 第一行：标题编辑 + 操作按钮 */}
    <div className="flex items-center gap-3 mb-3">
      <div className="flex-1">
        <label className="sr-only" htmlFor="interview-title">面试标题</label>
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
          placeholder="输入面试标题..."
          className="w-full rounded-lg px-3 py-1.5 text-base font-semibold bg-zinc-800/50 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500/30"
        />
      </div>
      {showActions && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onExport}
            disabled={!onExport}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700/40 hover:text-zinc-100 disabled:opacity-50 transition"
          >
            Export
          </button>
          <button
            type="button"
            onClick={onEndInterview}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-rose-500/20 text-rose-200 ring-1 ring-rose-300/40 hover:bg-rose-500/30 hover:text-rose-100 transition"
          >
            End Interview
          </button>
        </div>
      )}
    </div>
    {/* 原有状态标签 */}
    <div className="flex items-center justify-between">
      {/* ...原有状态标签代码... */}
    </div>
  </div>
);
```

- [ ] **Step 3: 更新 InterviewContextPanel 传递新props**

```typescript
// 在 InterviewContextPanel.tsx 的展开视图渲染中
<InterviewContextPanelHeader
  resumeStateLabel={resumeStateLabel}
  resumeStateTone={resumeStateTone}
  jobStateLabel={jobStateLabel}
  jobStateTone={jobStateTone}
  onToggleCollapse={handleToggleCollapse}
  // 新增
  title={sessionTitle}
  onTitleChange={onTitleChange}
  onExport={onExportSession}
  onEndInterview={onEndInterview}
  showActions={true}
/>
```

- [ ] **Step 4: 更新 InterviewContextPanel Props 添加标题相关**

```typescript
export type InterviewContextPanelProps = {
  // ...原有props
  sessionTitle?: string;
  onSessionTitleChange?: (title: string) => void;
  onExportSession?: () => void;
  onEndInterview?: () => void;
};
```

- [ ] **Step 5: 修改 InterviewReplayMetaEditor 隐藏原有标题栏**

```typescript
// 在 InterviewReplayMetaEditor.tsx 中，当 interviewContextEnabled 为 true 时，不渲染原有标题栏
return (
  <>
    {/* 只在面试上下文禁用或未启用时显示原有标题栏 */}
    {!interviewContextEnabled && (
      <div className="flex items-center gap-3">
        {/* 原有标题栏代码 */}
      </div>
    )}
    {/* Interview Context Panel */}
    {interviewContextEnabled && (
      <div className="mt-4">
        <InterviewContextPanel
          // ...原有props
          sessionTitle={session.title}
          onSessionTitleChange={(title) => onUpdateSession({ title })}
          onExportSession={onExportSession}
          onEndInterview={() => {/* 处理结束面试 */}}
        />
      </div>
    )}
  </>
);
```

- [ ] **Step 6: 运行相关测试**

Run: `pnpm vitest src/renderer/features/interview/ui/interviewContext/__test__/ --run`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/ src/renderer/features/replay/ui/InterviewReplay/detail/
git commit -m "feat(interview-context): 将标题栏整合到面试上下文面板

- InterviewContextPanelHeader 支持标题编辑和操作按钮
- 面试上下文面板折叠状态显示操作入口
- 启用面试上下文时隐藏原有标题栏"
```

---

## 任务3: 修复提词器滚动事件冲突

**问题**: 侧边提词器滚动时"吃掉"整个页面的滚动事件

**方案**: 添加 `overscroll-behavior: contain` 防止滚动链传播

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx:188-206`
- Modify: `src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx:102-111` (teleprompter模式容器)

### Task 3.1: 添加滚动隔离样式

- [ ] **Step 1: 在 TeleprompterPanel 添加 overscroll-behavior**

```typescript
// 修改 TeleprompterPanel.tsx 中的滚动容器
<div
  ref={scrollRef}
  className={[
    'h-full overflow-y-auto bg-transparent',
    'flex flex-col items-center',
    'px-4 py-6',
    fontClass,
    lineClass,
    className ?? '',
  ].join(' ')}
  style={{
    width: '100%',
    maxWidth: `${width}px`,
    margin: '0 auto',
    overscrollBehavior: 'contain', // 防止滚动链传播
  }}
  onMouseEnter={handleMouseEnter}
  onMouseLeave={handleMouseLeave}
>
```

- [ ] **Step 2: 在 InterviewReplayOverlaySection teleprompter容器添加滚动隔离**

```typescript
// 在 InterviewReplayOverlaySection.tsx teleprompter模式
<div
  className={[
    'relative flex flex-col rounded-2xl',
    'w-80 min-w-0 flex-none',
    UI_SURFACE.surface1,
    UI_SURFACE.ring,
  ].join(' ')}
  style={{ overscrollBehavior: 'contain' }}
>
```

- [ ] **Step 3: 检查focus模式下的滚动容器**

```typescript
// 确保focus模式的滚动容器也有隔离
<div className="relative flex-1 overflow-hidden" style={{ overscrollBehavior: 'contain' }}>
```

- [ ] **Step 4: 运行测试**

Run: `pnpm vitest src/renderer/features/interview/ui/answerArea/teleprompter/__test__/ --run`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx
git commit -m "fix(teleprompter): 添加滚动隔离防止事件冲突

- 在 TeleprompterPanel 添加 overscroll-behavior: contain
- 在 teleprompter 模式容器添加滚动隔离
- 防止提词器滚动影响主页面滚动"
```

---

## 任务4: 提词器移除 Thinking 内容显示

**问题**: 提词器不需要显示thinking内容，只需要正文

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx:230-252`

### Task 4.1: 移除 Reasoning 部分

- [ ] **Step 1: 删除或注释掉 Reasoning 显示代码**

```typescript
// 删除整个 reasoning 显示块（约230-252行）
// 原有代码:
// {/* Reasoning - Thinking process */}
// {hasReasoning ? (
//   <div className="mb-6">
//     ...
//   </div>
// ) : null}
```

- [ ] **Step 2: 清理未使用的变量**

```typescript
// 检查是否 hasReasoning 和 reasoningText 仍在使用
// 如果只在被删除的代码中使用，可以移除
// const hasReasoning = reasoningText.trim().length > 0; // 删除
```

- [ ] **Step 3: 运行测试**

Run: `pnpm vitest src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterPanel.behavior.test.tsx --run`
Expected: PASS (确保没有测试依赖reasoning显示)

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx
git commit -m "feat(teleprompter): 移除提词器中的thinking内容显示

- 删除 reasoning/thinking 部分的显示
- 提词器现在只显示summary、keyPoints和explanation"
```

---

## 任务5: 调整 Pending Question 工具栏位置

**问题**: 底部工具栏太靠中间，应该更靠下方

**Files:**
- Modify: `src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx:124-126`

### Task 5.1: 调整工具栏样式

- [ ] **Step 1: 修改工具栏容器样式**

```typescript
// 原代码 (约124-126行):
// <div className="mt-1 flex items-center justify-between border-t border-border/50 pt-2">

// 修改为:
<div
  data-testid="pending-question-toolbar"
  className="mt-auto flex items-center justify-between border-t border-border/50 pt-2 pb-1"
>
```

- [ ] **Step 2: 检查父容器是否有padding影响**

查看 `PendingQuestionPanel.tsx` 中 toolbar 的父容器，确保没有过多的底部padding。

```typescript
// 在 PendingQuestionPanel.tsx 检查 SttCapturePanel 下方的 toolbar 区域
// 可能需要调整外层容器的 padding
```

- [ ] **Step 3: 如有需要调整外层容器**

```typescript
// 在 PendingQuestionPanel.tsx 约408行附近
{showCapturePanel ? (
  <div className="border-t border-zinc-700/45 px-3 pb-1 pt-1.5"> {/* 减小pb-0.5为pb-1 */}
```

- [ ] **Step 4: 运行测试**

Run: `pnpm vitest src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.behavior.test.tsx --run`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx
git commit -m "fix(pending-question): 调整工具栏位置更靠底部

- 使用 mt-auto 让工具栏更靠近底部
- 减少底部间距"
```

---

## 验证和回归测试

- [ ] **Step 1: 运行所有相关测试**

```bash
pnpm vitest src/renderer/features/interview/ui/interviewContext/__test__/ --run
pnpm vitest src/renderer/features/interview/ui/answerArea/teleprompter/__test__/ --run
pnpm vitest src/renderer/features/interview/ui/pendingQuestionPanel/__test__/ --run
pnpm vitest src/renderer/features/replay/ui/InterviewReplay/detail/__test__/ --run
```

- [ ] **Step 2: 运行类型检查**

```bash
pnpm typecheck
```

- [ ] **Step 3: 运行lint检查**

```bash
pnpm lint
```

- [ ] **Step 4: 最终提交**

```bash
git add .
git commit -m "chore: UI/UX优化完成

- 修复面试详情页折叠状态显示不一致
- 顶部空间优化，标题栏整合到面试上下文面板
- 提词器滚动事件冲突修复
- 提词器移除thinking内容显示
- Pending Question工具栏位置调整"
```

---

## 实施顺序建议

1. **任务4** (最简单) - 提词器移除thinking
2. **任务5** (简单) - 工具栏位置调整
3. **任务3** (简单) - 提词器滚动隔离
4. **任务1** (中等) - 状态显示修复
5. **任务2** (复杂) - 顶部布局重构

每个任务可以独立实施，但建议按此顺序以减少冲突。
