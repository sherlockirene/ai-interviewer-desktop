# Dock 风格卡片时间线实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将卡片时间线导航升级为 Dock 风格悬停放大效果，当前卡片显著标识。

**Architecture:** 将 `CardViewport.tsx` 中内联时间线替换为独立 `DockTimeline` 组件。新增纯函数模块 `dockScale.ts` 计算悬停放大比例，`DockTimelineTooltip.tsx` 处理悬停提示浮层。所有放大效果通过 CSS `transform: scale()` + `transition` 实现，无 `requestAnimationFrame`。

**Tech Stack:** React 18, TypeScript, TailwindCSS, Vitest (jsdom), Storybook

---

### 文件清单

| 操作 | 文件路径 | 职责 |
|------|----------|------|
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/dockScale.ts` | 纯函数：根据悬停位置计算节点放大比例 |
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/__test__/dockScale.test.ts` | 放大计算单元测试 |
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/DockTimelineTooltip.tsx` | 悬停提示浮层组件 |
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/__test__/DockTimelineTooltip.test.tsx` | 浮层组件单元测试 |
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx` | Dock 风格时间线主组件 |
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx` | 时间线组件行为测试 |
| 新增 | `src/renderer/features/interview/ui/interviewOverlay/__storybooks__/DockTimeline.stories.tsx` | Storybook 故事 |
| 修改 | `src/renderer/features/interview/ui/interviewOverlay/CardViewport.tsx` | 替换内联时间线为 `<DockTimeline />` |
| 修改 | `src/renderer/features/interview/ui/interviewOverlay/__test__/CardViewport.timeline.test.tsx` | 更新现有测试以适配新 DOM 结构 |

---

### Task 1: 放大计算纯函数（红 → 绿 → 重构）

**Files:**
- Create: `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/dockScale.ts`
- Test: `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/__test__/dockScale.test.ts`

- [ ] **Step 1: 创建测试目录结构**

创建目录 `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/__test__/`

- [ ] **Step 2: 写失败的测试**

```typescript
// dockTimeline/utils/__test__/dockScale.test.ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { calculateNodeScale } from '../dockScale';

describe('calculateNodeScale', () => {
  it('returns 1.8x for the hovered node itself', () => {
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 5 })).toBe(1.8);
  });

  it('returns 1.5x for adjacent nodes (distance 1)', () => {
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 4 })).toBe(1.5);
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 6 })).toBe(1.5);
  });

  it('returns 1.2x for nodes at distance 2', () => {
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 3 })).toBe(1.2);
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 7 })).toBe(1.2);
  });

  it('returns 1.0x for nodes at distance 3+', () => {
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 2 })).toBe(1.0);
    expect(calculateNodeScale({ hoverIndex: 5, nodeIndex: 8 })).toBe(1.0);
  });

  it('returns 1.0x for all nodes when no hover', () => {
    expect(calculateNodeScale({ hoverIndex: null, nodeIndex: 0 })).toBe(1.0);
    expect(calculateNodeScale({ hoverIndex: null, nodeIndex: 5 })).toBe(1.0);
  });

  it('clamps hoverIndex within valid range', () => {
    expect(calculateNodeScale({ hoverIndex: -1, nodeIndex: 0 })).toBe(1.0);
    expect(calculateNodeScale({ hoverIndex: 100, nodeIndex: 0 })).toBe(1.0);
  });
});
```

- [ ] **Step 3: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/__test__/dockScale.test.ts
```
预期：FAIL — "cannot find module '../dockScale'"

- [ ] **Step 4: 实现最小代码**

```typescript
// dockTimeline/utils/dockScale.ts
/**
 * 根据鼠标悬停位置计算单个节点的放大比例。
 * 使用离散阶梯映射，模拟 macOS Dock 放大效果。
 */
export interface ScaleParams {
  hoverIndex: number | null;
  nodeIndex: number;
}

