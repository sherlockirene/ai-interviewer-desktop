# Primitives Soft Surface UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改数据结构与业务逻辑的前提下，统一美化 primitives 组件，消除简历/岗位页面的横线切割感。

**Architecture:** 采用 Soft Surface 视觉方向，统一 primitives 的间距、层级、边框与色阶。保持现有 props 与 data-attributes 兼容，只改 className、容器结构和视觉排版。通过 Storybook + 组件单测 + interviewContext 关键回归验证 UI 一致性。

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest, Storybook

---

## File Structure

- Modify: `src/renderer/shared/ui/primitives/FieldGroup.tsx`
  - 负责分组标题与分组容器视觉层级，去除线性切割感。
- Modify: `src/renderer/shared/ui/primitives/Text.tsx`
  - 负责文本变体的统一字级与行高节奏。
- Modify: `src/renderer/shared/ui/primitives/ChipCloud.tsx`
  - 负责芯片云样式统一与多行块感。
- Modify: `src/renderer/shared/ui/primitives/BulletList.tsx`
  - 负责列表项间距、bullet 对齐与阅读节奏。
- Modify: `src/renderer/shared/ui/primitives/CollapsiblePanel.tsx`
  - 负责可折叠面板头部与内容区视觉一体性。
- Modify: `src/renderer/shared/ui/primitives/DataTable.tsx`
  - 负责表头/行层次和弱网格化处理。
- Modify: `src/renderer/shared/ui/primitives/Timeline.tsx`
  - 负责时间线节点、连线与内容层级。
- Modify: `src/renderer/shared/ui/primitives/__storybooks__/*.stories.tsx`
  - 展示新视觉状态，保留原有语义场景。
- Modify: `src/renderer/shared/ui/primitives/__test__/*.test.tsx`
  - 仅更新必要视觉断言，保持语义断言不变。

---

### Task 1: Baseline and Safety Net

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/__test__/CompactSummaryView.displayMode.test.tsx`
- Test: `src/renderer/features/interview/ui/interviewContext/__test__/CompactSummaryView.displayMode.test.tsx`

- [ ] **Step 1: Add a visual regression expectation for "no heavy separators"**

```tsx
it('does not render dense full-width separator pattern in expanded details', () => {
  const separators = container.querySelectorAll('[class*="border-t"][class*="border-"]');
  expect(separators.length).toBeLessThan(4);
});
```

- [ ] **Step 2: Run test to verify it fails (RED)**

Run: `pnpm test --run src/renderer/features/interview/ui/interviewContext/__test__/CompactSummaryView.displayMode.test.tsx`
Expected: FAIL with separator-related assertion.

- [ ] **Step 3: Keep this test as migration guard (do not implement fix here)**

```ts
// Keep failing test in branch until primitive refactor tasks are completed.
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/__test__/CompactSummaryView.displayMode.test.tsx
git commit -m "test(primitives-ui): 增加页面分隔线密度回归断言"
```

---

### Task 2: FieldGroup Soft Surface

**Files:**
- Modify: `src/renderer/shared/ui/primitives/FieldGroup.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/FieldGroup.test.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/FieldGroup.stories.tsx`

- [ ] **Step 1: Add failing test for soft-surface container class and no hard separators**

```tsx
it('uses soft-surface container instead of hard separator layout', () => {
  const group = container.querySelector('[data-field-group]');
  expect(group?.className).toContain('rounded-lg');
  expect(group?.className).toContain('bg-zinc-900/35');
  expect(group?.className).not.toContain('border-t');
});
```

- [ ] **Step 2: Run test to verify it fails (RED)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/FieldGroup.test.tsx`
Expected: FAIL with missing class assertion.

- [ ] **Step 3: Implement minimal visual update in FieldGroup**

```tsx
return (
  <section
    className={[
      'rounded-lg bg-zinc-900/35 ring-1 ring-white/10 px-3 py-3',
      'space-y-3',
      className || '',
    ].join(' ')}
    data-field-group
  >
    <h3 className="text-xs font-medium text-zinc-400 tracking-wide">{title}</h3>
    <div className={layout === 'horizontal' ? 'flex flex-wrap gap-3' : 'space-y-2'}>
      {children}
    </div>
  </section>
);
```

