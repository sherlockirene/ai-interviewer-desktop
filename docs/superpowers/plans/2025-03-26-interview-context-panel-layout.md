# 面试上下文面板布局重构实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 InterviewContextPanel 从问答区卡片内移出作为独立顶部栏，优化折叠态显示为标题+状态徽章+按钮

**Architecture:**
1. 创建独立的 StatusBadge 组件用于状态显示
2. 重写 InterviewContextPanelCollapsed 为水平工具栏布局
3. 修改 InterviewContextPanel 移除卡片样式
4. 调整 InterviewReplayDetail 和 InterviewReplayMetaEditor 布局
5. 更新标题输入框为极简风格

**Tech Stack:** React + TypeScript + Tailwind CSS + Lucide Icons

---

## 文件结构

| 文件 | 变更 | 说明 |
|------|------|------|
| `src/renderer/features/interview/ui/interviewContext/StatusBadge.tsx` | 创建 | 提取状态徽章组件（图标+状态） |
| `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx` | 重写 | 水平工具栏布局，含标题+徽章+按钮 |
| `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx` | 修改 | 移除卡片样式，调整 props 传递 |
| `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx` | 修改 | 标题输入框极简样式 |
| `src/renderer/features/interview/ui/InterviewReplayDetail.tsx` | 修改 | 调整布局结构 |
| `src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx` | 修改 | 移除 InterviewContextPanel 的 mt-4 包装 |

---

## Task 1: 创建 StatusBadge 组件

**Files:**
- Create: `src/renderer/features/interview/ui/interviewContext/StatusBadge.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/index.ts`
- Test: `src/renderer/features/interview/ui/interviewContext/__test__/StatusBadge.test.tsx`

**背景：**
复用 `calculateExtractionState` 和 `stateLabelMap` 逻辑，创建独立的状态徽章组件，支持紧凑模式（仅图标）和完整模式（图标+文字）。

- [ ] **Step 1: 编写 StatusBadge 测试**

```typescript
// src/renderer/features/interview/ui/interviewContext/__test__/StatusBadge.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from '../StatusBadge';
import type { ExtractionState } from '../interviewContextState';

describe('StatusBadge', () => {
  const baseState: ExtractionState = { label: 'extracted', tone: 'success' };

  it('renders resume badge with correct icon in compact mode', () => {
    render(<StatusBadge type="resume" state={baseState} compact />);
    expect(screen.getByTestId('resume-badge')).toBeInTheDocument();
    expect(screen.getByTestId('file-text-icon')).toBeInTheDocument();
  });

  it('renders job badge with correct icon in compact mode', () => {
    render(<StatusBadge type="job" state={baseState} compact />);
    expect(screen.getByTestId('job-badge')).toBeInTheDocument();
    expect(screen.getByTestId('briefcase-icon')).toBeInTheDocument();
  });

  it('shows checkmark for extracted state', () => {
    render(<StatusBadge type="resume" state={baseState} compact />);
    expect(screen.getByTestId('check-icon')).toBeInTheDocument();
  });

  it('shows loading spinner for loading state', () => {
    const loadingState: ExtractionState = { label: 'pending', tone: 'neutral' };
    render(<StatusBadge type="resume" state={loadingState} compact status="loading" />);
    expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
  });

  it('shows full text in non-compact mode', () => {
    render(<StatusBadge type="resume" state={baseState} compact={false} />);
    expect(screen.getByText('简历已提取')).toBeInTheDocument();
  });

  it('applies correct color classes for success tone', () => {
    render(<StatusBadge type="resume" state={baseState} compact />);
    const badge = screen.getByTestId('resume-badge');
    expect(badge).toHaveClass('bg-emerald-500/15');
    expect(badge).toHaveClass('text-emerald-400');
  });

  it('applies correct color classes for error tone', () => {
    const errorState: ExtractionState = { label: 'error', tone: 'error' };
    render(<StatusBadge type="resume" state={errorState} compact />);
    const badge = screen.getByTestId('resume-badge');
    expect(badge).toHaveClass('bg-rose-500/15');
    expect(badge).toHaveClass('text-rose-400');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewContext/__test__/StatusBadge.test.tsx
```

