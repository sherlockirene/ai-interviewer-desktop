# Minimal 滚动条样式设计规格

> 将项目所有滚动条统一为极简细线风格

## 目标

统一项目中所有滚动条的视觉风格，使用极简细线方案（Minimal）：
- 滚动条宽度：4px
- 默认状态：完全透明
- Hover 状态：显示 subtle 的深色/亮色细线
- 支持亮色和暗色双主题

## 设计细节

### 视觉规范

| 属性 | 亮色主题 | 暗色主题 |
|------|---------|---------|
| 默认状态 | 透明 | 透明 |
| Hover 状态 | `rgb(0 0 0 / 0.2)` | `rgb(255 255 255 / 0.2)` |
| 宽度 | 4px | 4px |
| 圆角 | 2px | 2px |

### CSS 类结构

```css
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

.dark .custom-scrollbar.minimal:hover::-webkit-scrollbar-thumb {
  background: rgb(255 255 255 / 0.2);
}
```

## 实施范围

### 需要修改的文件

1. **`src/renderer/globals.css`** - 添加/更新滚动条样式定义
2. **所有包含 `overflow` 的组件** - 添加 `custom-scrollbar minimal` 类

### 已识别需要修改的组件（51 个文件）

根据项目搜索，以下文件包含 `overflow` 样式需要统一：

**核心 UI 组件：**
- `src/renderer/shared/ui/primitives/DataTable.tsx`
- `src/renderer/shared/ui/primitives/Markdown.tsx`
- `src/renderer/shared/ui/Modal/Modal.tsx`
- `src/renderer/shared/ui/NotificationHost/NotificationHost.tsx`

**面试功能模块：**
- `src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx`
- `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`
- `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx`
- `src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor.tsx`
- `src/renderer/features/interview/ui/interviewContext/wordCloud/InterviewContextWordCloudPanel.tsx`
- `src/renderer/features/interview/ui/layout/MainScreenShell.tsx`

**设置和配置：**
- `src/renderer/features/settings/ui/SettingsPage/SettingsPageShell.tsx`
- `src/renderer/features/settings/ui/SettingsPage/SettingsPageSectionNav.tsx`

**回放功能：**
- `src/renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList.tsx`

以及其他包含滚动需求的组件...

## 实现策略

采用 **CSS 全局覆盖** + **组件类名添加** 的方式：

1. 在 `globals.css` 中定义 `.custom-scrollbar.minimal` 样式
2. 为所有需要自定义滚动条的组件添加该类
3. 保留 Storybook 示例用于文档和测试

## 测试验证

1. 在 Storybook 中验证三种样式（已完成）
2. 在应用中验证亮色/暗色主题下的滚动条表现
3. 验证 hover 状态正确触发
4. 验证水平滚动条同样适用

## 验收标准

- [ ] 所有滚动区域使用统一的极简滚动条样式
- [ ] 亮色主题下 hover 显示 `rgb(0 0 0 / 0.2)` 细线
- [ ] 暗色主题下 hover 显示 `rgb(255 255 255 / 0.2)` 细线
- [ ] 默认状态下滚动条完全透明
- [ ] Storybook 示例保留用于文档
