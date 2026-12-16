# 高亮引导式新手引导设计

## 概述

将现有的独立引导页面（OnboardingWizard）替换为基于 react-joyride 的高亮引导式教程。用户首次打开应用后，先通过轻量 Modal 选择使用模式（Server/BYOK），然后直接进入已有示例数据的真实界面，通过高亮遮罩 + tooltip 逐步引导用户认识和配置各个功能区域。

## 背景

- **问题**：现有引导页面是独立的假页面，按钮不可点击，用户无法提前体验真实界面
- **目标**：用户首次打开就能看到产品的完全态（示例数据），通过引导在真实界面上学习
- **约束**：使用 react-joyride 库，引导过程中允许用户与高亮区域交互

## 功能 1: 模式选择 Modal

### 设计

首次打开应用时，弹出轻量 Modal 让用户选择使用模式。选择后直接进入主界面，不再有后续引导页面。

### UI

- 半透明遮罩覆盖主界面
- 居中卡片，标题"选择使用模式"
- 两个选项卡片：
  - **Server 模式**（推荐）：无需管理 API Key，充值即用
  - **BYOK 模式**：使用自己的 API Key，免费直连
- 底部"稍后选择"链接（跳过模式选择）

### 状态与流程

- 选择模式后：写入 `usageMode`，关闭 Modal，自动开始高亮引导
- 点击"稍后选择"：写入 `usageMode: 'skipped'`，设置 `hasCompletedOnboarding: true`，关闭 Modal，进入主界面但**不开始引导**。下次启动不再提示。
- 不选择直接关闭（点遮罩）：等同于"稍后选择"

### 与现有代码的关系

- **删除**：`OnboardingWizard.tsx` 及其 5 个步骤组件（WelcomeStep, ServerConfigStep, ByokConfigStep, AudioDeviceStep, FeaturePreviewStep）
- **删除**：`src/renderer/features/onboarding/text/onboardingText.ts`（替换为 `text/tourText.ts`）
- **删除**：`__test__/OnboardingWizard.test.tsx` 和 `__storybooks__/OnboardingWizard.stories.tsx`
- **新增**：`ModeSelectModal.tsx`
- **修改**：`MainScreen.view.tsx` 中的条件渲染逻辑

## 功能 2: 高亮引导（Guided Tour）

### 技术选型

使用 **react-joyride** 库（v2.9+，自带 TypeScript 类型，无需 `@types/react-joyride`）。

### 全局配置

```typescript
const joyrideConfig = {
  disableOverlayClose: true,    // 不允许点击遮罩关闭
  continuous: false,            // 非连续模式，用户确认后才进入下一步
  showSkipButton: true,         // 显示跳过按钮
  showProgress: true,           // 显示步骤进度
  spotlightClicks: true,        // 允许用户与高亮区域交互
  scrollToFirstStep: true,      // 自动滚动到第一个步骤
};
```

### 交互模式

**核心原则**：每个高亮区域都允许用户交互，用户完成操作后点击"确认"进入下一步。

- `continuous: false`：不自动前进，等待用户点击"下一步"按钮
- `spotlightClicks: true`：用户可以点击、输入、操作高亮区域内的元素
- 每个步骤的 tooltip 包含"下一步"按钮，用户确认配置完成后点击
- 如果用户未完成配置就点击"下一步"，显示验证提示（例如"请先登录账号"）
- 不支持"上一步"按钮（react-joyride 不原生支持回退，需要自定义状态管理，成本较高）

### 步骤确认逻辑

每个步骤的"下一步"按钮点击前需要验证：

| 步骤 | 验证条件 | 未通过提示 |
|------|----------|-----------|
| 1（侧边栏） | 无条件通过 | — |
| 2（上下文面板） | 无条件通过 | — |
| 3（问答卡片） | 无条件通过 | — |
| 4（Pending Question） | 无条件通过 | — |
| 5（Quick Controls） | STT 已启动且无报错 | "请先选择音频设备并启动 STT，确认无报错后再继续" |
| 6（设置页 - Server） | 已登录且有余额 | "请先登录账号并确认余额充足" |
| 6（设置页 - BYOK） | 至少一个 LLM API Key 已配置 | "请至少配置一个 LLM 的 API Key" |

### 引导步骤