Expected: FAIL - "StatusBadge not defined"

- [ ] **Step 3: 实现 StatusBadge 组件**

```typescript
// src/renderer/features/interview/ui/interviewContext/StatusBadge.tsx
import type React from 'react';
import { FileText, Briefcase, Check, X, Loader2 } from 'lucide-react';
import type { ExtractionState } from './interviewContextState';

export interface StatusBadgeProps {
  type: 'resume' | 'job';
  state: ExtractionState;
  compact?: boolean;
  /** Optional explicit loading status, overrides state's loading inference */
  isLoading?: boolean;
}

const typeConfig = {
  resume: {
    icon: FileText,
    label: '简历',
    testId: 'resume-badge',
  },
  job: {
    icon: Briefcase,
    label: '岗位',
    testId: 'job-badge',
  },
};

const stateLabelMap = {
  extracted: '已提取',
  pending: '待提取',
  notUploaded: '未上传',
  error: '提取失败',
};

const toneClasses = {
  success: 'bg-emerald-500/15 text-emerald-400',
  error: 'bg-rose-500/15 text-rose-400',
  neutral: 'bg-blue-500/15 text-blue-400',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  type,
  state,
  compact = true,
  status = 'idle',
}) => {
  const config = typeConfig[type];
  const Icon = config.icon;
  const toneClass = toneClasses[state.tone];

  const renderStatusIcon = () => {
    if (isLoading) {
      return <Loader2 data-testid="loader-icon" className="w-3 h-3 animate-spin" />;
    }
    if (state.label === 'extracted') {
      return <Check data-testid="check-icon" className="w-3 h-3" />;
    }
    if (state.label === 'error') {
      return <X data-testid="x-icon" className="w-3 h-3" />;
    }
    return null;
  };

  if (compact) {
    return (
      <span
        data-testid={config.testId}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] ${toneClass}`}
        title={`${config.label}: ${stateLabelMap[state.label]}`}
      >
        <Icon data-testid={`${type === 'resume' ? 'file-text' : 'briefcase'}-icon`} className="w-3 h-3" />
        {renderStatusIcon()}
      </span>
    );
  }

  return (
    <span
      data-testid={config.testId}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] ${toneClass}`}
    >
      <Icon className="w-3 h-3" />
      <span>{config.label}{stateLabelMap[state.label]}</span>
      {status === 'loading' && <Loader2 className="w-3 h-3 animate-spin" />}
    </span>
  );
};

export default StatusBadge;
```

- [ ] **Step 4: 更新 index.ts 导出**

```typescript
// src/renderer/features/interview/ui/interviewContext/index.ts
// 添加导出
export { StatusBadge } from './StatusBadge';
export type { StatusBadgeProps } from './StatusBadge';
```

- [ ] **Step 5: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewContext/__test__/StatusBadge.test.tsx
```

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/StatusBadge.tsx \
        src/renderer/features/interview/ui/interviewContext/__test__/StatusBadge.test.tsx \
        src/renderer/features/interview/ui/interviewContext/index.ts
git commit -m "feat(interview-context): 添加 StatusBadge 组件

- 支持紧凑模式(仅图标)和完整模式(图标+文字)
- 支持加载状态显示
- 复用现有 ExtractionState 类型"
```

---

## Task 2: 重写 InterviewContextPanelCollapsed

**Files:**
- Rewrite: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx`
- Test: `src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanelCollapsed.layout.test.tsx`

**背景：**
将折叠态改为水平工具栏布局：标题输入 + 状态徽章 + spacer + 展开/折叠按钮 + Export + End Interview。

- [ ] **Step 1: 编写新布局测试**

```typescript
// src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanelCollapsed.layout.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InterviewContextPanelCollapsed } from '../InterviewContextPanelCollapsed';

