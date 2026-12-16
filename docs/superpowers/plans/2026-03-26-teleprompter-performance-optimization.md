# ResizableSplitter 性能优化计划

> **目标**: 优化拖拽调整宽度的性能，减少不必要的重渲染，修复 store 同步冲突

---

## 优化项 1: 使用 requestAnimationFrame 优化拖拽性能

**问题**: 每次 `mousemove` 事件都直接调用 `onResize`，可能导致频繁的状态更新和重渲染。

**方案**: 使用 `requestAnimationFrame` 节流，确保每帧最多更新一次。

**Files:**
- Modify: `src/renderer/shared/ui/ResizableSplitter.tsx`

### Step 1: 修改 handleMouseMove 使用 requestAnimationFrame

```typescript
// 在组件内部添加 RAF ref
const rafIdRef = React.useRef<number | null>(null);
const pendingPercentRef = React.useRef<number | null>(null);

const handleMouseMove = React.useCallback(
  (e: MouseEvent) => {
    if (!isDragging) return;

    // 如果已经有待执行的 RAF，取消它
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }

    // 计算新的百分比
    const deltaX = e.clientX - startXRef.current;
    const containerWidth = containerRef.current?.parentElement?.offsetWidth ?? window.innerWidth;
    const deltaPercent = (deltaX / containerWidth) * 100;

    const newLeftPercent = Math.max(
      minLeftPercent,
      Math.min(maxLeftPercent, startLeftPercentRef.current + deltaPercent)
    );

    // 如果值没变，跳过更新
    if (newLeftPercent === pendingPercentRef.current) return;
    pendingPercentRef.current = newLeftPercent;

    // 使用 RAF 节流
    rafIdRef.current = requestAnimationFrame(() => {
      onResize(newLeftPercent);
      rafIdRef.current = null;
    });
  },
  [isDragging, minLeftPercent, maxLeftPercent, onResize]
);

// 在 handleMouseUp 中清理 RAF
const handleMouseUp = React.useCallback(() => {
  if (!isDragging) return;

  // 清理待执行的 RAF
  if (rafIdRef.current !== null) {
    cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = null;
  }
  pendingPercentRef.current = null;

  setIsDragging(false);
  document.body.style.userSelect = '';
  document.body.style.cursor = '';
  onResizeEnd?.();
}, [isDragging, onResizeEnd]);

// 在 useEffect cleanup 中也清理 RAF
React.useEffect(() => {
  if (isDragging) {
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }

  return () => {
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    // 清理 RAF
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };
}, [isDragging, handleMouseMove, handleMouseUp]);
```

---

## 优化项 2: 修复 Store 同步覆盖拖拽值的问题

**问题**: `useEffect` 监听 `panelWidthPercent` 变化时，可能覆盖用户正在拖拽的值。

**方案**: 在拖拽时跳过 store 同步。

**Files:**
- Modify: `src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx`

### Step 1: 添加 isResizing 状态

```typescript
// 在 InterviewReplayOverlaySection 内部添加状态
const [isResizing, setIsResizing] = React.useState(false);

// 修改 handleResizeEnd
const handleResizeEnd = React.useCallback(() => {
  setIsResizing(false); // 拖拽结束
  const newPanelWidthPercent = Math.round(100 - leftWidthPercent);
  const clampedPanelWidth = Math.max(20, Math.min(50, newPanelWidthPercent));
  setTeleprompterSetting('panelWidthPercent', clampedPanelWidth);
}, [leftWidthPercent, setTeleprompterSetting]);

// 修改 ResizableSplitter onResize
const handleResize = React.useCallback((newLeftPercent: number) => {
  setIsResizing(true); // 开始拖拽
  setLeftWidthPercent(newLeftPercent);
}, []);

// 修改 useEffect，拖拽时跳过同步
React.useEffect(() => {
  if (isResizing) return; // 拖拽时不同步
  const newLeftWidth = Math.max(50, Math.min(80, 100 - panelWidthPercent));
  setLeftWidthPercent(newLeftWidth);
}, [panelWidthPercent, isResizing]);
```

### Step 2: 更新 ResizableSplitter 调用

```tsx
<ResizableSplitter
  leftWidthPercent={leftWidthPercent}
  onResize={handleResize}  // 使用新的 handler
  onResizeEnd={handleResizeEnd}
  minLeftPercent={50}
  maxLeftPercent={80}
/>
```

---

## 优化项 3: 使用 React.memo 避免不必要的重渲染

**问题**: 父组件重渲染时，ResizableSplitter 也会重渲染。

**方案**: 使用 `React.memo` 包裹组件。

**Files:**
- Modify: `src/renderer/shared/ui/ResizableSplitter.tsx`

```typescript
export const ResizableSplitter = React.memo(function ResizableSplitter({
  leftWidthPercent,
  onResize,
  onResizeEnd,
  minLeftPercent = 50,
  maxLeftPercent = 80,
}: ResizableSplitterProps) {
  // ... 组件实现
});
```

---

## 优化项 4: 优化 InterviewReplayOverlaySection 的重渲染

**问题**: `leftWidthPercent` 变化时，整个 `InterviewReplayOverlaySection` 重渲染。

**方案**: 将 ResizableSplitter 和右侧面板提取为独立组件。

**Files:**
- Create: `src/renderer/features/interview/ui/teleprompter/TeleprompterResizablePanel.tsx`

### Step 1: 提取独立组件