| 步骤 | 高亮目标 (data-testid) | 内容 | 用户交互 |
|------|------------------------|------|----------|
| 1 | `[data-testid="replay-sidebar"]` | 介绍面试列表，说明如何切换和创建会话 | 可以浏览和点击会话 |
| 2 | `[data-testid="interview-context-panel"]` | 介绍简历/职位描述区域，说明 AI 提取功能 | 可以查看提取结果 |
| 3 | `[data-testid="replay-scroll-area"]` | 介绍问答卡片，说明 AI 回答建议的结构 | 可以滚动查看卡片 |
| 4 | `[data-testid="pending-question-card"]` | 介绍语音转写输入区域，说明如何使用 | 可以尝试输入 |
| 5 | `[data-testid="quick-controls"]` | 介绍快速控制面板，引导选择音频设备并测试 STT | 选择设备，点击 STT Start 验证正常工作 |
| 6 | `[data-testid="settings-button"]` | 引导用户打开设置页，配置 API Key 和音频设备 | 进入设置页完成配置 |

### 步骤 6 详细设计

步骤 6 需要引导用户进入设置页完成配置。使用**两个独立的 Joyride 实例**：主引导（`GuidedTour`）和设置页子引导（`SettingsPageTour`）。

**生命周期**：
1. 主引导高亮设置入口按钮
2. tooltip 提示"点击打开设置页"
3. 用户点击后，主引导设置 `status: 'paused'`
4. 设置页 Modal 打开，`SettingsPageTour` 组件挂载并开始子引导
5. 子引导中每个步骤都允许用户交互（输入 API Key、选择服务等）
6. 用户在每个子步骤完成配置后点击"确认"
7. 所有子步骤完成后，子引导触发 `onComplete` 回调
8. 回调中：关闭设置 Modal（通过 `setActiveModal(null)`），主引导恢复 `status: 'running'`
9. 主引导完成最后一步，设置 `hasCompletedOnboarding: true`

**用户中途关闭设置页**：
- 如果用户在子引导过程中关闭设置 Modal（按 Escape 或点击关闭按钮），子引导的 `onAbort` 回调触发
- 主引导恢复 `status: 'running'`，回到步骤 6（重新高亮设置按钮）
- 用户可以再次点击进入设置页继续配置

**设置页访问**：
- `SettingsPageTour` 需要接收 `setActiveModal` 回调来程序化关闭设置 Modal
- 通过 props 或 context 传递

### 缺失目标处理

如果高亮目标元素不在 DOM 中（例如侧边栏被折叠）：
- react-joyride 的 `step.target` 找不到元素时会自动跳过该步骤
- 更好的做法：在步骤的 `beforeStep` 回调中确保目标可见（例如自动展开侧边栏）
- 使用 react-joyride 的 `callback` prop 检测步骤状态，而非 `setTimeout`

具体策略：
- 步骤 1（侧边栏）：在 `beforeStep` 中检查侧边栏是否展开，如未展开则自动展开
- 步骤 6（设置按钮）：设置按钮通常始终可见，无需特殊处理
- 设置页子引导：在设置 Modal 的 `onTransitionEnd` 或 `useEffect` 中确认 DOM 渲染完成后再开始子引导

### 设置页子引导

设置页内的引导是独立的 `SettingsPageTour` 组件（独立 Joyride 实例），步骤根据用户选择的模式不同。步骤配置通过 `settingsTourSteps.ts` 中的动态函数生成，根据当前可用能力和来源自动决定 shimmer 目标和 tooltip 文案。

**Server 模式（4 步）**：
1. 套餐与用量（通用，高亮 `settings-billing-section`）
   - 引导用户了解套餐和 Token 用量
2. LLM 能力选择（高亮 `settings-text-cards`）
   - shimmer 优先指向 Server 来源的 provider 卡片
   - 0 个可用时提示"请登录以使用 Server 提供方"
3. Embedding 能力选择（高亮 `settings-embedding-cards`）
   - shimmer 逻辑同上
4. STT 能力选择（高亮 `settings-stt-cards`）
   - shimmer 逻辑同上

**BYOK 模式（7 步）**：
1. 套餐与用量（通用，高亮 `settings-billing-section`）
2. 添加提供方入口（高亮 `byok-add-toggle`）
   - 点击 Next 时自动展开 Add BYOK 表单
3. 配置提供方（高亮 `byok-add-form`）
   - 推荐 Ollama 本地使用，提醒启动 Ollama 服务
4. 验证并保存（高亮 `byok-add-submit`）
   - 检查验证状态，未通过时 tooltip 提示
5. LLM 能力选择（高亮 `settings-text-cards`）
   - shimmer 优先指向 BYOK 来源的 provider 卡片
   - 0 个可用时提示"请先添加 BYOK 配置"
6. Embedding 能力选择（高亮 `settings-embedding-cards`）
   - shimmer 逻辑同上
