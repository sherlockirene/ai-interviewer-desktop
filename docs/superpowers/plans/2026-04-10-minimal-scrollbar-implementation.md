# Minimal 滚动条样式实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 统一项目中所有滚动条为极简细线风格（Minimal），支持亮/暗双主题

**Architecture:** 采用 CSS 类方案，在 `globals.css` 中定义 `.custom-scrollbar.minimal` 样式，然后为所有包含滚动内容的组件添加该类名

**Tech Stack:** Tailwind CSS v4, CSS Custom Properties, React, TypeScript

**Reference Spec:** `docs/superpowers/specs/2026-04-10-minimal-scrollbar-design.md`

---

## 文件结构

| 文件 | 责任 |
|------|------|
| `src/renderer/globals.css` | 定义滚动条 CSS 样式（已部分存在，需优化） |
| `src/renderer/shared/ui/primitives/__storybooks__/ScrollbarStyles.stories.tsx` | Storybook 示例（已存在，保留） |
| `src/renderer/shared/ui/primitives/DataTable.tsx` | 数据表格滚动区域 |
| `src/renderer/shared/ui/primitives/Markdown.tsx` | Markdown 渲染滚动 |
| `src/renderer/shared/ui/Modal/Modal.tsx` | 模态框内容滚动 |
| `src/renderer/shared/ui/NotificationHost/NotificationHost.tsx` | 通知列表滚动 |
| `src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx` | 问题区域滚动 |
| `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` | 答案结果滚动 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx` | 提词器面板滚动 |
| `src/renderer/features/interview/ui/layout/MainScreenShell.tsx` | 主屏布局滚动 |
| `src/renderer/features/settings/ui/SettingsPage/SettingsPageShell.tsx` | 设置页面滚动 |
| `src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx` | 回放列表滚动 |

---

## Task 1: 优化 globals.css 中的滚动条样式

**Files:**
- Modify: `src/renderer/globals.css:680-807`

**说明:** 当前的滚动条 CSS 已存在但需要优化，确保 Minimal 样式精简且正确

- [ ] **Step 1: 查看当前 CSS 定义**

Read: `src/renderer/globals.css:680-807`

- [ ] **Step 2: 优化 Minimal 样式定义**

Edit: `src/renderer/globals.css:689-724`

确保 Minimal 样式如下：

```css
/* ----- 方案 A: 极简细线 (Minimal) ----- */
.custom-scrollbar.minimal {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}

.custom-scrollbar.minimal::-webkit-scrollbar {
  width: 4px;
  height: 4px;
}

.custom-scrollbar.minimal::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar.minimal::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 2px;
}

.custom-scrollbar.minimal:hover::-webkit-scrollbar-thumb {
  background: rgb(0 0 0 / 0.2);
}

.custom-scrollbar.minimal:hover {
  scrollbar-color: rgb(0 0 0 / 0.2) transparent;
}

/* 暗色主题 - Minimal */
.dark .custom-scrollbar.minimal:hover::-webkit-scrollbar-thumb {
  background: rgb(255 255 255 / 0.2);
}

.dark .custom-scrollbar.minimal:hover {
  scrollbar-color: rgb(255 255 255 / 0.2) transparent;
}
```

- [ ] **Step 3: 删除其他方案的样式（保持代码整洁）**

由于我们只使用 Minimal 方案，删除 Rounded 和 Overlay 的样式定义（保留在 Storybook 中作为文档）

Edit: `src/renderer/globals.css`
移除 `.custom-scrollbar.rounded` 和 `.custom-scrollbar.overlay` 相关规则

- [ ] **Step 4: 运行 lint 检查**

Run: `pnpm lint`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add src/renderer/globals.css
git commit -m "style(scrollbar): optimize minimal scrollbar CSS for production"
```

---

## Task 2: 更新核心 UI 组件 - DataTable

**Files:**
- Modify: `src/renderer/shared/ui/primitives/DataTable.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/shared/ui/primitives/DataTable.tsx`