```typescript
// src/renderer/features/interview/ui/teleprompter/TeleprompterResizablePanel.tsx
import * as React from 'react';
import { ResizableSplitter } from 'renderer/shared/ui/ResizableSplitter';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { TeleprompterSettingsPopup } from './TeleprompterSettingsPopup';
import { TeleprompterPanel } from './TeleprompterPanel';
import type { AnswerPayload } from '../answerArea/AnswerArea.types';
import type { TeleprompterFontSize, TeleprompterLineHeight } from './useTeleprompterSettings';

interface TeleprompterResizablePanelProps {
  leftWidthPercent: number;
  onResize: (leftWidthPercent: number) => void;
  onResizeEnd: () => void;
  answer?: AnswerPayload;
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll: boolean;
  scrollSpeed: number;
  onWidthChange: (width: number) => void;
  onFontSizeChange: (fontSize: TeleprompterFontSize) => void;
  onLineHeightChange: (lineHeight: TeleprompterLineHeight) => void;
  onAutoScrollChange: (autoScroll: boolean) => void;
  onScrollSpeedChange: (scrollSpeed: number) => void;
}

export const TeleprompterResizablePanel = React.memo(
  function TeleprompterResizablePanel({
    leftWidthPercent,
    onResize,
    onResizeEnd,
    answer,
    width,
    fontSize,
    lineHeight,
    autoScroll,
    scrollSpeed,
    onWidthChange,
    onFontSizeChange,
    onLineHeightChange,
    onAutoScrollChange,
    onScrollSpeedChange,
  }: TeleprompterResizablePanelProps) {
    return (
      <>
        <ResizableSplitter
          leftWidthPercent={leftWidthPercent}
          onResize={onResize}
          onResizeEnd={onResizeEnd}
          minLeftPercent={50}
          maxLeftPercent={80}
        />

        <div
          className={[
            'relative flex flex-col rounded-2xl',
            'min-w-0 flex-none',
            UI_SURFACE.surface1,
            UI_SURFACE.ring,
          ].join(' ')}
          style={{
            width: `${100 - leftWidthPercent}%`,
            overscrollBehavior: 'contain',
          }}
          data-right-panel
        >
          <div className="absolute right-3 top-3 z-20">
            <TeleprompterSettingsPopup
              width={width}
              fontSize={fontSize}
              lineHeight={lineHeight}
              autoScroll={autoScroll}
              scrollSpeed={scrollSpeed}
              onWidthChange={onWidthChange}
              onFontSizeChange={onFontSizeChange}
              onLineHeightChange={onLineHeightChange}
              onAutoScrollChange={onAutoScrollChange}
              onScrollSpeedChange={onScrollSpeedChange}
            />
          </div>
          <div className="flex-1 overflow-hidden rounded-2xl">
            <TeleprompterPanel
              answer={answer}
              width={width}
              fontSize={fontSize}
              lineHeight={lineHeight}
              autoScroll={autoScroll}
              scrollSpeed={scrollSpeed}
            />
          </div>
        </div>
      </>
    );
  }
);
```

### Step 2: 在 InterviewReplayOverlaySection 中使用

```tsx
// 导入新组件
import { TeleprompterResizablePanel } from './teleprompter/TeleprompterResizablePanel';

// 在 teleprompter 模式 JSX 中替换原来的代码
<div className="flex flex-1 gap-3 overflow-hidden">
  {/* Left side */}
  <div
    className="min-w-0 overflow-y-auto"
    style={{ width: `${leftWidthPercent}%` }}
    data-left-panel
  >
    <InterviewOverlay ... />
  </div>

  {/* Right side - extracted component */}
  <TeleprompterResizablePanel
    leftWidthPercent={leftWidthPercent}
    onResize={handleResize}
    onResizeEnd={handleResizeEnd}
    answer={answer}
    width={width}
    fontSize={fontSize}
    lineHeight={lineHeight}
    autoScroll={autoScroll}
    scrollSpeed={scrollSpeed}
    onWidthChange={setTeleprompterWidth}
    onFontSizeChange={setTeleprompterFontSize}
    onLineHeightChange={setTeleprompterLineHeight}
    onAutoScrollChange={setTeleprompterAutoScroll}
    onScrollSpeedChange={setTeleprompterScrollSpeed}
  />
</div>
```

---

## 优化项 5: 添加 CSS 优化

**问题**: 拖拽时可能导致布局抖动。

**方案**: 添加 `will-change` 提示浏览器优化。

**Files:**
- Modify: `src/renderer/shared/ui/ResizableSplitter.tsx`

```typescript
// 在 style 中添加 will-change
return (
  <div
    ref={containerRef}
    data-resizable-splitter
    data-dragging={isDragging}
    data-left-width-percent={leftWidthPercent}
    className={[
      'w-[2px]',
      'cursor-col-resize',
      'transition-colors duration-150',
      'hover:bg-zinc-500/50',
      isDragging ? 'bg-violet-500/50' : 'bg-zinc-700/30',
    ].join(' ')}
    onMouseDown={handleMouseDown}
    style={{
      willChange: isDragging ? 'transform' : 'auto',
    }}
  />
);
```

---

## 测试验证

### Step 1: 运行 ResizableSplitter 测试
```bash
pnpm test src/renderer/shared/ui/__test__/ResizableSplitter.test.tsx
```
Expected: PASS (7 tests)

### Step 2: 运行 InterviewReplayOverlaySection 测试
```bash
pnpm test src/renderer/features/interview/ui/__test__/InterviewReplayOverlaySection
```
Expected: PASS

### Step 3: 类型检查
```bash
pnpm typecheck
```
Expected: PASS

### Step 4: Lint 检查
```bash
pnpm lint
```
Expected: PASS

---

## 提交信息

```bash
git commit -m "perf(teleprompter): 优化拖拽调整宽度性能

- 使用 requestAnimationFrame 节流拖拽更新
- 修复 store 同步可能覆盖拖拽值的问题
- 使用 React.memo 减少不必要的重渲染
- 提取 TeleprompterResizablePanel 独立组件
- 添加 will-change CSS 优化"
```