- [ ] **Step 4: Run tests and update storybook if needed (GREEN)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/FieldGroup.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/shared/ui/primitives/FieldGroup.tsx src/renderer/shared/ui/primitives/__test__/FieldGroup.test.tsx src/renderer/shared/ui/primitives/__storybooks__/FieldGroup.stories.tsx
git commit -m "style(primitives-ui): 优化FieldGroup为软表面分组样式"
```

---

### Task 3: Text Hierarchy

**Files:**
- Modify: `src/renderer/shared/ui/primitives/Text.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/Text.test.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/Text.stories.tsx`

- [ ] **Step 1: Add failing tests for updated typography rhythm**

```tsx
it('applies updated hierarchy for title and body variants', () => {
  const title = container.querySelector('[data-text-variant="title"]');
  const body = container.querySelector('[data-text-variant="body"]');
  expect(title?.className).toContain('leading-6');
  expect(body?.className).toContain('leading-6');
});
```

- [ ] **Step 2: Run test to verify it fails (RED)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/Text.test.tsx`
Expected: FAIL with class mismatch.

- [ ] **Step 3: Implement minimal class updates (no API changes)**

```ts
const variantClasses = {
  hero: 'text-2xl font-semibold leading-8',
  title: 'text-base font-medium leading-6',
  subtitle: 'text-sm font-medium leading-6',
  body: 'text-sm leading-6',
  caption: 'text-xs leading-5',
};
```

- [ ] **Step 4: Run tests (GREEN)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/Text.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/shared/ui/primitives/Text.tsx src/renderer/shared/ui/primitives/__test__/Text.test.tsx src/renderer/shared/ui/primitives/__storybooks__/Text.stories.tsx
git commit -m "style(primitives-ui): 统一Text字级与行高层次"
```

---

### Task 4: ChipCloud + BulletList Visual Cohesion

**Files:**
- Modify: `src/renderer/shared/ui/primitives/ChipCloud.tsx`
- Modify: `src/renderer/shared/ui/primitives/BulletList.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/ChipCloud.test.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/BulletList.test.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/ChipCloud.stories.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/BulletList.stories.tsx`

- [ ] **Step 1: Add failing tests for chip and bullet spacing consistency**

```tsx
it('renders chips with unified soft-surface style', () => {
  const chip = container.querySelector('[data-chip-cloud] span');
  expect(chip?.className).toContain('rounded-md');
  expect(chip?.className).toContain('ring-1');
});
```

```tsx
it('renders bullets with consistent spacing and alignment', () => {
  const bullet = container.querySelector('[data-bullet-marker]');
  expect(bullet?.className).toContain('mt-2');
});
```

- [ ] **Step 2: Run tests to verify failures (RED)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/ChipCloud.test.tsx src/renderer/shared/ui/primitives/__test__/BulletList.test.tsx`
Expected: FAIL with class assertions.

- [ ] **Step 3: Implement minimal UI updates**

```tsx
// ChipCloud chip class
'className="inline-flex items-center rounded-md px-2 py-0.5 text-xs ring-1 ..."'

// BulletList marker class
'className="mt-2 h-1.5 w-1.5 rounded-full bg-zinc-500/80"'
```

- [ ] **Step 4: Run tests (GREEN)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/ChipCloud.test.tsx src/renderer/shared/ui/primitives/__test__/BulletList.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/shared/ui/primitives/ChipCloud.tsx src/renderer/shared/ui/primitives/BulletList.tsx src/renderer/shared/ui/primitives/__test__/ChipCloud.test.tsx src/renderer/shared/ui/primitives/__test__/BulletList.test.tsx src/renderer/shared/ui/primitives/__storybooks__/ChipCloud.stories.tsx src/renderer/shared/ui/primitives/__storybooks__/BulletList.stories.tsx
git commit -m "style(primitives-ui): 统一ChipCloud与BulletList视觉节奏"
```

---

### Task 5: CollapsiblePanel Soft Interaction

**Files:**
- Modify: `src/renderer/shared/ui/primitives/CollapsiblePanel.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/CollapsiblePanel.test.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/CollapsiblePanel.stories.tsx`

- [ ] **Step 1: Add failing test for cohesive panel surface classes**

```tsx
it('uses cohesive surface for header and content', () => {
  const panel = container.querySelector('[data-collapsible-panel]');
  expect(panel?.className).toContain('rounded-lg');
  expect(panel?.className).toContain('ring-white/10');
});
```

- [ ] **Step 2: Run test to verify failure (RED)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/CollapsiblePanel.test.tsx`
Expected: FAIL with class assertion.

- [ ] **Step 3: Implement minimal visual update**

```tsx
<div className="rounded-lg bg-zinc-900/35 ring-1 ring-white/10" data-collapsible-panel>
  ...
</div>
```

