# 提词器板块 (Teleprompter Panel) 功能设计方案

## 背景与问题

当前面试助手的答案展示区域较宽，候选人在阅读答案时眼睛需要左右晃动，容易被面试官发现。需要一种"主播提词器"式的阅读体验：
- 控制宽度，让视线保持在一个固定区域
- 垂直滚动浏览内容
- 美观且不引人注目

## 核心设计思路

### 1. 功能定位
- **提词器模式**是答案展示的**可选视图模式**，不是替代现有答案区域
- 用户可在"标准视图"和"提词器视图"之间切换
- 提词器专注展示关键信息：Summary + Key Points（可选隐藏 Explanation/Reasoning）

### 2. 交互设计

#### 视图切换
- 在 AnswerArea 顶部添加切换按钮组：[标准视图 | 提词器视图]
- 切换状态持久化到 SettingsStore

#### 提词器视图布局
```
┌─────────────────────────┐
│  [标准|提词器]  [设置▼]  │  ← 视图切换 + 设置按钮
├─────────────────────────┤
│                         │
│    ┌─────────────┐      │
│    │             │      │
│    │   Summary   │      │  ← 窄列固定宽度 (默认 280px)
│    │   Content   │      │     垂直滚动浏览
│    │             │      │
│    │   Key       │      │
│    │   Points    │      │
│    │             │      │
│    │   • point 1 │      │
│    │   • point 2 │      │
│    │   • point 3 │      │
│    │             │      │
│    └─────────────┘      │
│                         │
└─────────────────────────┘
```

#### 设置面板（Dropdown）
- 宽度调节：滑块控制 200px ~ 400px（默认280px）
- 字体大小：小/中/大 三档
- 行高：紧凑/舒适/宽松
- 自动滚动：开关 + 速度滑块（1-10档）

### 3. 技术实现方案

#### 新增文件结构
```
src/renderer/features/interview/ui/answerArea/
├── teleprompter/
│   ├── TeleprompterPanel.tsx          # 提词器主组件
│   ├── TeleprompterSettings.tsx       # 设置面板
│   ├── TeleprompterViewToggle.tsx     # 视图切换按钮组
│   ├── useTeleprompterSettings.ts     # 设置状态管理
│   └── __storybooks__/
│       └── TeleprompterPanel.stories.tsx
```

#### 修改现有文件
```
src/renderer/features/interview/ui/answerArea/
├── AnswerAreaResult.tsx               # 集成提词器视图切换

src/renderer/store/settings/
├── settingsStore.types.ts             # 添加提词器设置类型
├── settingsStoreDefaults.ts           # 添加默认设置
└── settingsStore.actions.ts           # 添加设置动作
```

#### 数据类型定义
```typescript
// settingsStore.types.ts
export interface TeleprompterSettings {
  enabled: boolean;           // 是否启用提词器视图
  width: number;              // 宽度 px (200-400)
  fontSize: 'sm' | 'base' | 'lg';  // 字体大小
  lineHeight: 'compact' | 'comfortable' | 'relaxed';  // 行高
  autoScroll: boolean;        // 是否自动滚动（可选）
  scrollSpeed: number;        // 滚动速度 1-10（可选）
}
```

### 4. UI 设计细节

#### 视觉风格
- 延续现有暗色主题（surface1/surface2）
- 提词器内容区使用居中窄列设计
- 微妙边框和阴影区分区域
- 选中文字高亮保持可读性

#### 提词器内容区样式
```css
/* 容器 */
.teleprompter-container {
  @apply mx-auto overflow-y-auto;
  width: var(--teleprompter-width, 280px);
  max-height: 100%;
}

/* 内容 */
.teleprompter-content {
  @apply text-center;  /* 关键：居中文字减少眼动 */
}
```

#### 关键设计决策（已确认）
1. **文字居中**：所有内容都居中显示，视线固定在屏幕中央
2. **窄列宽度**：默认 280px，约 15-20 个中文字符宽度，一眼可读完一行
3. **显示全部内容**：Summary + Key Points + Explanation + Reasoning 全部显示（垂直滚动）
4. **自动滚动**：第一期实现，支持调节速度（1-10档）

### 5. 状态持久化

设置保存到 Zustand SettingsStore，持久化到本地存储：
```typescript
// settingsStoreDefaults.ts
TELEPROMPTER_SETTINGS: {
  enabled: false,        // 默认关闭，用户手动开启
  width: 280,
  fontSize: 'base',
  lineHeight: 'comfortable',
  autoScroll: false,
  scrollSpeed: 5,
}
```

### 6. TDD 实施计划

按照 refactor-task.js 的 TDD 流程：

#### Phase 1: 测试先行
1. `TeleprompterPanel.behavior.test.tsx` - 组件行为测试（含自动滚动）
2. `TeleprompterSettings.behavior.test.tsx` - 设置面板测试
3. `useTeleprompterSettings.test.ts` - Hook 测试

#### Phase 2: 实现功能
1. 实现 `useTeleprompterSettings` hook
2. 实现 `TeleprompterPanel` 组件（含自动滚动逻辑）
3. 实现 `TeleprompterSettings` 设置面板（含自动滚动控制）
4. 实现 `TeleprompterViewToggle` 切换按钮
5. 集成到 `AnswerAreaResult`

#### Phase 3: 集成验证
1. Storybook 视觉验证
2. 与现有 AnswerArea 集成测试
3. 设置持久化验证
4. 自动滚动功能验证

### 7. 验收标准

- [ ] 用户可一键切换到提词器视图
- [ ] 提词器视图宽度可调（200-400px），默认280px
- [ ] 文字居中显示，视线不左右移动
- [ ] 支持垂直滚动浏览完整答案（含Explanation/Reasoning）
- [ ] 自动滚动功能可用，速度可调（1-10档）
- [ ] 设置变更实时生效且持久化
- [ ] 切换回标准视图保留原有功能
- [ ] 键盘快捷键支持（Ctrl/Cmd + T 切换视图）

### 8. 后续增强（可选）

- 镜像模式：水平翻转（配合手机/平板作为物理提词器）
- 语音同步：根据语速自动调整滚动速度
- 高亮当前朗读位置（配合 TTS）

## 关键修改文件清单

| 文件 | 操作 | 说明 |
|-----|-----|-----|
| `src/renderer/store/settings/settingsStore.types.ts` | 修改 | 添加 TeleprompterSettings 类型和 Actions |
| `src/renderer/store/settings/settingsStoreDefaults.ts` | 修改 | 添加默认提词器设置 |
| `src/renderer/store/settings/settingsStore.actions.ts` | 修改 | 添加设置更新 Actions |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx` | 新增 | 提词器主组件 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterSettings.tsx` | 新增 | 设置面板下拉组件 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle.tsx` | 新增 | 视图切换按钮 |
| `src/renderer/features/interview/ui/answerArea/teleprompter/useTeleprompterSettings.ts` | 新增 | 设置状态 Hook |
| `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` | 修改 | 集成提词器视图 |
| `src/locales/zh-CN/interview.json` | 修改 | 添加中文文案 |
| `src/locales/en/interview.json` | 修改 | 添加英文文案 |

## 用户确认事项

1. **默认宽度**：建议默认 280px，是否合适？
2. **自动滚动**：是否需要第一期实现，还是后续增强？
3. **显示内容**：提词器模式是否隐藏 Explanation/Reasoning，仅显示 Summary + Key Points？
4. **快捷键**：是否需要 Ctrl/Cmd + T 快速切换视图？