describe('InterviewContextPanelCollapsed Layout', () => {
  const defaultProps = {
    sessionTitle: 'Test Interview',
    onSessionTitleChange: vi.fn(),
    resumeStatus: 'success' as const,
    jobStatus: 'idle' as const,
    hasResumeExtractedInfo: true,
    hasJobExtractedInfo: false,
    hasResumeContent: true,
    hasJobContent: false,
    onToggleCollapse: vi.fn(),
    onExportSession: vi.fn(),
    onEndInterview: vi.fn(),
  };

  it('renders title input with minimal style', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    const input = screen.getByTestId('interview-title-input');
    expect(input).toHaveClass('bg-transparent');
    expect(input).toHaveClass('border-b');
    expect(input).toHaveValue('Test Interview');
  });

  it('renders resume and job badges', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    expect(screen.getByTestId('resume-badge')).toBeInTheDocument();
    expect(screen.getByTestId('job-badge')).toBeInTheDocument();
  });

  it('renders expand button', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    expect(screen.getByTestId('expand-button')).toBeInTheDocument();
  });

  it('renders Export button', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    expect(screen.getByText('Export')).toBeInTheDocument();
  });

  it('renders End Interview button', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    expect(screen.getByText('End Interview')).toBeInTheDocument();
  });

  it('calls onToggleCollapse when expand button clicked', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    fireEvent.click(screen.getByTestId('expand-button'));
    expect(defaultProps.onToggleCollapse).toHaveBeenCalled();
  });

  it('calls onExportSession when Export clicked', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    fireEvent.click(screen.getByText('Export'));
    expect(defaultProps.onExportSession).toHaveBeenCalled();
  });

  it('calls onEndInterview when End Interview clicked', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    fireEvent.click(screen.getByText('End Interview'));
    expect(defaultProps.onEndInterview).toHaveBeenCalled();
  });

  it('calls onSessionTitleChange when title edited', () => {
    render(<InterviewContextPanelCollapsed {...defaultProps} />);
    const input = screen.getByTestId('interview-title-input');
    fireEvent.change(input, { target: { value: 'New Title' } });
    expect(defaultProps.onSessionTitleChange).toHaveBeenCalledWith('New Title');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanelCollapsed.layout.test.tsx
```

Expected: FAIL - props 不匹配

- [ ] **Step 3: 重写 InterviewContextPanelCollapsed 组件**

```typescript
// src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx
import type React from 'react';
import { ChevronDown } from 'lucide-react';
import { calculateExtractionState } from './interviewContextState';
import { StatusBadge } from './StatusBadge';
import type { ExtractionStateLabel, ExtractionStateTone } from './interviewContextState';

export interface InterviewContextPanelCollapsedProps {
  sessionTitle: string;
  onSessionTitleChange: (title: string) => void;
  resumeStatus: 'idle' | 'loading' | 'success' | 'error';
  jobStatus: 'idle' | 'loading' | 'success' | 'error';
  hasResumeExtractedInfo: boolean;
  hasJobExtractedInfo: boolean;
  hasResumeContent: boolean;
  hasJobContent: boolean;
  onToggleCollapse: () => void;
  onExportSession?: () => void;
  onEndInterview?: () => void;
}

export const InterviewContextPanelCollapsed: React.FC<
  InterviewContextPanelCollapsedProps
> = ({
  sessionTitle,
  onSessionTitleChange,
  resumeStatus,
  jobStatus,
  hasResumeExtractedInfo,
  hasJobExtractedInfo,
  hasResumeContent,
  hasJobContent,
  onToggleCollapse,
  onExportSession,
  onEndInterview,
}) => {
  const resumeState = calculateExtractionState({
    status: resumeStatus,
    hasExtractedInfo: hasResumeExtractedInfo,
    hasContent: hasResumeContent,
  });
  const jobState = calculateExtractionState({
    status: jobStatus,
    hasExtractedInfo: hasJobExtractedInfo,
    hasContent: hasJobContent,
  });

  return (
    <div
      data-interview-context-panel
      data-collapsed
      className="flex items-center gap-4 px-4 py-3"
    >
      {/* Title Input - Minimal Style */}
      <input
        data-testid="interview-title-input"
        type="text"
        value={sessionTitle}
        onChange={(e) => onSessionTitleChange(e.target.value)}
        placeholder="输入面试标题..."
        className="
          bg-transparent
          border-b border-transparent
          hover:border-zinc-700
          focus:border-violet-500/50 focus:outline-none
          text-zinc-200 font-medium text-base
          px-1 py-0.5 min-w-[200px] max-w-[400px]
          transition-colors
          placeholder:text-zinc-600
        "
      />

      {/* Status Badges */}
      <div className="flex items-center gap-2">
        <StatusBadge type="resume" state={resumeState} compact isLoading={resumeStatus === 'loading'} />
        <StatusBadge type="job" state={jobState} compact isLoading={jobStatus === 'loading'} />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="expand-button"
          onClick={onToggleCollapse}
          className="p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors rounded-lg hover:bg-zinc-800/50"
          title="展开"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onExportSession}
          disabled={!onExportSession}
          className="
            rounded-lg px-3 py-1.5 text-xs font-medium
            text-zinc-400 hover:text-zinc-200
            hover:bg-zinc-800/50
            disabled:opacity-50 disabled:cursor-not-allowed
            transition
          "
        >
          Export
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
          End Interview
        </button>
      </div>
    </div>
  );
};

export default InterviewContextPanelCollapsed;
```

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanelCollapsed.layout.test.tsx
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanelCollapsed.tsx \
        src/renderer/features/interview/ui/interviewContext/__test__/InterviewContextPanelCollapsed.layout.test.tsx
git commit -m "feat(interview-context): 重写折叠态为水平工具栏布局

- 添加标题输入框(极简样式)
- 添加状态徽章组
- 添加操作按钮组(展开/Export/End Interview)
- 使用 flex 布局，自适应间距"
```

---

## Task 3: 修改 InterviewContextPanelHeader

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx`

**背景：**
更新标题输入框样式为极简风格（与折叠态一致）。

- [ ] **Step 1: 更新标题输入框样式**

```typescript
// 在 InterviewContextPanelHeader.tsx 中
// 找到标题 input，替换 className:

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
  className="
    w-full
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

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanelHeader.tsx
git commit -m "style(interview-context): 优化标题输入框样式

- 移除笨重的背景色和圆角
- 改为透明背景+底部细线边框
- hover/focus 时显示边框"
```

---

## Task 4: 修改 InterviewContextPanel

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx`

**背景：**
1. 移除卡片样式（bg-zinc-900/50, ring-1）
2. 更新折叠态 props 传递
3. 添加 sessionTitle, onSessionTitleChange 等 props 到折叠态

- [ ] **Step 1: 修改展开态容器样式**

```typescript
// 找到展开态的容器 div，移除卡片样式
// 旧:
// className="rounded-xl p-4 bg-zinc-900/50 ring-1 ring-white/10"

// 新:
<div
  data-interview-context-panel
  data-expanded
  className="px-4 py-3"
>
```

- [ ] **Step 2: 更新折叠态渲染**

```typescript
// 找到 InterviewContextPanelCollapsed 渲染部分
// 添加新的 props:

if (isCollapsed) {
  return (
    <InterviewContextPanelCollapsed
      sessionTitle={sessionTitle ?? ''}
      onSessionTitleChange={(title) => onSessionTitleChange?.(title)}
      resumeStatus={resumeStatus}
      jobStatus={jobStatus}
      hasResumeExtractedInfo={!!resume?.extractedInfo}
      hasJobExtractedInfo={!!job?.extractedInfo}
      hasResumeContent={hasResumeContent}
      hasJobContent={hasJobContent}
      onToggleCollapse={handleToggleCollapse}
      onExportSession={onExportSession}
      onEndInterview={onEndInterview}
    />
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx
git commit -m "feat(interview-context): 更新 InterviewContextPanel 样式和 props

- 移除展开态的卡片样式
- 更新折叠态 props 传递，支持标题编辑和按钮操作"
```

---

## Task 5: 修改 InterviewReplayMetaEditor

**Files:**
- Modify: `src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx`

**背景：**
移除 InterviewContextPanel 的 `mt-4` 包装，让面板作为独立顶部栏。

- [ ] **Step 1: 修改 InterviewContextPanel 包装**

```typescript
// 找到 InterviewContextPanel 的渲染部分
// 旧:
// <div className="mt-4">
//   <InterviewContextPanel ... />
// </div>

// 新:
<InterviewContextPanel
  resume={resume}
  job={job}
  compactSummary={compactSummary}
  // ... 其他 props 不变
/>
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor.tsx
git commit -m "refactor(interview-context): 移除 InterviewContextPanel 卡片包装

- 让面板作为独立顶部栏显示"
```

---

## Task 6: 验证整体布局

**Files:**
- Verify: `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`

**背景：**
InterviewContextPanel 通过 InterviewReplayMetaEditor 渲染，布局调整已完成。此任务验证最终布局效果。

- [ ] **Step 1: 启动开发服务器验证**

```bash
pnpm dev
```

在浏览器/Electron 中验证：
1. InterviewContextPanel 显示在问答区卡片上方
2. 折叠态显示为水平工具栏
3. 展开态内容区域正确显示
4. 整体布局层级清晰

- [ ] **Step 2: Commit (如果无需修改)**

如果无需修改 InterviewReplayDetail.tsx：
```bash
git commit -m "chore(interview-detail): 验证布局调整完成

- InterviewContextPanel 正确显示为独立顶部栏"
```

---

## Task 7: 运行完整测试套件

**Files:**
- All modified files

- [ ] **Step 1: 运行 typecheck**

```bash
pnpm typecheck
```

Expected: No errors

- [ ] **Step 2: 运行 lint**

```bash
pnpm lint
```

Expected: No errors

- [ ] **Step 3: 运行所有测试**

```bash
pnpm vitest run
```

Expected: All tests pass

- [ ] **Step 4: Commit (如果有测试修复)**

```bash
git commit -m "test(interview-context): 修复相关测试"
```

---

## 验证清单

完成所有任务后，手动验证以下场景：

1. **折叠态显示**
   - [ ] 标题输入框可见，样式极简
   - [ ] 两个状态徽章显示正确（图标+状态指示）
   - [ ] Export 和 End Interview 按钮可见
   - [ ] 展开按钮可见

2. **标题编辑**
   - [ ] 折叠态可直接编辑标题
   - [ ] 展开态也可编辑标题
   - [ ] 编辑后保存正常

3. **状态徽章**
   - [ ] 未上传：灰色，空心图标
   - [ ] 待提取：蓝色，loading 动画
   - [ ] 已提取：绿色，带 checkmark
   - [ ] 提取失败：红色，带 x

4. **展开/折叠**
   - [ ] 点击展开按钮显示完整面板
   - [ ] 点击折叠按钮回到紧凑状态
   - [ ] 展开态徽章显示完整文字

5. **按钮功能**
   - [ ] Export 按钮点击触发导出
   - [ ] End Interview 按钮点击结束面试
   - [ ] 按钮悬停效果正常

---

## 注意事项

1. **颜色一致性**：使用 `emerald-500/15` 和 `blue-500/15` 与现有 Header 保持一致
2. **图标来源**：使用 `lucide-react` 的 `FileText` 和 `Briefcase`
3. **Loading 状态**：确保 `calculateExtractionState` 的 `loading` 状态正确映射到 StatusBadge
4. **响应式**：折叠态在窄屏幕上可能需要 `flex-wrap` 或最小宽度约束

---

## 执行选项

**推荐：Subagent-Driven Development**
- 每个 Task 派遣独立 subagent
- Task 完成后请求 review
- 快速迭代

**备选：Inline Execution**
- 在当前 session 批量执行
- 每 2-3 个 tasks 设置 checkpoint
