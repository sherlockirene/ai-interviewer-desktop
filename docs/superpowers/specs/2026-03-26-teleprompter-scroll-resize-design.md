# 提词器滚动隔离与拖拽调整宽度设计文档

> **日期**: 2026-03-26
> **功能**: Teleprompter Scroll Isolation & Resizable Panel

---

## 目标

修复 AI 问答页面提词器模式下问答区无法滚动的 bug，并新增拖拽调整提词器面板宽度的功能。

---

## 当前问题

### Bug: 问答区在提词器模式下无法滚动
- **位置**: `InterviewReplayOverlaySection.tsx` teleprompter 模式
- **原因**: 父容器可能设置了 `overflow: hidden` 或存在事件冲突
- **影响**: 用户无法滚动查看左侧问答区的内容

---

## 设计方案

### 架构图

```
InterviewReplayOverlaySection (teleprompter mode)
├── Header (View toggle)
└── Main Content Area (flex row, overflow-hidden)
    ├── Left Container (问答区, flex-1)
    │   └── InterviewOverlay
    │       └── CardViewport (独立滚动)
    ├── ResizableSplitter (拖拽分隔条, 2px)
    │   ├── 默认样式: bg-zinc-700/30
    │   ├── hover: bg-zinc-500/50 + cursor-col-resize
    │   └── active: bg-violet-500/50 (拖拽中)
    └── Right Container (提词器, 动态宽度)
        └── TeleprompterPanel (独立滚动)
```

### 组件设计

#### 1. ResizableSplitter 组件

**职责**: 提供可拖拽的分隔条，调整左右面板宽度。

**Props**:
```typescript
interface ResizableSplitterProps {
  /** 当前左侧宽度百分比 (50-80) */
  leftWidthPercent: number;
  /** 拖拽时回调 */
  onResize: (leftWidthPercent: number) => void;
  /** 拖拽结束回调 */
  onResizeEnd?: () => void;
  /** 最小左侧百分比 (默认 50%，对应提词器最大 50%) */
  minLeftPercent?: number;
  /** 最大左侧百分比 (默认 80%，对应提词器最小 20%) */
  maxLeftPercent?: number;
}
```

**样式**:
- 宽度: 2px
- 默认: `bg-zinc-700/30`
- hover: `bg-zinc-500/50`, `cursor: col-resize`
- 拖拽中: `bg-violet-500/50`

**交互**:
- `mousedown`: 开始拖拽，记录初始位置
- `mousemove`: 计算新的宽度比例，限制在 min/max 范围内
- `mouseup`: 结束拖拽，触发 onResizeEnd
- 拖拽期间: `user-select: none` 防止文本选中

#### 2. InterviewReplayOverlaySection 修改

**新增 State**:
```typescript
// 左侧容器宽度百分比 (50-80)，对应提词器宽度 20%-50%
const [leftWidthPercent, setLeftWidthPercent] = useState(() => {
  // 从 settings store 读取 panelWidthPercent，计算左侧宽度
  const savedPanelPercent = settings.teleprompterSettings?.panelWidthPercent;
  // 默认提词器 30%，左侧 70%
  return savedPanelPercent ? 100 - savedPanelPercent : 70;
});

// 拖拽结束回调，持久化到 store
const handleResizeEnd = useCallback(() => {
  const panelWidthPercent = 100 - leftWidthPercent;
  setTeleprompterSetting('panelWidthPercent', panelWidthPercent);
}, [leftWidthPercent, setTeleprompterSetting]);
```

**布局调整**:
```
左侧容器: style={{ width: `${leftWidthPercent}%` }} (50%-80%)
右侧容器: style={{ width: `${100 - leftWidthPercent}%` }} (20%-50%)
```

**持久化机制**:
- 拖拽结束时 (`onResizeEnd` 回调) 将当前 `leftWidthPercent` 保存到 settings store
- 组件挂载时从 store 读取初始值
- 使用 `setTeleprompterSetting('panelWidthPercent', 100 - leftWidthPercent)` 保存百分比

**修复滚动 bug**:
- 确保左侧 InterviewOverlay 容器有正确的 `overflow` 设置
- 检查 CardViewport 的滚动行为

#### 3. Settings Store 扩展

**新增字段**:
```typescript
interface TeleprompterSettings {
  // ... existing fields
  /** 提词器面板宽度百分比 (15-50)，默认 30 */
  panelWidthPercent: number;
}
```

---

## 技术实现

### 修复滚动 Bug

