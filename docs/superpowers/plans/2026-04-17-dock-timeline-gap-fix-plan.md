# Dock 时间线缺口补齐计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 补齐 Dock 时间线的 4 个实现缺口：20+ 卡片横向滚动、当前节点下方显示序号、测试 DOM 查找更稳健、`tooltipText` 可选 prop 外部化。

**Architecture:** 在 `DockTimeline.tsx` 中添加 `useEffect` + `useRef` 实现 `cardCount > 20` 时容器 `overflow-x-auto` 和当前节点 `scrollIntoView({ inline: 'center' })`。在当前节点下方添加序号文字标签。修复测试中通过 `track.parentElement` 查找容器的方式，改用 `container.querySelector` 直接选取。

**Tech Stack:** React 18, TypeScript, TailwindCSS, Vitest (jsdom)

---

### 文件清单

| 操作 | 文件路径 | 职责 |
|------|----------|------|
| 修改 | `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx` | 添加 20+ 滚动 + 序号显示 |
| 修改 | `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx` | 添加滚动测试、修复脆弱 DOM 查找 |

---

### Task 1: 20+ 卡片横向滚动 + 当前节点自动居中

**Spec 要求：** `cardCount > 20` 时设置 `overflow-x: auto`，当前节点通过 `scrollIntoView({ inline: 'center' })` 居中。

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx`
- Test: `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx`（追加测试）

- [ ] **Step 1: 写失败的测试**

在 `DockTimeline.test.tsx` 的 `describe` 块末尾追加：

```typescript
it('enables horizontal scroll for 20+ cards and scrolls active card into view', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  const manyItems = Array.from({ length: 25 }, (_, i) => ({
    cardId: `card-${i}`,
    status: i < 12 ? ('done' as const) : i === 12 ? ('generating' as const) : ('idle' as const),
  }));

  act(() => {
    root.render(
      <DockTimeline
        {...defaultProps}
        activeCardIndex={12}
        cardCount={25}
        timelineItems={manyItems}
      />
    );
  });

  // Outer container should have overflow-x-auto
  const outer = container.querySelector('[data-testid="dock-timeline"]');
  expect(outer).not.toBeNull();
  const cls = outer?.getAttribute('class') ?? '';
  expect(cls).toContain('overflow-x-auto');

  // Inner scroll container should exist
  const scrollContainer = container.querySelector('[data-testid="dock-timeline-scroll"]');
  expect(scrollContainer).not.toBeNull();
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx -t "20+ cards"
```

预期：FAIL — "overflow-x-auto" not found

- [ ] **Step 3: 实现滚动逻辑**

在 `DockTimeline.tsx` 中进行以下修改：

**3a. 新增 ref 和 useEffect：**

```typescript
// 新增 ref
const scrollRef = React.useRef<HTMLDivElement>(null);

// 新增 effect — 当 activeCardIndex 变化且卡片 > 20 时自动居中
React.useEffect(() => {
  if (cardCount <= 20 || !scrollRef.current) {
    return;
  }
  const activeMarker = scrollRef.current.querySelector(
    `[data-testid="dock-timeline-marker-${activeCardIndex}"]`
  );
  if (activeMarker) {
    (activeMarker as HTMLElement).scrollIntoView({
      inline: 'center',
      behavior: 'smooth',
    });
  }
}, [activeCardIndex, cardCount]);
```

**3b. 修改 JSX 结构 — 将容器拆分为 outer + scrollable inner：**

    className={`relative h-8 ${cardCount > 20 ? 'overflow-x-auto' : ''}`}
    data-testid="dock-timeline-scroll"
    ref={scrollRef}
    onMouseMove={handleMouseMove}
    onMouseLeave={handleMouseLeave}
    aria-label={timelineLabel}
  >
    {/* 内部内容：cardCount > 20 时需要 min-w 保证滚动空间 */}
    <div className={cardCount > 20 ? 'min-w-[600px] h-8 relative' : ''}>
      <div
        data-testid="card-timeline-track"
        className="pointer-events-none absolute inset-x-1 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-zinc-700/30"
      />
      <div
        className="pointer-events-none absolute left-1 right-1 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-zinc-500/15"
        style={{
          width: `${(activeCardIndex / Math.max(cardCount - 1, 1)) * 100}%`,
        }}
      />
      {/* 节点行 — 保持原有布局不变 */}
      <div className="pointer-events-none absolute inset-x-1 top-0 h-full flex items-center justify-between px-2">
        {timelineItems.map((item, index) => {
          const scale = calculateNodeScale({ hoverIndex, nodeIndex: index });
          const isCurrent = index === activeCardIndex;

          return (
            <span
              key={item.cardId}
              data-testid={`dock-timeline-marker-${index}`}
              className={[
                'pointer-events-auto cursor-pointer rounded-full ring-2 transition-transform duration-150 ease-out',
                isCurrent ? CURRENT_NODE_CLASS : NODE_STATUS_CLASS[item.status],
                isCurrent ? CURRENT_SIZE : DEFAULT_SIZE,
              ].join(' ')}
              style={{ transform: `scale(${scale})` }}
              onClick={() => handleNodeClick(index)}
            />
          );
        })}
      </div>
      <DockTimelineTooltip
        visible={tooltipState.visible}
        text={tooltipState.text}
        x={tooltipState.x}
      />
    </div>
  </div>
</div>
```

**重要：** Task 1 保持节点渲染结构不变（扁平 `<span>` 节点）。Task 2 会将节点包裹为 `flex flex-col` 以添加序号标签。两个 Task 的 JSX 修改是分步的，不会产生冲突。

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```

预期：所有测试通过（原有 7 + 新增 1 = 8）

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
git commit -m "feat(dock-timeline): add horizontal scroll for 20+ cards with auto-center"
```

---

### Task 2: 当前节点下方显示序号

**Spec 要求：** 当前节点下方显示卡片序号（如 "Q4"）。

**高度处理：** 当前容器 `h-8`（32px）。添加序号标签后需要更多空间。方案：将容器高度从 `h-8` 改为 `h-12`（48px），节点仍居中，标签在节点正下方不溢出。

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx`
- Test: `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx`（追加测试）

- [ ] **Step 1: 写失败的测试**

在 `DockTimeline.test.tsx` 追加：

```typescript
it('displays card number label below the current node', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  act(() => {
    root.render(<DockTimeline {...defaultProps} />);
  });

  // activeCardIndex=1, so should show "Q2" (1-based)
  const label = container.querySelector('[data-testid="dock-timeline-card-label"]');
  expect(label).not.toBeNull();
  expect(label?.textContent).toContain('Q2');
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx -t "card number label"
```

预期：FAIL — "dock-timeline-card-label" not found

- [ ] **Step 3: 实现序号标签**

在 `DockTimeline.tsx` 中进行以下修改：

**3a. 将容器高度从 `h-8` 改为 `h-12`**

滚动容器和内层容器的 `className` 中的 `h-8` 改为 `h-12`。

**3b. 修改节点渲染 — 包裹为 flex col + 标签：**

```tsx
{/* Nodes */}
<div className="pointer-events-none absolute inset-x-1 top-0 h-full flex items-center justify-between px-2">
  {timelineItems.map((item, index) => {
    const scale = calculateNodeScale({ hoverIndex, nodeIndex: index });
    const isCurrent = index === activeCardIndex;

    return (
      <span key={item.cardId} className="flex flex-col items-center gap-0.5">
        <span
          data-testid={`dock-timeline-marker-${index}`}
          className={[
            'pointer-events-auto cursor-pointer rounded-full ring-2 transition-transform duration-150 ease-out',
            isCurrent ? CURRENT_NODE_CLASS : NODE_STATUS_CLASS[item.status],
            isCurrent ? CURRENT_SIZE : DEFAULT_SIZE,
          ].join(' ')}
          style={{ transform: `scale(${scale})` }}
          onClick={() => handleNodeClick(index)}
        />
        {isCurrent && (
          <span
            data-testid="dock-timeline-card-label"
            className="pointer-events-none text-[9px] font-semibold text-cyan-400/80 leading-none"
          >
            Q{index + 1}
          </span>
        )}
      </span>
    );
  })}
</div>
```

`h-12`（48px）足够容纳 22px 节点 + 9px 标签 + `gap-0.5`（2px），总计约 33px < 48px，不会溢出。

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```

预期：所有测试通过（8 + 1 = 9）

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
git commit -m "feat(dock-timeline): display card number label below current node"
```

---

### Task 3: 修复脆弱的测试 DOM 查找

**问题：** `DockTimeline.test.tsx` 中通过 `track.parentElement` 和 `track.parentElement.parentElement` 查找可交互容器，依赖内部 DOM 结构。应改用 `container.querySelector` 直接选取。

**依赖：** 此 Task 必须在 Task 1 之后执行（依赖 `data-testid="dock-timeline-scroll"` 的存在）。

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx`

- [ ] **Step 1: 修复现有测试的 DOM 查找方式**

将 3 个测试（`applies dock magnification`, `shows tooltip`, `restores default scale`）中的：

```typescript
const track = container.querySelector('[data-testid="card-timeline-track"]');
const innerDiv = track.parentElement;
vi.spyOn(innerDiv, 'getBoundingClientRect').mockReturnValue(...);
act(() => { innerDiv.dispatchEvent(new MouseEvent('mousemove', { ... })); });
```

改为：

```typescript
const innerDiv = container.querySelector('[data-testid="dock-timeline-scroll"]');
if (!innerDiv) {
  throw new Error('scroll container not found');
}
vi.spyOn(innerDiv, 'getBoundingClientRect').mockReturnValue({
  left: 0, top: 0, width: 300, height: 48,
} as DOMRect);
act(() => { fireEvent.mouseMove(innerDiv, { clientX: 150, clientY: 24 }); });
```

注意：
- 使用 `fireEvent.mouseMove` 而非 `dispatchEvent(new MouseEvent)`，因为 React 合成事件需要 fireEvent
- `data-testid="dock-timeline-scroll"` 是 Task 1 添加的，此 Task 直接选取不再依赖 `parentElement` 遍历
- 高度改为 48（对应 Task 2 的 `h-12`）

- [ ] **Step 2: 运行测试确认全部通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```

预期：9 tests passing

- [ ] **Step 3: 运行完整回归**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/
```

预期：所有测试通过

- [ ] **Step 4: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
git commit -m "test(dock-timeline): fix fragile DOM traversal in hover tests"
```

---

### Task 4: `tooltipText` 可选 prop 外部化

**Spec 要求：** 支持 `tooltipText?: DockTimelineTooltipText` prop，允许外部传入格式化函数 `format(index, preview) -> string`。

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx`
- Test: `src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx`（追加测试）

- [ ] **Step 1: 写失败的测试**

```typescript
it('uses external tooltipText formatter when provided', () => {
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
        tooltipText={{
          format: (index, preview) => `Custom Q${index + 1}: ${preview ?? 'N/A'}`,
        }}
      />
    );
  });

  const innerDiv = container.querySelector('[data-testid="dock-timeline-scroll"]');
  if (!innerDiv) throw new Error('scroll container not found');

  vi.spyOn(innerDiv, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, width: 300, height: 48,
  } as DOMRect);

  act(() => { fireEvent.mouseMove(innerDiv, { clientX: 150, clientY: 24 }); });

  const tooltip = container.querySelector('[data-testid="dock-timeline-tooltip"]');
  expect(tooltip?.textContent).toContain('Custom Q2');
  expect(tooltip?.textContent).toContain('Explain hooks');
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx -t "external tooltipText"
```

预期：FAIL — tooltip uses default format, not "Custom Q2"

- [ ] **Step 3: 实现**

在 `DockTimelineProps` 接口添加可选 prop：

```typescript
export interface DockTimelineTooltipText {
  format: (index: number, preview?: string) => string;
}

export interface DockTimelineProps {
  // ... existing props
  tooltipText?: DockTimelineTooltipText;
}
```

在组件参数解构中添加 `tooltipText`，修改 `handleMouseMove` 中的 tooltip 文字生成：

```typescript
// 替换原有的硬编码：
// text: `Q${clamped + 1}${item.questionPreview ? ` - ${item.questionPreview}` : ''}`,

// 改为：
text: tooltipText
  ? tooltipText.format(clamped, item.questionPreview)
  : `Q${clamped + 1}${item.questionPreview ? ` - ${item.questionPreview}` : ''}`,
```

- [ ] **Step 4: 运行测试确认通过**

```bash
pnpm vitest run src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
```

预期：所有测试通过

- [ ] **Step 5: 提交**

```bash
git add src/renderer/features/interview/ui/interviewOverlay/DockTimeline.tsx src/renderer/features/interview/ui/interviewOverlay/__test__/DockTimeline.test.tsx
git commit -m "feat(dock-timeline): add optional tooltipText formatter prop"
```

---

### Task 5: 最终回归验证

- [ ] **Step 1: 运行完整测试套件**

```bash
pnpm test
```

- [ ] **Step 2: 运行 lint 和 typecheck**

```bash
pnpm typecheck && pnpm lint
```

- [ ] **Step 3: 验证手动场景**

1. 1 张卡片：时间线存在但不可交互
2. 3 张卡片：当前节点 22px + 呼吸光晕 + 下方 "Q2" 序号
3. 15 张卡片：鼠标悬停附近节点平滑放大
4. 25 张卡片：时间线可横向滚动，当前节点自动居中
5. 鼠标离开时间线：所有节点恢复默认尺寸
6. 外部 `tooltipText` prop 传入时，tooltip 显示自定义格式文字