export function calculateNodeScale({ hoverIndex, nodeIndex }: ScaleParams): number {
  if (hoverIndex === null) {
    return 1.0;
  }

  const distance = Math.abs(hoverIndex - nodeIndex);

  if (distance === 0) {
    return 1.8;
  }
  if (distance === 1) {
    return 1.5;
  }
  if (distance === 2) {
    return 1.2;
  }
  return 1.0;
}
```

- [ ] **Step 5: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/dockTimeline/utils/__test__/dockScale.test.ts
```
预期：PASS — 6 tests passing

- [ ] **Step 6: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/dockTimeline/
git commit -m "feat(dock-timeline): add scale calculation pure function with TDD"
```

---

### Task 2: 悬停提示浮层组件（红 → 绿 → 重构）

**Files:**
- Create: `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/DockTimelineTooltip.tsx`
- Test: `src/renderer/features/interview/ui/interviewOverlay/dockTimeline/__test__/DockTimelineTooltip.test.tsx`

- [ ] **Step 1: 写失败的测试**

```typescript
// dockTimeline/__test__/DockTimelineTooltip.test.tsx
// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DockTimelineTooltip } from '../DockTimelineTooltip';

describe('DockTimelineTooltip', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders formatted text with index only', () => {
    const { container } = render(
      <DockTimelineTooltip
        visible
        text="Q8"
        x={100}
      />
    );
    expect(container.textContent).toContain('Q8');
  });

  it('renders text truncated to 40 chars max', () => {
    const longText = 'Q1 - 这是一个非常长的问题描述用于测试截断';
    const { container } = render(
      <DockTimelineTooltip
        visible
        text={longText}
        x={100}
      />
    );
    const rendered = container.textContent ?? '';
    expect(rendered.length).toBeLessThanOrEqual(42);
  });

  it('does not render when visible is false', () => {
    const { container } = render(
      <DockTimelineTooltip
        visible={false}
        text="Q8"
        x={100}
      />
    );
    const tooltip = container.querySelector('[data-testid="dock-timeline-tooltip"]');
    expect(tooltip).toBeNull();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/dockTimeline/__test__/DockTimelineTooltip.test.tsx
```
预期：FAIL — "DockTimelineTooltip is not defined"

- [ ] **Step 3: 实现组件**

```typescript
// dockTimeline/DockTimelineTooltip.tsx
import * as React from 'react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export interface DockTimelineTooltipProps {
  visible: boolean;
  text: string;
  x: number;
}

const MAX_TOOLTIP_LENGTH = 40;

export function DockTimelineTooltip({
  visible,
  text,
  x,
}: DockTimelineTooltipProps) {
  if (!visible) {
    return null;
  }

  const displayText =
    text.length > MAX_TOOLTIP_LENGTH
      ? `${text.slice(0, MAX_TOOLTIP_LENGTH)}…`
      : text;

  return (
    <div
      data-testid="dock-timeline-tooltip"
      className={[
        'pointer-events-none absolute z-50 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium',
        UI_SURFACE.surface2,
        UI_SURFACE.ring,
        UI_SURFACE.textSecondary,
      ].join(' ')}
      style={{ left: `${x}px`, bottom: '100%', marginBottom: '6px' }}
    >
      {displayText}
    </div>
  );
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/dockTimeline/__test__/DockTimelineTooltip.test.tsx
```
预期：PASS — 3 tests passing

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/dockTimeline/DockTimelineTooltip.tsx src/renderer/features/interview/ui/interviewOverlay/dockTimeline/__test__/DockTimelineTooltip.test.tsx
git commit -m "feat(dock-timeline): add hover tooltip component with TDD"
```

---

### Task 3: DockTimeline 主组件 — 节点渲染与点击（红 → 绿 → 重构）

**Files:**
- Create: `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx`
- Test: `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx`

- [ ] **Step 1: 写失败的测试**

```typescript
// __test__/DockTimeline.test.tsx
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DockTimeline } from '../DockTimeline';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => { root.unmount(); });
  }
  document.body.innerHTML = '';
});

describe('DockTimeline', () => {
  const defaultProps = {
    activeCardIndex: 1,
    cardCount: 3,
    isSingleCard: false,
    timelineItems: [
      { cardId: 'card-1', status: 'done' as const },
      { cardId: 'card-2', status: 'generating' as const },
      { cardId: 'card-3', status: 'error' as const },
    ],
    onSelectCardIndex: vi.fn(),
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  };

  it('renders all nodes with correct status colors', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => { root.render(<DockTimeline {...defaultProps} />); });

    const markers = container.querySelectorAll(
      '[data-testid^="dock-timeline-marker"]'
    );
    expect(markers).toHaveLength(3);
    expect(markers[0].getAttribute('class')).toContain('bg-emerald');
    expect(markers[1].getAttribute('class')).toContain('bg-cyan');
    expect(markers[2].getAttribute('class')).toContain('bg-rose');
  });

  it('current node has larger size and cyan styling', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => { root.render(<DockTimeline {...defaultProps} />); });

    const currentMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    if (!currentMarker) {
      throw new Error('current marker not found');
    }
    const cls = currentMarker.getAttribute('class') ?? '';
    expect(cls).toContain('bg-cyan');
    expect(cls).toContain('h-[22px]');
  });

  it('calls onSelectCardIndex with correct index on click', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline {...defaultProps} onSelectCardIndex={onSelectCardIndex} />
      );
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    if (!marker) {
      throw new Error('marker not found');
    }
    act(() => { (marker as HTMLElement).click(); });

    expect(onSelectCardIndex).toHaveBeenCalledWith(0);
  });

  it('disables interaction for single card', () => {
    const onSelectCardIndex = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          cardCount={1}
          isSingleCard
          timelineItems={[{ cardId: 'card-1', status: 'done' as const }]}
          onSelectCardIndex={onSelectCardIndex}
        />
      );
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    if (!marker) {
      throw new Error('marker not found');
    }
    act(() => { (marker as HTMLElement).click(); });

    expect(onSelectCardIndex).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```
预期：FAIL — "DockTimeline is not defined"

- [ ] **Step 3: 实现组件（节点渲染 + 点击，不含悬停放大）**

```typescript
// DockTimeline.tsx
import * as React from 'react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { DockTimelineTooltip } from './dockTimeline/DockTimelineTooltip';

type TimelineStatus = 'idle' | 'generating' | 'partial' | 'done' | 'error';

const NODE_STATUS_CLASS: Record<TimelineStatus, string> = {
  idle: 'bg-zinc-500/50 ring-zinc-400/30',
  done: 'bg-emerald-400/95 ring-emerald-300/45',
  generating: 'bg-cyan-400/95 ring-cyan-300/60 animate-pulse',
  partial: 'bg-amber-400/95 ring-amber-300/50',
  error: 'bg-rose-400/95 ring-rose-300/55',
};

const CURRENT_NODE_CLASS =
  'bg-cyan-400 ring-cyan-300/60 animate-pulse shadow-[0_0_10px_rgba(34,211,238,0.6)]';

const DEFAULT_SIZE = 'h-2.5 w-2.5';
const CURRENT_SIZE = 'h-[22px] w-[22px]';

export interface DockTimelineProps {
  activeCardIndex: number;
  cardCount: number;
  isSingleCard: boolean;
  timelineItems: Array<{
    cardId: string;
    status: TimelineStatus;
    questionPreview?: string;
  }>;
  onSelectCardIndex: (index: number) => void;
  timelineLabel: string;
  timelinePositionLabel: string;
}

export function DockTimeline({
  activeCardIndex,
  cardCount,
  isSingleCard,
  timelineItems,
  onSelectCardIndex,
  timelineLabel,
  timelinePositionLabel,
}: DockTimelineProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);

  const handleNodeClick = React.useCallback(
    (index: number) => {
      if (isSingleCard) {
        return;
      }
      onSelectCardIndex(index);
    },
    [isSingleCard, onSelectCardIndex]
  );

  const isEmpty = cardCount === 0;
  const displayIndex = isEmpty ? 0 : activeCardIndex + 1;

  return (
    <div data-testid="dock-timeline" className="mb-2 px-1">
      <div className="mb-1 flex items-center justify-between gap-3">
        <span
          className={`text-[11px] font-semibold ${UI_SURFACE.textSecondary}`}
        >
          {timelinePositionLabel
            .replace('{current}', String(displayIndex))
            .replace('{total}', String(cardCount))}
        </span>
      </div>
      <div
        ref={containerRef}
        className="relative h-8"
        aria-label={timelineLabel}
      >
        {/* Track line */}
        <div
          data-testid="card-timeline-track"
          className="pointer-events-none absolute inset-x-1 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-zinc-700/30"
        />
        {/* Progress fill */}
        <div
          className="pointer-events-none absolute left-1 right-1 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-zinc-500/15"
          style={{
            width: `${(activeCardIndex / Math.max(cardCount - 1, 1)) * 100}%`,
          }}
        />
        {/* Nodes */}
        <div className="pointer-events-none absolute inset-x-1 top-0 h-full flex items-center justify-between px-2">
          {timelineItems.map((item, index) => {
            const isCurrent = index === activeCardIndex;

            return (
              <span
                key={item.cardId}
                data-testid={`dock-timeline-marker-${index}`}
                className={[
                  'pointer-events-auto cursor-pointer rounded-full ring-2',
                  isCurrent ? CURRENT_NODE_CLASS : NODE_STATUS_CLASS[item.status],
                  isCurrent ? CURRENT_SIZE : DEFAULT_SIZE,
                ].join(' ')}
                onClick={() => handleNodeClick(index)}
              />
            );
          })}
        </div>
        <DockTimelineTooltip visible={false} text="" x={0} />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```
预期：PASS — 4 tests passing

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
git commit -m "feat(dock-timeline): add DockTimeline with node rendering and click handling"
```

---

### Task 4: DockTimeline — 悬停放大 + 20+ 卡片滚动

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx`
- Test: `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx`（追加测试）

- [ ] **Step 1: 追加悬停放大测试**

在 `DockTimeline.test.tsx` 的 `describe` 块末尾追加：

```typescript
  it('applies dock magnification scale on hover for nearby nodes', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => { root.render(<DockTimeline {...defaultProps} />); });

    const div = container.querySelector('[data-testid="dock-timeline"]');
    if (!div) {
      throw new Error('dock-timeline not found');
    }

    // Simulate mouse move over the container at 50% width (card 1 of 2 range)
    act(() => {
      const rect = div.getBoundingClientRect();
      div.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: rect.left + rect.width * 0.5,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
        })
      );
    });

    // Node 1 (hovered) should have scale(1.8)
    const hovered = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(hovered?.getAttribute('style')).toContain('scale(1.8)');

    // Node 0 (distance 1) should have scale(1.5)
    const nearby = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    expect(nearby?.getAttribute('style')).toContain('scale(1.5)');
  });

  it('shows tooltip with question preview on hover', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <DockTimeline
          {...defaultProps}
          timelineItems={[
            { cardId: '1', status: 'done' as const, questionPreview: 'What is React?' },
            { cardId: '2', status: 'generating' as const, questionPreview: 'Explain hooks' },
            { cardId: '3', status: 'error' as const, questionPreview: 'What is SSR?' },
          ]}
        />
      );
    });

    const div = container.querySelector('[data-testid="dock-timeline"]');
    if (!div) {
      throw new Error('dock-timeline not found');
    }

    act(() => {
      const rect = div.getBoundingClientRect();
      div.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: rect.left + rect.width * 0.5,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
        })
      );
    });

    const tooltip = container.querySelector(
      '[data-testid="dock-timeline-tooltip"]'
    );
    expect(tooltip?.textContent).toContain('Q2');
    expect(tooltip?.textContent).toContain('Explain hooks');
  });

  it('restores default scale on mouse leave', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => { root.render(<DockTimeline {...defaultProps} />); });

    const div = container.querySelector('[data-testid="dock-timeline"]');
    if (!div) {
      throw new Error('dock-timeline not found');
    }

    // Hover then leave
    act(() => {
      const rect = div.getBoundingClientRect();
      div.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: rect.left + rect.width * 0.5,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
        })
      );
    });

    act(() => {
      div.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    expect(marker?.getAttribute('style')).toContain('scale(1)');
  });
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```
预期：FAIL — 3 new tests failing (scale not applied, tooltip not shown)

- [ ] **Step 3: 实现悬停放大 + 滚动逻辑**

在 `DockTimeline.tsx` 中添加：

```typescript
// 新增 import
import { calculateNodeScale } from './dockTimeline/utils/dockScale';

// 组件内部新增 state
const [hoverIndex, setHoverIndex] = React.useState<number | null>(null);
const [tooltipState, setTooltipState] = React.useState<{
  visible: boolean;
  text: string;
  x: number;
}>({
  visible: false,
  text: '',
  x: 0,
});
const scrollContainerRef = React.useRef<HTMLDivElement>(null);

// 新增 mouse move handler
const handleMouseMove = React.useCallback(
  (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || isSingleCard || cardCount === 0) {
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = x / rect.width;
    const index = Math.round(ratio * (cardCount - 1));
    const clamped = Math.max(0, Math.min(cardCount - 1, index));
    setHoverIndex(clamped);

    const item = timelineItems[clamped];
    if (item) {
      setTooltipState({
        visible: true,
        text: `Q${clamped + 1}${item.questionPreview ? ` - ${item.questionPreview}` : ''}`,
        x,
      });
    }
  },
  [cardCount, isSingleCard, timelineItems]
);

const handleMouseLeave = React.useCallback(() => {
  setHoverIndex(null);
  setTooltipState((prev) => ({ ...prev, visible: false }));
}, []);

// 节点渲染部分改为：
{timelineItems.map((item, index) => {
  const scale = calculateNodeScale({ hoverIndex, nodeIndex: index });
  const isCurrent = index === activeCardIndex;

  return (
    <span
      key={item.cardId}
      data-testid={`dock-timeline-marker-${index}`}
      className={[
        'pointer-events-auto cursor-pointer rounded-full ring-2 transition-transform duration-150 ease-out',
        isCurrent
          ? CURRENT_NODE_CLASS
          : NODE_STATUS_CLASS[item.status],
        isCurrent ? CURRENT_SIZE : DEFAULT_SIZE,
      ].join(' ')}
      style={{ transform: `scale(${scale})` }}
      onClick={() => handleNodeClick(index)}
    />
  );
})}

// Tooltip 改为：
<DockTimelineTooltip
  visible={tooltipState.visible}
  text={tooltipState.text}
  x={tooltipState.x}
/>

// 容器 div 添加事件：
<div
  ref={containerRef}
  className={cn(
    'relative h-8',
    cardCount > 20 && 'overflow-x-auto',
  )}
  onMouseMove={handleMouseMove}
  onMouseLeave={handleMouseLeave}
  aria-label={timelineLabel}
>
```

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```
预期：PASS — 7 tests passing

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
git commit -m "feat(dock-timeline): add hover magnification, tooltip, and scroll for 20+ cards"
```

---

### Task 5: Storybook 故事

**Files:**
- Create: `src/renderer/features/interview/ui/interviewOverlay/__storybooks__/DockTimeline.stories.tsx`

- [ ] **Step 1: 创建 Storybook 故事**

```typescript
// __storybooks__/DockTimeline.stories.tsx
import type { Meta, StoryObj } from '@storybook/react';
import { DockTimeline, type DockTimelineProps } from '../DockTimeline';

const meta: Meta<typeof DockTimeline> = {
  title: 'Features/Interview/DockTimeline',
  component: DockTimeline,
  argTypes: {
    onSelectCardIndex: { action: 'selectCardIndex' },
  },
};

export default meta;
type Story = StoryObj<DockTimelineProps>;

export const Default: Story = {
  args: {
    activeCardIndex: 3,
    cardCount: 7,
    isSingleCard: false,
    timelineItems: [
      { cardId: '1', status: 'done' as const },
      { cardId: '2', status: 'done' as const },
      { cardId: '3', status: 'partial' as const },
      { cardId: '4', status: 'generating' as const },
      { cardId: '5', status: 'idle' as const },
      { cardId: '6', status: 'idle' as const },
      { cardId: '7', status: 'error' as const },
    ],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const CurrentCardGenerating: Story = {
  args: {
    activeCardIndex: 2,
    cardCount: 5,
    isSingleCard: false,
    timelineItems: [
      { cardId: '1', status: 'done' as const },
      { cardId: '2', status: 'done' as const },
      { cardId: '3', status: 'generating' as const },
      { cardId: '4', status: 'idle' as const },
      { cardId: '5', status: 'idle' as const },
    ],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const SingleCard: Story = {
  args: {
    activeCardIndex: 0,
    cardCount: 1,
    isSingleCard: true,
    timelineItems: [{ cardId: '1', status: 'done' as const }],
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};

export const ManyCards: Story = {
  args: {
    activeCardIndex: 12,
    cardCount: 25,
    isSingleCard: false,
    timelineItems: Array.from({ length: 25 }, (_, i) => ({
      cardId: String(i + 1),
      status:
        i < 8
          ? ('done' as const)
          : i === 12
            ? ('generating' as const)
            : ('idle' as const),
      questionPreview: `Question ${i + 1}`,
    })),
    timelineLabel: 'Card timeline',
    timelinePositionLabel: '{current} / {total}',
  },
};
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/__storybooks__/DockTimeline.stories.tsx
git commit -m "feat(dock-timeline): add Storybook stories for DockTimeline"
```

---

### Task 6: 集成 — 替换 CardViewport 时间线

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/CardViewport.tsx`
- Modify: `src/renderer/features/interview/ui/interviewOverlay/__test__/CardViewport.timeline.test.tsx`

- [ ] **Step 1: 更新 CardViewport，替换内联时间线**

在 `CardViewport.tsx` 顶部添加 import：

```typescript
import { DockTimeline } from './DockTimeline';
```

将第 161-231 行的内联时间线 JSX（`<div data-testid="card-timeline-strip">` 及其内容）替换为：

```tsx
<DockTimeline
  activeCardIndex={activeCardIndex}
  cardCount={cardCount}
  isSingleCard={isSingleCard}
  timelineItems={timelineItems}
  onSelectCardIndex={handleSelectCardByIndex}
  timelineLabel={timelineLabel}
  timelinePositionLabel={timelinePositionLabel}
/>
```

- [ ] **Step 2: 更新现有 CardViewport 测试**

`CardViewport.timeline.test.tsx` 更新断言：

```typescript
const timelineStrip = container.querySelector(
  '[data-testid="dock-timeline"]'
);
expect(timelineStrip).not.toBeNull();

const marker = container.querySelector(
  '[data-testid="dock-timeline-marker-1"]'
);
expect(marker).not.toBeNull();

const track = container.querySelector(
  '[data-testid="card-timeline-track"]'
);
expect(track).not.toBeNull();
```

- [ ] **Step 3: 运行所有测试**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/
```
预期：所有测试通过

- [ ] **Step 4: 运行 lint 和 typecheck**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/CardViewport.tsx src/renderer/features/interview/ui/interviewOverlay/__test__/CardViewport.timeline.test.tsx
git commit -m "refactor(card-viewport): integrate DockTimeline component, remove inline timeline"
```

---

### Task 7: 回归验证

- [ ] **Step 1: 运行完整测试套件**

```bash
pnpm test
```

- [ ] **Step 2: 运行 lint 和 structure check**

```bash
pnpm lint && pnpm lint:structure && pnpm typecheck
```

- [ ] **Step 3: 手动验证**

启动应用，验证以下场景：
1. 1 张卡片：时间线存在但不可交互
2. 3 张卡片：当前节点显著放大（22px），其余均匀分布
3. 15 张卡片：鼠标悬停时附近节点平滑放大，当前节点始终可见
4. 25 张卡片：时间线可横向滚动，当前节点保持在可见区域中央
5. 点击节点：正确切换到对应卡片
6. 鼠标离开时间线：所有节点恢复默认尺寸