- [ ] **Step 2: 定位滚动容器**

找到包含 `overflow` 或 `overflow-x` / `overflow-y` 的元素

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

Edit: 在滚动容器上添加 `custom-scrollbar minimal` 类

Before:
```tsx
<div className="overflow-auto ...">
```

After:
```tsx
<div className="overflow-auto custom-scrollbar minimal ...">
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/shared/ui/primitives/DataTable.tsx
git commit -m "style(DataTable): apply minimal scrollbar style"
```

---

## Task 3: 更新核心 UI 组件 - Markdown

**Files:**
- Modify: `src/renderer/shared/ui/primitives/Markdown.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/shared/ui/primitives/Markdown.tsx`

- [ ] **Step 2: 定位滚动容器**

找到包含 overflow 的元素

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

Edit: 添加 `custom-scrollbar minimal` 到滚动容器

- [ ] **Step 4: Commit**

```bash
git add src/renderer/shared/ui/primitives/Markdown.tsx
git commit -m "style(Markdown): apply minimal scrollbar style"
```

---

## Task 4: 更新 Modal 组件

**Files:**
- Modify: `src/renderer/shared/ui/Modal/Modal.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/shared/ui/Modal/Modal.tsx`

- [ ] **Step 2: 定位滚动容器**

通常 Modal 的内容区域需要滚动

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

Edit: 添加 `custom-scrollbar minimal` 到 Modal 内容区域

- [ ] **Step 4: Commit**

```bash
git add src/renderer/shared/ui/Modal/Modal.tsx
git commit -m "style(Modal): apply minimal scrollbar style"
```

---

## Task 5: 更新 NotificationHost 组件

**Files:**
- Modify: `src/renderer/shared/ui/NotificationHost/NotificationHost.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/shared/ui/NotificationHost/NotificationHost.tsx`

- [ ] **Step 2: 定位滚动容器**

通知列表可能需要滚动

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

Edit: 添加 `custom-scrollbar minimal` 类

- [ ] **Step 4: Commit**

```bash
git add src/renderer/shared/ui/NotificationHost/NotificationHost.tsx
git commit -m "style(NotificationHost): apply minimal scrollbar style"
```

---

## Task 6: 更新面试核心组件 - QuestionArea

**Files:**
- Modify: `src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx`

- [ ] **Step 2: 定位滚动容器**

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx
git commit -m "style(QuestionArea): apply minimal scrollbar style"
```

---

## Task 7: 更新答案区域组件

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`

- [ ] **Step 2: 定位滚动容器**

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx
git commit -m "style(AnswerAreaResult): apply minimal scrollbar style"
```

---

## Task 8: 更新提词器面板

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx`

- [ ] **Step 2: 定位滚动容器**

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx
git commit -m "style(TeleprompterPanel): apply minimal scrollbar style"
```

---

## Task 9: 更新主屏布局

**Files:**
- Modify: `src/renderer/features/interview/ui/layout/MainScreenShell.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/features/interview/ui/layout/MainScreenShell.tsx`

- [ ] **Step 2: 定位滚动容器**

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/layout/MainScreenShell.tsx
git commit -m "style(MainScreenShell): apply minimal scrollbar style"
```

---

## Task 10: 更新设置页面

**Files:**
- Modify: `src/renderer/features/settings/ui/SettingsPage/SettingsPageShell.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/features/settings/ui/SettingsPage/SettingsPageShell.tsx`

- [ ] **Step 2: 定位滚动容器**

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/settings/ui/SettingsPage/SettingsPageShell.tsx
git commit -m "style(SettingsPageShell): apply minimal scrollbar style"
```

---

## Task 11: 更新回放列表

**Files:**
- Modify: `src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx`

- [ ] **Step 1: 读取当前文件**

Read: `src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx`

- [ ] **Step 2: 定位滚动容器**

- [ ] **Step 3: 添加 custom-scrollbar minimal 类**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx
git commit -m "style(InterviewReplayList): apply minimal scrollbar style"
```