**问题分析**:
当前代码中 teleprompter 模式的布局:
```tsx
<div className="flex flex-1 gap-3 overflow-hidden">
  <div className="flex-1 min-w-0">
    <InterviewOverlay ... />
  </div>
  <div className="w-80 min-w-0 flex-none" ...>
    <TeleprompterPanel ... />
  </div>
</div>
```

父容器 `overflow-hidden` 可能阻止了 InterviewOverlay 内部的滚动。

**修复方案**:
1. **给左侧容器添加独立滚动**: 在 `InterviewReplayOverlaySection` 的左侧容器添加 `overflow-y-auto` 和固定高度
   ```tsx
   <div className="flex-1 min-w-0 overflow-y-auto h-full">
     <InterviewOverlay ... />
   </div>
   ```
2. **检查 InterviewOverlay 内部**: `InterviewOverlay` → `CardViewport` 应该已经有 `h-full flex flex-col`，确保内容溢出时可以滚动
3. **验证 CardViewport 内容区**: `CardViewport` 的内容区域（QuestionArea + AnswerArea）需要能够自然溢出并触发滚动

### 拖拽实现

**核心逻辑**:
```typescript
const handleMouseDown = (e: React.MouseEvent) => {
  setIsDragging(true);
  startXRef.current = e.clientX;
  startLeftPercentRef.current = leftWidthPercent;

  // 防止文本选中
  document.body.style.userSelect = 'none';

  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup', handleMouseUp);
};

const handleMouseMove = (e: MouseEvent) => {
  if (!isDragging) return;

  const deltaX = e.clientX - startXRef.current;
  const containerWidth = containerRef.current?.offsetWidth ?? window.innerWidth;
  const deltaPercent = (deltaX / containerWidth) * 100;

  const newLeftPercent = Math.max(
    minLeftPercent,
    Math.min(maxLeftPercent, startLeftPercentRef.current + deltaPercent)
  );

  onResize(newLeftPercent);
};

const handleMouseUp = () => {
  setIsDragging(false);
  document.body.style.userSelect = '';
  document.removeEventListener('mousemove', handleMouseMove);
  document.removeEventListener('mouseup', handleMouseUp);
  onResizeEnd?.();
};
```

### 宽度范围计算

**屏幕宽度与像素映射** (假设 1920x1080):
- 默认 30% ≈ 320px (符合当前固定值)
- 最小 15% ≈ 160px (约 240px 的最小值在 1080p 下为 22%)
- 最大 50% ≈ 960px

**实际实现**:
- 使用百分比而非固定像素，适应不同屏幕
- min: 20% (约 240px @ 1200px viewport)
- max: 50%
- default: 30%

---

## 文件改动

### 新建文件
- `src/renderer/shared/ui/ResizableSplitter.tsx` - 可拖拽分隔条组件
- `src/renderer/shared/ui/__test__/ResizableSplitter.test.tsx` - 组件测试

### 修改文件
- `src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx` - 集成拖拽和修复滚动
- `src/renderer/store/settings/useSettingsStore.ts` - 添加 panelWidthPercent 设置

---

## 测试策略

### 单元测试
1. **ResizableSplitter**:
   - 渲染正确样式
   - mousedown 触发拖拽状态
   - mousemove 正确计算新宽度
   - 限制在 min/max 范围内
   - mouseup 清理事件监听

2. **InterviewReplayOverlaySection**:
   - 问答区可滚动
   - 提词器可独立滚动
   - 拖拽调整宽度更新状态
   - 宽度持久化到 store

### 集成测试
- 完整用户流程：切换 teleprompter 模式 → 拖拽调整宽度 → 滚动两个面板 → 切换回 standard 模式

---

## 验收标准

- [ ] 问答区在 teleprompter 模式下可正常滚动
- [ ] 提词器滚动不影响问答区，问答区滚动不影响提词器
- [ ] 拖拽分隔条可调整提词器宽度 (20%-50%)
- [ ] 调整后的宽度持久化，下次打开保持
- [ ] 拖拽时有视觉反馈
- [ ] 移动端/小屏幕适配正常

---

## 风险与注意事项

1. **滚动事件冲突**: 需要确保修复 bug 时不影响提词器的独立滚动
2. **性能**: 拖拽时使用 requestAnimationFrame 优化
3. **无障碍**: 考虑键盘用户如何调整宽度 (可后续添加)
4. **响应式**: 小屏幕下可能需要禁用拖拽或调整范围

---

## 实现步骤

1. 修复问答区滚动 bug
2. 创建 ResizableSplitter 组件
3. 集成到 InterviewReplayOverlaySection
4. 扩展 settings store
5. 添加测试
6. 验证和优化
