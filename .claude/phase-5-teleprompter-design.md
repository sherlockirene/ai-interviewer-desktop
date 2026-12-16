# Phase 5: 提词器板块功能设计文档

## 设计调整说明（v2）

根据用户反馈，方案从"覆盖式提词器"调整为"双模式提词器"：

### 三种视图模式

1. **标准视图** (Standard)
   - 显示原有 AnswerArea（Summary + Key Points + Explanation）
   - 提词器面板隐藏

2. **提词器视图** (Teleprompter - Side)
   - 原有 AnswerArea 保持显示
   - 提词器面板显示在**答案卡片的右侧**
   - 使用 Split.js 实现可调整宽度的分栏布局

3. **专注模式** (Focus Mode)
   - 提词器面板**覆盖问题答案区**（CardViewport 区域）
   - **Pending Question 区域保持可见**
   - StatusBar 保持可见

### 布局示意图

```
┌─────────────────────────────────────────────────────────────┐
│  Pending Question Panel (所有模式保持可见)                    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────────┐  ┌───────────────────────┐        │
│  │                     │  │                       │        │
│  │   QuestionArea      │  │   TeleprompterPanel   │        │
│  │                     │  │   (提词器视图)         │        │
│  ├─────────────────────┤  │                       │        │
│  │                     │  │   • Summary           │        │
│  │   AnswerArea        │  │   • Key Points        │        │
│  │                     │  │   • Explanation       │        │
│  │   • Summary         │  │   • Reasoning         │        │
│  │   • Key Points      │  │                       │        │
│  │   • Explanation     │  │   [自动滚动中...]      │        │
│  │                     │  │                       │        │
│  └─────────────────────┘  └───────────────────────┘        │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│  Status Bar (所有模式保持可见)                               │
└─────────────────────────────────────────────────────────────┘

专注模式 (Focus Mode):
┌─────────────────────────────────────────────────────────────┐
│  Pending Question Panel (保持可见)                          │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────┐   │
│  │                                                     │   │
│  │              TeleprompterPanel                      │   │
│  │              (覆盖 CardViewport)                    │   │
│  │                                                     │   │
│  │   ┌─────────────────────────────────────────┐      │   │
│  │   │                                         │      │   │
│  │   │     Summary 居中显示                     │      │   │
│  │   │     (窄列宽度 200-400px)                 │      │   │
│  │   │                                         │      │   │
│  │   │     Key Points                          │      │   │
│  │   │     Explanation                         │      │   │
│  │   │     Reasoning                           │      │   │
│  │   │                                         │      │   │
│  │   │     [自动滚动 ▶]                        │      │   │
│  │   │                                         │      │   │
│  │   └─────────────────────────────────────────┘      │   │
│  │                                                     │   │
│  └─────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────┤
│  Status Bar (保持可见)                                      │
└─────────────────────────────────────────────────────────────┘
```

## 技术要点

### 布局实现

#### 提词器视图（Side Mode）
使用 `react-split` 实现左右分栏：
```tsx
<Split
  sizes={[60, 40]}  // 左侧答案区 60%，右侧提词器 40%
  minSize={[300, 200]}
  maxSize={[600, 400]}
  gutterSize={8}
>
  <CardViewport>...</CardViewport>
  <TeleprompterPanel />
</Split>
```

#### 专注模式（Focus Mode）
使用绝对定位覆盖：
```tsx
{focusMode && (
  <div className="absolute inset-0 z-50 bg-surface1">
    <TeleprompterPanel fullScreen />
  </div>
)}
```

### 视图切换按钮组

```
[标准视图 | 提词器 | 专注模式 ▣]
```
- 三个按钮，当前激活态高亮
- 支持 Ctrl/Cmd + T 循环切换

## TDD 实施要点

### p5-s1: SettingsStore 类型
测试验证：
- TeleprompterSettings 类型包含所有字段
- 默认值正确

### p5-s2: useTeleprompterSettings Hook
测试验证：
- Hook 返回正确的设置和 setter
- 设置持久化到 localStorage

### p5-s3: TeleprompterPanel 组件
测试验证：
- 渲染所有内容（Summary/KeyPoints/Explanation/Reasoning）
- 宽度根据设置动态调整
- 内容居中显示

### p5-s4: TeleprompterSettings 设置面板
测试验证：
- 所有控件交互正常
- 设置变更实时生效

### p5-s5: TeleprompterViewToggle 视图切换
测试验证：
- 三个视图按钮正常切换
- 专注模式不影响 pending question

### p5-s6: useTeleprompterAutoScroll Hook
测试验证：
- 自动滚动速度可调
- 鼠标悬停暂停
- 手动滚动暂停
- 到底部停止

### p5-s7-p5-s10: 集成测试
测试验证：
- 所有视图模式正常工作
- 设置持久化
- 不影响现有功能

## 关键文件清单

| 文件 | 操作 | 说明 |
|-----|-----|-----|
| `src/renderer/store/settings/__test__/settingsStore.teleprompter.test.ts` | 新增 | SettingsStore 测试 |
| `src/renderer/store/settings/settingsStore.types.ts` | 修改 | 添加 TeleprompterSettings |
| `src/renderer/store/settings/settingsStoreDefaults.ts` | 修改 | 添加默认配置 |
| `src/renderer/store/settings/settingsStore.actions.ts` | 修改 | 添加 Actions |
| `src/renderer/features/interview/ui/answerArea/teleprompter/useTeleprompterSettings.ts` | 新增 | Hook |
| `src/renderer/features/interview/ui/answerArea/teleprompter/__test__/useTeleprompterSettings.test.ts` | 新增 | Hook 测试 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx` | 新增 | 主组件 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterPanel.behavior.test.tsx` | 新增 | 组件测试 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterSettings.tsx` | 新增 | 设置面板 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterSettings.behavior.test.tsx` | 新增 | 设置面板测试 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle.tsx` | 新增 | 视图切换 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterViewToggle.behavior.test.tsx` | 新增 | 切换测试 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/useTeleprompterAutoScroll.ts` | 新增 | 自动滚动 Hook |
| `src/renderer/features/interview/ui/answerArea/teleprompter/__test__/useTeleprompterAutoScroll.test.ts` | 新增 | 自动滚动测试 |
| `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` | 修改 | 集成提词器 |
| `src/renderer/features/interview/ui/answerArea/__test__/AnswerArea.teleprompter.test.tsx` | 新增 | AnswerArea 集成测试 |
| `src/renderer/features/interview/ui/InterviewOverlay.tsx` | 修改 | 布局适配 |
| `src/renderer/features/interview/ui/interviewOverlay/__test__/InterviewOverlay.teleprompter.test.tsx` | 新增 | Overlay 集成测试 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/__storybooks__/TeleprompterPanel.stories.tsx` | 新增 | Storybook |
| `src/locales/zh-CN/interview.json` | 修改 | 中文文案 |
| `src/locales/en/interview.json` | 修改 | 英文文案 |

## 启动命令

用户确认后使用以下命令启动 TDD 循环：

```bash
node .claude/refactor-task.js start p5-s1
```

或使用 /loop 命令自动化执行。