7. STT 能力选择（高亮 `settings-stt-cards`）
   - shimmer 逻辑同上

**动态 shimmer 决策逻辑**：
- 0 个可用能力 → 无 shimmer，tooltip 显示提示文案，允许继续
- 1 个可用能力 → shimmer 该能力的 select 按钮
- 多个可用能力 → 根据模式优先 shimmer 对应来源的 provider

**数据接口**：`SettingsTourContext` 接口从 settings store 读取 `availableProvidersByDomain` 和 `providerSourceByDomain`，传递给动态步骤函数。

### Tooltip 样式

自定义 joyride 的 tooltip 样式，匹配应用的深色主题：

```typescript
const joyrideStyles = {
  options: {
    primaryColor: '#10b981',     // emerald-500
    backgroundColor: '#1f2937',  // gray-800
    textColor: '#e5e7eb',        // gray-200
    overlayColor: 'rgba(0, 0, 0, 0.7)',
    arrowColor: '#1f2937',
    zIndex: 10000,               // 高于大多数 UI，但低于系统级弹窗
  },
  tooltip: {
    borderRadius: '12px',
    padding: '16px 20px',
    fontSize: '14px',
  },
  tooltipTitle: {
    fontSize: '16px',
    fontWeight: '600',
    marginBottom: '8px',
  },
  buttonNext: {
    backgroundColor: '#10b981',
    borderRadius: '8px',
    padding: '8px 16px',
    fontSize: '13px',
  },
  buttonSkip: {
    color: '#9ca3af',
    fontSize: '12px',
  },
};
```

**z-index 说明**：joyride 的 `zIndex: 10000` 高于应用内大多数 UI（Toast、Tooltip 等通常在 5000 以下）。如果与设置 Modal 冲突，设置页子引导使用更高的 zIndex（如 10001）。

### 步骤进度

每个 tooltip 显示：
- 步骤计数器（"第 2 步 / 共 6 步"）
- 标题（粗体）
- 描述文字
- "下一步"按钮（点击前验证配置状态）
- "跳过引导"链接

## 功能 3: 示例数据注入修复

### 问题

当前 `seedDemoData()` 和 `loadSessions()` 在 `useEffect([], [])` 中同时触发，存在竞态条件：
1. `loadSessions()` 先完成，查到空数据
2. `seedDemoData()` 后完成，插入示例数据
3. 没有人触发 `loadSessions()` 刷新

### 修复方案

在 `MainScreen.container.tsx` 中，seed 成功后显式调用 `loadSessions()`：

```typescript
import { getInterviewReplayRuntime } from '...';

useEffect(() => {
  seedDemoData().then((seeded) => {
    if (seeded) {
      // Refresh the sidebar to show demo sessions
      getInterviewReplayRuntime().service.loadSessions();
    }
  }).catch(() => {
    // Seed failure is non-fatal
  });
}, []);
```

## 功能 4: 引导状态管理

### 状态字段

在 settings store 中已有 `hasCompletedOnboarding: boolean`。

新增字段：
- `usageMode: 'server' | 'byok' | 'skipped' | null`：用户选择的使用模式

### 迁移策略

现有用户（已 `hasCompletedOnboarding: true`）需要迁移：
- 在 `settingsStoreDefaults.migration.ts` 中添加 `usageMode` 的迁移逻辑
- 如果 `hasCompletedOnboarding === true` 且 `usageMode` 为 `undefined`，设置 `usageMode: 'skipped'`
- 这样现有用户不会看到新的引导流程

### 引导流程控制

```
应用启动
  ├─ hasCompletedOnboarding === true → 正常进入主界面（不显示任何引导）
  └─ hasCompletedOnboarding === false
       └─ 显示模式选择 Modal
            ├─ 用户选择 Server/BYOK → 设置 usageMode，开始高亮引导
            └─ 用户点击"稍后选择" → 设置 usageMode='skipped'，hasCompletedOnboarding=true，进入主界面
```

### 完成引导

引导完成时：
1. 设置 `hasCompletedOnboarding: true`
2. joyride 自动关闭
3. 用户可以正常使用应用

### 跳过引导

用户可以随时跳过：
- 模式选择 Modal 的"稍后选择"→ 设置 `hasCompletedOnboarding: true`，`usageMode: 'skipped'`，下次不再提示
- 引导中的"跳过引导"按钮 → 设置 `hasCompletedOnboarding: true`，直接结束引导

## 文件结构

### 删除

