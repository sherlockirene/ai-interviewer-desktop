# Dock 风格卡片时间线设计

**日期:** 2026-04-17
**状态:** 草案

## 问题描述

当问答卡片数量增多时，时间线导航栏上所有状态圆点都以相同尺寸（`h-2.5 w-2.5`）渲染。当前卡片的指示器（一个 `h-1.5 w-1.5` 的半透明小点）淹没在圆点中，用户无法快速识别自己正在查看哪张卡片。

## 设计决策

结合两种方案：

1. **当前卡片显著放大** — 当前卡片节点使用 22px 大圆点，带青色呼吸光晕，下方显示卡片序号。
2. **Dock 风格悬停放大** — 所有圆点从左到右排列（不缩略、不折叠）。鼠标进入时间线区域时，附近圆点按离散阶梯平滑放大，模拟 macOS Dock 的放大效果。

## 交互行为

### 当前卡片指示
- 当前节点：22px 圆点，青色，`animate-pulse` 呼吸光晕，下方显示序号。
- 非当前节点：默认 8px 圆点，按现有 `TimelineStatus` 着色（`idle`/`generating`/`partial`/`done`/`error`），颜色与 `CardViewport.tsx` 中已有的 `resolveTimelineDotClass` 保持一致。

### Dock 悬停放大
- 鼠标在时间线容器内移动时，计算距光标最近的 5 个节点。
- **离散阶梯放大**（非高斯公式）：最近 1.8x，次近 1.5x，第三 1.2x，其余 1x（不变）。
- 过渡效果：CSS `transform: scale()` + 150ms ease-out。
- 鼠标离开时间线容器后，所有节点恢复默认尺寸。

### 悬停提示
- 鼠标悬停在节点上时，上方弹出小浮层。
- 文字使用本地化常量，不内联硬编码。通过 `tooltipText` prop 传入格式化函数。
- 样式：半透明深色背景，低对比度边框，无重阴影。

### 点击跳转
- 点击任意节点跳转到对应卡片，保持现有的 slide 动画。
- 20+ 卡片时，时间线容器可横向滚动，当前节点自动居中。

## 组件架构

### 文件变更

```
src/renderer/features/interview/ui/interviewOverlay/
├── CardViewport.tsx                      ← 将内联时间线替换为 <DockTimeline />
├── DockTimeline.tsx                      ← 新增：Dock 风格时间线（仅布局+事件绑定）
├── dockTimeline/
│   ├── DockTimelineTooltip.tsx           ← 新增：提示浮层组件（≤150 行）
│   └── __test__/
│   │   ├── DockTimeline.test.tsx         ← 组件行为测试
│   │   ├── DockTimelineTooltip.test.tsx  ← 浮层组件测试
│   │   └── dockScale.test.ts             ← 放大计算纯函数测试
│   └── utils/
│       └── dockScale.ts                  ← 纯计算函数（放大比例/位置）
└── dockTimeline/__storybooks__/
    └── DockTimeline.stories.tsx          ← Storybook 故事
```

`CardViewport` 的公开 props 接口不变，仅内部时间线渲染逻辑替换。

### DockTimeline 组件

```typescript
interface DockTimelineTooltipText {
  format: (index: number, preview?: string) => string;
}

interface DockTimelineProps {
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
  tooltipText?: DockTimelineTooltipText;
}
```

### 关键实现细节

1. **鼠标追踪**：容器 `onMouseMove`，将 `clientX` 转换为相对位置，通过边界矩形计算最近节点索引。
2. **放大计算**：纯函数 `utils/dockScale.ts` — 给定 `hoverIndex` 和 `nodeIndex`，返回 `scale: number`。使用离散阶梯映射。
3. **可滚动容器**：`cardCount > 20` 时设置 `overflow-x: auto`，当前节点通过 `scrollIntoView({ inline: 'center' })` 居中。
4. **无 requestAnimationFrame**：全部用 CSS transition 实现平滑缩放。
5. **文件大小保护**：`DockTimeline.tsx` 只做布局和事件绑定。浮层渲染抽到 `DockTimelineTooltip.tsx`，计算逻辑抽到 `dockScale.ts`。

## 边界情况处理

- **单张卡片**：时间线禁用，不可交互。
- **零张卡片**：由父组件处理空状态，不渲染时间线。
- **超长会话（50+ 卡片）**：容器横向滚动，当前节点保持可见区域中央。
- **触屏设备**：无悬停效果，点击直接跳转。

## TDD 执行计划

遵循 Guard Rules 的 TDD 强制门控（Agents.md §TDD Mandatory Gate）：

### 第一阶段：放大计算（红 → 绿 → 重构）

1. **写测试**：`dockScale.test.ts` — `calculateNodeScale(hoverIndex, nodeIndex, totalNodes)` 离散距离-放大映射。
   - 悬停在 5 号，节点在 5 → 1.8x
   - 悬停在 5 号，节点在 4 或 6 → 1.5x
   - 悬停在 5 号，节点在 3 或 7 → 1.2x
   - 悬停在 5 号，节点在 1 或 9 → 1.0x
   - 无悬停（hoverIndex === null）→ 全部 1.0x
2. **运行测试**：确认失败（红）。
3. **实现**：`dockScale.ts` 中的 `calculateNodeScale` 纯函数。
4. **运行测试**：确认通过（绿）。

### 第二阶段：提示浮层（红 → 绿 → 重构）

1. **写测试**：`DockTimelineTooltip.test.tsx` — 不同 index/preview 组合的渲染。
   - 仅有 index 时渲染格式化文字。
   - index + preview 时渲染（截断至 40 字符）。
   - `visible === false` 时不渲染。
2. **运行测试**：确认失败（红）。
3. **实现**：`DockTimelineTooltip.tsx`。
4. **运行测试**：确认通过（绿）。

### 第三阶段：DockTimeline 组件（红 → 绿 → 重构）

1. **写测试**：`DockTimeline.test.tsx` — 组件行为。
   - 渲染所有节点，状态颜色正确。
   - 当前节点具有更大尺寸和青色样式。
   - 点击节点 N 调用 `onSelectCardIndex(N)`。
   - 20+ 卡片 → 容器可滚动。
   - 单张卡片 → 时间线禁用。
2. **运行测试**：确认失败（红）。
3. **实现**：`DockTimeline.tsx`。
4. **运行测试**：确认通过（绿）。
5. **Storybook**：`DockTimeline.stories.tsx` — idle、generating、当前高亮、悬停放大等状态。

### 第四阶段：集成

1. **修改**：`CardViewport.tsx` — 将内联时间线替换为 `<DockTimeline />`。
2. **回归**：运行现有 `CardViewport` 测试，确认行为不变。
3. **截图测试**：验证 Dock 放大效果的视觉状态。