- [ ] **Step 4: Run tests (GREEN)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/CollapsiblePanel.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/shared/ui/primitives/CollapsiblePanel.tsx src/renderer/shared/ui/primitives/__test__/CollapsiblePanel.test.tsx src/renderer/shared/ui/primitives/__storybooks__/CollapsiblePanel.stories.tsx
git commit -m "style(primitives-ui): 优化CollapsiblePanel交互层次"
```

---

### Task 6: DataTable and Timeline De-Linearity

**Files:**
- Modify: `src/renderer/shared/ui/primitives/DataTable.tsx`
- Modify: `src/renderer/shared/ui/primitives/Timeline.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx`
- Test: `src/renderer/shared/ui/primitives/__test__/Timeline.test.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/DataTable.stories.tsx`
- Story: `src/renderer/shared/ui/primitives/__storybooks__/Timeline.stories.tsx`

- [ ] **Step 1: Add failing tests for reduced hard-line table/timeline style**

```tsx
it('table header uses soft surface instead of hard divider', () => {
  const thead = container.querySelector('thead');
  expect(thead?.className).toContain('bg-zinc-900/45');
  expect(thead?.className).not.toContain('border-b border-zinc-700');
});
```

```tsx
it('timeline line and node use muted contrast', () => {
  const line = container.querySelector('[data-timeline-line]');
  expect(line?.className).toContain('bg-white/10');
});
```

- [ ] **Step 2: Run tests to verify failure (RED)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx src/renderer/shared/ui/primitives/__test__/Timeline.test.tsx`
Expected: FAIL with class assertions.

- [ ] **Step 3: Implement minimal visual update (no structural API change)**

```tsx
// DataTable
<thead className="bg-zinc-900/45">...</thead>
<tbody className="divide-y divide-white/5">...</tbody>

// Timeline
<div className="w-px flex-1 bg-white/10 my-2" data-timeline-line />
<div className="w-2 h-2 rounded-full bg-zinc-400/80" data-timeline-dot />
```

- [ ] **Step 4: Run tests (GREEN)**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx src/renderer/shared/ui/primitives/__test__/Timeline.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/shared/ui/primitives/DataTable.tsx src/renderer/shared/ui/primitives/Timeline.tsx src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx src/renderer/shared/ui/primitives/__test__/Timeline.test.tsx src/renderer/shared/ui/primitives/__storybooks__/DataTable.stories.tsx src/renderer/shared/ui/primitives/__storybooks__/Timeline.stories.tsx
git commit -m "style(primitives-ui): 弱化DataTable与Timeline线性分割"
```

---

### Task 7: Full Visual Regression and Interview Context Validation

**Files:**
- Verify only: `src/renderer/features/interview/ui/interviewContext/*`
- Verify only: `src/renderer/features/interview/ui/smartLayout/*`

- [ ] **Step 1: Run targeted primitive test suite**

Run: `pnpm test --run src/renderer/shared/ui/primitives/__test__/FieldGroup.test.tsx src/renderer/shared/ui/primitives/__test__/Text.test.tsx src/renderer/shared/ui/primitives/__test__/ChipCloud.test.tsx src/renderer/shared/ui/primitives/__test__/BulletList.test.tsx src/renderer/shared/ui/primitives/__test__/CollapsiblePanel.test.tsx src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx src/renderer/shared/ui/primitives/__test__/Timeline.test.tsx`
Expected: All PASS.

- [ ] **Step 2: Run interview context regression checks**

Run: `pnpm test --run src/renderer/features/interview/ui/interviewContext/__test__/CompactSummaryView.displayMode.test.tsx src/renderer/features/interview/ui/interviewContext/__test__/ResumeInfoCard.baseline.test.tsx src/renderer/features/interview/ui/interviewContext/__test__/JobInfoCard.baseline.test.tsx`
Expected: All PASS.

- [ ] **Step 3: Run storybook smoke verification**

Run: `pnpm storybook:front`
Expected: primitives stories render with soft-surface style and no dense separator feel.

- [ ] **Step 4: Commit (if any residual visual/test adjustments)**

```bash
git add src/renderer/shared/ui/primitives src/renderer/features/interview/ui/interviewContext/__test__/CompactSummaryView.displayMode.test.tsx
git commit -m "test(primitives-ui): 完成统一视觉回归校验"
```

---

## Plan Self-Review

- Spec coverage: 已覆盖 7 个 primitives 的样式与布局改造、统一视觉系统、回归验证与风险处理。
- Placeholder scan: 无 `TBD/TODO/implement later` 语句。
- Type/API consistency: 全部任务保持 props 与数据结构不变，仅处理 className/布局与必要视觉断言。