```
src/renderer/features/onboarding/
├── OnboardingWizard.tsx          ❌ 删除
├── steps/
│   ├── WelcomeStep.tsx           ❌ 删除
│   ├── ServerConfigStep.tsx      ❌ 删除
│   ├── ByokConfigStep.tsx        ❌ 删除
│   ├── AudioDeviceStep.tsx       ❌ 删除
│   └── FeaturePreviewStep.tsx    ❌ 删除
├── text/onboardingText.ts        ❌ 删除
├── __test__/OnboardingWizard.test.tsx  ❌ 删除
└── __storybooks__/OnboardingWizard.stories.tsx  ❌ 删除
```

### 新增

```
src/renderer/features/onboarding/
├── ModeSelectModal.tsx           ✅ 模式选择对话框
├── GuidedTour.tsx                ✅ 主引导组件（管理主界面 6 步引导）
├── SettingsPageTour.tsx          ✅ 设置页子引导组件（管理配置步骤）
├── tourSteps.ts                  ✅ 主引导步骤配置
├── settingsTourSteps.ts          ✅ 设置页子引导步骤配置
├── joyrideStyles.ts              ✅ 自定义样式常量
├── text/tourText.ts              ✅ 引导文本（i18n proxy）
└── __test__/
    ├── ModeSelectModal.test.tsx  ✅ 模式选择测试
    └── GuidedTour.test.tsx       ✅ 引导流程测试
```

### 修改

| 文件 | 变更 |
|------|------|
| `src/renderer/store/settings/settingsStore.types.ts` | 添加 `usageMode` 字段 |
| `src/renderer/store/settings/settingsStoreDefaults.ts` | 添加默认值 `null` |
| `src/renderer/store/settings/settingsStoreDefaults.migration.ts` | 添加 `usageMode` 迁移逻辑 |
| `src/renderer/features/interview/MainScreen.view.tsx` | 替换 OnboardingWizard 为 ModeSelectModal + GuidedTour |
| `src/renderer/features/interview/MainScreen.container.tsx` | 修复 seed 竞态 |
| `src/locales/zh-CN/interview.json` | 替换 `onboarding` 为 `tour` 文本 |
| `src/locales/en/interview.json` | 替换 `onboarding` 为 `tour` 文本 |
| 设置页组件（待确认具体文件） | 添加 `data-testid` 属性 |

## 与现有功能的关系

### 设置页 — 需要新增 data-testid

以下 `data-testid` 属性**需要新增**到设置页组件中（具体文件在实现时确认）：

| data-testid | 目标区域 | 用途 |
|-------------|----------|------|
| `settings-llm-section` | LLM 配置区域 | 子引导步骤高亮 |
| `settings-stt-section` | STT 配置区域 | 子引导步骤高亮 |
| `settings-audio-section` | 音频设备区域 | 子引导步骤高亮 |
| `settings-billing-section` | 充值/登录区域 | 子引导步骤高亮 |

### 主界面 — data-testid 状态

| data-testid | 目标区域 | 当前状态 |
|-------------|----------|----------|
| `replay-sidebar` | 侧边栏面试列表 | **已存在**（`mainReplaySidebar.tsx:36`） |
| `interview-context-panel` | 上下文面板 | **需要新增**（当前使用 `data-interview-context-panel` 属性，非 `data-testid`） |
| `replay-scroll-area` | 问答卡片滚动区域 | **已存在** |
| `pending-question-card` | Pending Question 区域 | **已存在**（`PendingQuestionPanel.tsx:422`） |
| `quick-controls` | 快速控制面板 | **已存在** |
| `settings-button` | 设置入口按钮 | **需要新增**（实现时确认具体位置） |

## i18n 文本

### 模式选择 Modal