---

## Task 12: 更新更多组件（批量处理）

**说明:** 处理剩余需要滚动条样式的组件

**Files to check and update:**
- `src/renderer/shared/ui/primitives/__storybooks__/BulletList.stories.tsx`
- `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`
- `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`
- `src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx`
- `src/renderer/features/interview/ui/InterviewReplayDetail.tsx`
- `src/renderer/features/interview/ui/interviewContext/PrimitivesStructuredInfoCard.tsx`
- `src/renderer/features/interview/ui/answerArea/ImagePreview.tsx`
- `src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx`
- `src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx`
- `src/renderer/shared/ui/shared/ui/avatarMenu.tsx`
- `src/renderer/shared/ui/NotificationHost/notificationHost/NotificationList.tsx`
- `src/renderer/shared/ui/AboutDiagnosticsPage/AboutDiagnosticsPage.tsx`
- `src/renderer/features/settings/ui/SettingsPage/SettingsPageSectionNav.tsx`
- `src/renderer/features/interview/ui/teleprompter/TeleprompterResizablePanel.tsx`
- `src/renderer/features/interview/ui/pendingQuestionPanel/SttCapturePanel.tsx`
- `src/renderer/features/interview/ui/interviewContext/wordCloud/InterviewContextWordCloudPanel.tsx`
- `src/renderer/features/interview/ui/InterviewEmptyGuide.tsx`
- `src/renderer/features/auth/ui/AuthSessionSettingsSection.tsx`

- [ ] **Step 1: 批量读取并检查每个文件**

对于每个文件，检查是否包含 overflow 样式

- [ ] **Step 2: 为需要的文件添加 custom-scrollbar minimal 类**

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "style(ui): apply minimal scrollbar to remaining components"
```

---

## Task 13: 手动验证

- [ ] **Step 1: 启动开发服务器**

Run: `pnpm dev`

- [ ] **Step 2: 验证亮色主题**

1. 打开应用
2. 找到带有滚动的区域（如设置页、面试页面）
3. 验证：
   - 默认状态滚动条透明（不可见）
   - Hover 时显示 4px 深色细线

- [ ] **Step 3: 验证暗色主题**

1. 切换到暗色主题
2. 验证：
   - 默认状态滚动条透明
   - Hover 时显示 4px 亮色细线

- [ ] **Step 4: 验证水平滚动条**

找到水平滚动的区域，验证同样适用

- [ ] **Step 5: 验证 Storybook 示例**

Run: `pnpm storybook`

访问 Scrollbar Styles 页面，确认示例工作正常

---

## Task 14: 运行测试

- [ ] **Step 1: 运行 lint**

Run: `pnpm lint`
Expected: No errors

- [ ] **Step 2: 运行类型检查**

Run: `pnpm typecheck`
Expected: No errors

- [ ] **Step 3: 运行单元测试**

Run: `pnpm vitest`
Expected: All tests pass

---

## Task 15: 最终提交

- [ ] **Step 1: 检查 git 状态**

Run: `git status`
Expected: All relevant files staged

- [ ] **Step 2: 创建总结 commit（如果需要）**

```bash
git commit -m "style(scrollbar): unify all scrollbars with minimal style

- Add custom-scrollbar.minimal class to globals.css
- Apply minimal scrollbar style to all scrollable components
- Support both light and dark themes
- Hover state shows 4px subtle line (rgb 0/0/0 / 0.2 for light, rgb 255/255/255 / 0.2 for dark)
- Default state is fully transparent
- Keep Storybook examples for documentation"
```

---

## 完成标准

- [ ] 所有 51 个包含 overflow 的文件已检查
- [ ] 所有需要滚动条样式的组件已添加 `custom-scrollbar minimal` 类
- [ ] CSS 样式已优化并清理
- [ ] Lint 通过
- [ ] Typecheck 通过
- [ ] 单元测试通过
- [ ] 手动验证亮/暗主题都正常工作