```json
{
  "tour": {
    "modeSelect": {
      "title": "选择使用模式",
      "serverMode": "Server 模式",
      "serverModeDesc": "无需管理 API Key，充值即用，按量计费",
      "serverModeBadge": "推荐新手",
      "byokMode": "BYOK 模式",
      "byokModeDesc": "使用你自己的 API Key，免费直连 AI 服务商",
      "byokBadge": "高级用户",
      "skip": "稍后选择"
    },
    "steps": {
      "step1Title": "面试列表",
      "step1Desc": "这里显示你的所有面试会话。点击可以切换不同面试，也可以创建新的会话。",
      "step2Title": "面试上下文",
      "step2Desc": "粘贴简历和职位描述后，AI 会自动提取结构化信息，生成词云和摘要。",
      "step3Title": "问答卡片",
      "step3Desc": "AI 会根据面试问题生成回答建议，包含摘要、要点、详细解释和答题思路。",
      "step4Title": "语音输入",
      "step4Desc": "开启语音转写后，面试官的问题会自动转写到这里。你也可以手动输入问题。",
      "step5Title": "音频设备与 STT",
      "step5Desc": "选择你的音频输入设备，然后点击 STT Start 按钮测试语音转写。确认正常工作后再继续。",
      "step6Title": "设置",
      "step6Desc": "点击这里打开设置页，配置 API Key 和音频设备，开始使用面试舱。",
      "skip": "跳过引导",
      "next": "下一步"
    },
    "settingsTour": {
      "serverBillingTitle": "套餐与用量",
      "serverBillingDesc": "查看当前套餐和 Token 用量，AI 调用按实际用量扣费。",
      "byokAddToggleTitle": "添加提供方",
      "byokAddToggleDesc": "点击「添加 BYOK」展开提供方配置表单。",
      "byokAddFormTitle": "配置提供方",
      "byokAddFormDesc": "选择提供方（推荐本地使用 Ollama — 请确保 Ollama 服务已启动），填写连接信息。",
      "byokAddSubmitTitle": "验证并保存",
      "byokAddSubmitDesc": "点击「验证并保存」验证连接。验证通过后，该提供方将可用于下方选择。",
      "serverSelectLlmTitle": "选择 LLM 提供方",
      "serverSelectLlmDesc_empty": "暂无可用的 LLM 提供方。请登录以使用 Server 提供方，或跳过此步。",
      "serverSelectLlmDesc_single": "选择此提供方作为 LLM 服务。",
      "serverSelectLlmDesc_multi": "选择一个 Server 提供方作为 LLM 服务。",
      "byokSelectLlmTitle": "选择 LLM 提供方",
      "byokSelectLlmDesc_empty": "暂无可用的 LLM 提供方。请先添加 BYOK 配置，或跳过此步。",
      "byokSelectLlmDesc_single": "选择此提供方作为 LLM 服务。",
      "byokSelectLlmDesc_multi": "选择你已验证的 BYOK 提供方作为 LLM 服务。",
      "finish": "完成配置"
    },
    "validation": {
      "sttNotStarted": "请先选择音频设备并启动 STT，确认无报错后再继续",
      "notLoggedIn": "请先登录账号并确认余额充足",
      "noApiKey": "请至少配置一个 LLM 的 API Key"
    }
  }
}
```

## 依赖

- `react-joyride`：npm 包，v2.9+（自带 TypeScript 类型）

## 测试策略

| 测试 | 描述 |
|------|------|
| ModeSelectModal 渲染 | 验证 Modal 正确显示两个模式选项 |
| 模式选择存储 | 选择 Server/BYOK 后验证 settings store 更新 |
| 跳过流程 | 点击"稍后选择"验证 `hasCompletedOnboarding` 设为 true |
| GuidedTour 启动 | 验证引导在模式选择后自动开始 |
| GuidedTour 完成 | 完成所有步骤后验证 `hasCompletedOnboarding` 设为 true |
| 引导跳过 | 点击"跳过引导"验证引导终止且状态正确 |
| seed 竞态修复 | 验证 seed 成功后 sidebar 自动刷新 |
| Server 设置引导完整流程 | mode-select-server → 8 步主引导 → 4 步设置引导 → 退出确认 |
| BYOK 设置引导完整流程 | mode-select-byok → 8 步主引导 → 7 步设置引导（含 Add BYOK 3 步）→ 退出确认 |
| Server 设置引导步骤验证 | 严格验证 4 步每步的 target、step counter、tooltip 边界 |
| BYOK 设置引导步骤验证 | 严格验证 7 步每步的 target、step counter、tooltip 边界 |
| 设置页子引导中断 | 验证用户关闭设置 Modal 后主引导恢复到设置按钮步骤 |
| 现有用户迁移 | 验证已 `hasCompletedOnboarding: true` 的用户不看到新引导 |
| usageMode 持久化 | 验证 `usageMode` 跨 app 重启后保持 |

## 维护指南

- **添加主引导步骤**：在 `tourSteps.ts` 中添加新 step 对象
- **修改设置页引导**：在 `settingsTourSteps.ts` 中修改动态步骤函数，调整 `SettingsTourContext` 接口
- **修改引导文本**：在 `tourText.ts` 和 locale 文件中修改
- **调整样式**：在 `joyrideStyles.ts` 中修改
- **新增 BYOK 提供方 testid**：在 `SettingsProviderSection.tsx` 中添加 `data-testid`
