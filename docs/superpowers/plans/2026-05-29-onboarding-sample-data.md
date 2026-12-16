# Onboarding & Sample Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a first-run onboarding flow (Server/BYOK paths) and sample interview data to the Electron app, so new users can immediately see the product's full state.

**Architecture:** Add `hasCompletedOnboarding` flag to settings store → conditionally show onboarding wizard instead of InterviewEmptyGuide → seed 5 demo interview sessions with full data (resume/job extraction + Q&A cards) into SQLite on first launch via `createPreloadInterviewReplayFacade()` → optimize empty state with action CTAs.

**Tech Stack:** React, Zustand (persist), i18next, Tailwind CSS, Vitest, Storybook

**Spec:** `docs/superpowers/specs/2026-05-29-onboarding-sample-data-design.md`

---

## File Structure

### New Files

| File | Responsibility |
|------|----------------|
| `src/renderer/features/onboarding/OnboardingWizard.tsx` | Main wizard container, step navigation |
| `src/renderer/features/onboarding/steps/WelcomeStep.tsx` | Step 1: Choose Server/BYOK mode |
| `src/renderer/features/onboarding/steps/ServerConfigStep.tsx` | Step 2a: Server mode provider selection |
| `src/renderer/features/onboarding/steps/ByokConfigStep.tsx` | Step 2b: BYOK API key input |
| `src/renderer/features/onboarding/steps/AudioDeviceStep.tsx` | Step 3: Audio device selection |
| `src/renderer/features/onboarding/steps/FeaturePreviewStep.tsx` | Step 4: Core feature overview |
| `src/renderer/features/onboarding/text/onboardingText.ts` | i18n text proxy |
| `src/renderer/features/onboarding/__test__/OnboardingWizard.test.tsx` | Unit tests |
| `src/renderer/features/onboarding/__storybooks__/OnboardingWizard.stories.tsx` | Storybook |
| `src/renderer/features/demoData/index.ts` | Entry: exports |
| `src/renderer/features/demoData/types.ts` | DemoSession, DemoCard types |
| `src/renderer/features/demoData/seed.ts` | Seed logic |
| `src/renderer/features/demoData/constants.ts` | Marker key, version |
| `src/renderer/features/demoData/sessions/index.ts` | Session list |
| `src/renderer/features/demoData/sessions/bytedance-fe.ts` | Demo session 1 |
| `src/renderer/features/demoData/sessions/tencent-senior-fe.ts` | Demo session 2 |
| `src/renderer/features/demoData/sessions/alibaba-fullstack.ts` | Demo session 3 |
| `src/renderer/features/demoData/sessions/meituan-backend.ts` | Demo session 4 |
| `src/renderer/features/demoData/sessions/xiaohongshu-pm.ts` | Demo session 5 |

### Modified Files

| File | Change |
|------|--------|
| `src/renderer/store/settings/settingsStore.types.ts` | Add `hasCompletedOnboarding` to `SettingsState` |
| `src/renderer/store/settings/settingsStoreDefaults.ts` | Add default value `false` |
| `src/renderer/store/settings/settingsStore.actions.ts` | Add `completeOnboarding` action |
| `src/renderer/features/interview/MainScreen.container.tsx` | Call `seedDemoData()` on mount |
| `src/renderer/features/interview/MainScreen.view.tsx` | Add onboarding condition before InterviewEmptyGuide |
| `src/renderer/features/interview/ui/InterviewEmptyGuide.tsx` | Add action CTAs |
| `src/locales/zh-CN/interview.json` | Add onboarding + emptyGuide keys |
| `src/locales/en/interview.json` | Add onboarding + emptyGuide keys |

---

## Task 1: Add Onboarding State to Settings Store

**Files:**
- Modify: `src/renderer/store/settings/settingsStore.types.ts`
- Modify: `src/renderer/store/settings/settingsStoreDefaults.ts`
- Modify: `src/renderer/store/settings/settingsStore.actions.ts`

- [ ] **Step 1: Read current settings store files**

Read these files to understand the current structure:
- `src/renderer/store/settings/settingsStore.types.ts`
- `src/renderer/store/settings/settingsStoreDefaults.ts`
- `src/renderer/store/settings/settingsStore.actions.ts`

- [ ] **Step 2: Add `hasCompletedOnboarding` to SettingsState type**

In `settingsStore.types.ts`, add to the `SettingsState` interface (which extends `SettingsSnapshot`):
```typescript
hasCompletedOnboarding: boolean;
```

- [ ] **Step 3: Add default value**

In `settingsStoreDefaults.ts`, add to `DEFAULT_SETTINGS` (the `SettingsSnapshot` object):
```typescript
hasCompletedOnboarding: false,
```

- [ ] **Step 4: Add action**

In `settingsStore.actions.ts`, add to `createSettingsActions`:
```typescript
completeOnboarding: () => set({ hasCompletedOnboarding: true }),
```

- [ ] **Step 5: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/store/settings/
git commit -m "feat(settings): add hasCompletedOnboarding state flag"
```

---

## Task 2: Create Onboarding i18n Text

**Files:**
- Modify: `src/locales/zh-CN/interview.json`
- Modify: `src/locales/en/interview.json`
- Create: `src/renderer/features/onboarding/text/onboardingText.ts`

- [ ] **Step 1: Read current locale files**

Read `src/locales/zh-CN/interview.json` and `src/locales/en/interview.json` to understand the structure and existing keys.

- [ ] **Step 2: Add Chinese i18n keys**

Add to `zh-CN/interview.json` under a new `onboarding` key (alongside existing keys like `emptyGuide`):
```json
"onboarding": {
  "welcome": {
    "title": "欢迎使用面试舱",
    "subtitle": "你的AI面试助手",
    "serverMode": "Server 模式",
    "serverModeDesc": "无需管理 API Key，充值即用，按量计费",
    "serverModeBadge": "推荐新手",
    "byokMode": "BYOK 模式",
    "byokModeDesc": "使用你自己的 API Key，免费直连 AI 服务商",
    "byokBadge": "高级用户"
  },
  "serverConfig": {
    "title": "选择你需要的服务",
    "subtitle": "只需选择即可使用，无需配置密钥",
    "llm": "LLM（必需）",
    "llmDesc": "生成回答建议",
    "stt": "STT（必需）",
    "sttDesc": "语音转写",
    "embedding": "Embedding（可选）",
    "embeddingDesc": "长期记忆 & 知识库",
    "ocr": "OCR（可选）",
    "ocrDesc": "截图识别",
    "balanceTip": "使用前需要充值点数。AI 调用按实际 Token 用量扣费。",
    "topUp": "前往充值",
    "login": "登录账号",
    "skipLogin": "稍后登录"
  },
  "byokConfig": {
    "title": "配置你的 API Key",
    "subtitle": "请求直连 AI 服务商，不消耗平台点数",
    "securityTip": "密钥通过系统加密钥匙串安全存储",
    "sttReady": "已就绪"
  },
  "audioDevice": {
    "title": "选择音频输入设备",
    "subtitle": "用于语音转写捕获面试官问题",
    "builtin": "MacBook Pro 麦克风",
    "builtinDesc": "内置麦克风，适合面对面面试",
    "builtinBadge": "推荐",
    "airpods": "AirPods Pro",
    "airpodsDesc": "蓝牙耳机麦克风",
    "blackhole": "BlackHole 2ch",
    "blackholeDesc": "虚拟音频设备，捕获系统声音（视频面试用）",
    "videoTip": "视频面试用户注意",
    "videoTipDesc": "如果需要在腾讯会议/Zoom等视频面试中捕获对方声音，需要安装 BlackHole 虚拟音频驱动。"
  },
  "featurePreview": {
    "title": "面试舱的核心功能",
    "contextTitle": "面试上下文",
    "contextDesc": "粘贴简历和职位描述，AI自动提取结构化信息",
    "sttTitle": "实时语音转写",
    "sttDesc": "三层音频过滤，精准捕获面试官问题",
    "aiTitle": "AI 回答建议",
    "aiDesc": "摘要→要点→解释→推理，流式输出",
    "teleprompterTitle": "提词器",
    "teleprompterDesc": "免低头看笔记，自动滚动，保持眼神交流",
    "replayTitle": "面试回放",
    "replayDesc": "查看所有历史问答记录，复盘提升",
    "memoryTitle": "记忆系统",
    "memoryDesc": "短期记忆跟进上下文，长期记忆跨会话检索",
    "cta": "开始第一次面试",
    "skip": "跳过引导"
  }
}
```

Also add to `emptyGuide` key:
```json
"cta": "新建面试会话",
"shortcutHint": "或按 ⌘+N 快速开始"
```

- [ ] **Step 3: Add English i18n keys**

Add equivalent English keys to `en/interview.json`.

- [ ] **Step 4: Create text proxy**

Create `src/renderer/features/onboarding/text/onboardingText.ts`:
```typescript
import { createI18nTextProxy } from 'i18n/proxyText';

export const ONBOARDING_TEXT = createI18nTextProxy('interview', 'onboarding', {
  welcome: {
    title: '欢迎使用面试舱',
    subtitle: '你的AI面试助手',
    serverMode: 'Server 模式',
    serverModeDesc: '无需管理 API Key，充值即用，按量计费',
    serverModeBadge: '推荐新手',
    byokMode: 'BYOK 模式',
    byokModeDesc: '使用你自己的 API Key，免费直连 AI 服务商',
    byokBadge: '高级用户',
  },
  serverConfig: {
    title: '选择你需要的服务',
    subtitle: '只需选择即可使用，无需配置密钥',
    llm: 'LLM（必需）',
    llmDesc: '生成回答建议',
    stt: 'STT（必需）',
    sttDesc: '语音转写',
    embedding: 'Embedding（可选）',
    embeddingDesc: '长期记忆 & 知识库',
    ocr: 'OCR（可选）',
    ocrDesc: '截图识别',
    balanceTip: '使用前需要充值点数。AI 调用按实际 Token 用量扣费。',
    topUp: '前往充值',
    login: '登录账号',
    skipLogin: '稍后登录',
  },
  byokConfig: {
    title: '配置你的 API Key',
    subtitle: '请求直连 AI 服务商，不消耗平台点数',
    securityTip: '密钥通过系统加密钥匙串安全存储',
    sttReady: '已就绪',
  },
  audioDevice: {
    title: '选择音频输入设备',
    subtitle: '用于语音转写捕获面试官问题',
    builtin: 'MacBook Pro 麦克风',
    builtinDesc: '内置麦克风，适合面对面面试',
    builtinBadge: '推荐',
    airpods: 'AirPods Pro',
    airpodsDesc: '蓝牙耳机麦克风',
    blackhole: 'BlackHole 2ch',
    blackholeDesc: '虚拟音频设备，捕获系统声音（视频面试用）',
    videoTip: '视频面试用户注意',
    videoTipDesc: '如果需要在腾讯会议/Zoom等视频面试中捕获对方声音，需要安装 BlackHole 虚拟音频驱动。',
  },
  featurePreview: {
    title: '面试舱的核心功能',
    contextTitle: '面试上下文',
    contextDesc: '粘贴简历和职位描述，AI自动提取结构化信息',
    sttTitle: '实时语音转写',
    sttDesc: '三层音频过滤，精准捕获面试官问题',
    aiTitle: 'AI 回答建议',
    aiDesc: '摘要→要点→解释→推理，流式输出',
    teleprompterTitle: '提词器',
    teleprompterDesc: '免低头看笔记，自动滚动，保持眼神交流',
    replayTitle: '面试回放',
    replayDesc: '查看所有历史问答记录，复盘提升',
    memoryTitle: '记忆系统',
    memoryDesc: '短期记忆跟进上下文，长期记忆跨会话检索',
    cta: '开始第一次面试',
    skip: '跳过引导',
  },
});
```

- [ ] **Step 5: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/locales/ src/renderer/features/onboarding/text/
git commit -m "feat(i18n): add onboarding text keys"
```

---

## Task 3: Create Demo Data Types and Constants

**Files:**
- Create: `src/renderer/features/demoData/types.ts`
- Create: `src/renderer/features/demoData/constants.ts`

- [ ] **Step 1: Read shared types**

Read `src/shared/interview-replay/types.ts` to understand `InterviewSessionCreateInput` and `InterviewCard`/`InterviewCardCreateInput`.

- [ ] **Step 2: Create demo data types**

Create `src/renderer/features/demoData/types.ts`:
```typescript
import type { InterviewSessionCreateInput, InterviewCardCreateInput } from 'shared/interview-replay/types';

/**
 * Card data for a demo session.
 * `interviewId` is omitted because it's injected during seeding (same as session.id).
 * `createdAt` is replaced with `createdAtOffsetMs` (relative to session.startedAt).
 * `cardId` must be pre-defined (e.g., 'demo-bytedance-fe-001-card-1').
 */
export type DemoCard = Omit<InterviewCardCreateInput, 'interviewId' | 'createdAt'> & {
  createdAtOffsetMs: number;
};

/**
 * A complete demo session with its cards.
 * The session's `metadata.interviewContext` must contain full ResumeInfo + JobDescriptionInfo.
 */
export type DemoSession = {
  session: InterviewSessionCreateInput;
  cards: DemoCard[];
};
```

- [ ] **Step 3: Create constants**

Create `src/renderer/features/demoData/constants.ts`:
```typescript
/** localStorage key for demo data seed marker */
export const DEMO_DATA_SEEDED_KEY = 'demoData.seeded';

/** Current demo data version — bump when session data changes to force re-seed */
export const DEMO_DATA_VERSION = 1;
```

- [ ] **Step 4: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/demoData/types.ts src/renderer/features/demoData/constants.ts
git commit -m "feat(demo): add demo data types and constants"
```

---

## Task 4: Create Demo Session Data Files

**Files:**
- Create: `src/renderer/features/demoData/sessions/bytedance-fe.ts`
- Create: `src/renderer/features/demoData/sessions/tencent-senior-fe.ts`
- Create: `src/renderer/features/demoData/sessions/alibaba-fullstack.ts`
- Create: `src/renderer/features/demoData/sessions/meituan-backend.ts`
- Create: `src/renderer/features/demoData/sessions/xiaohongshu-pm.ts`
- Create: `src/renderer/features/demoData/sessions/index.ts`

- [ ] **Step 1: Read interview context types**

Read `src/shared/interview-context/types.ts` to understand `InterviewContext`, `ResumeInfo`, `JobDescriptionInfo`.

- [ ] **Step 2: Read extraction schemas**

Read `src/lib/ai/extraction/schemas/resumeSchema.ts` and `src/lib/ai/extraction/schemas/jobSchema.ts` to understand the field keys used in `extractedInfo`.

- [ ] **Step 3: Create bytedance-fe.ts**

Create `src/renderer/features/demoData/sessions/bytedance-fe.ts` with:
- `session.id`: `'demo-bytedance-fe-001'`
- `session.title`: `'某节跳动 - 前端工程师一面'`
- `session.tags`: `['前端', '社招', '一面', '某节跳动']`
- `session.metadata.interviewContext`: full resume + job description with `rawText`, `extractedInfo`, `generatedTitle`, `compactSummary`
- 5 cards with `cardId` prefixed `demo-bytedance-fe-001-card-`, each with `questionText`, `summary`, `keyPoints` (3-5 items), `explanation` (150-300 chars), `reasoning` (50-100 chars), `provider`, `model`, `finalTokenUsage`, `performance`, `createdAtOffsetMs`

Refer to the spec for content guidelines (resume 200-400 chars, job 150-300 chars, cards per the field length ranges).

- [ ] **Step 4: Create remaining session files**

Create `tencent-senior-fe.ts`, `alibaba-fullstack.ts`, `meituan-backend.ts`, `xiaohongshu-pm.ts` following the same pattern. Each file exports a `DemoSession`.

- [ ] **Step 5: Create sessions index**

Create `src/renderer/features/demoData/sessions/index.ts`:
```typescript
import type { DemoSession } from '../types';
import { bytedanceFe } from './bytedance-fe';
import { tencentSeniorFe } from './tencent-senior-fe';
import { alibabaFullstack } from './alibaba-fullstack';
import { meituanBackend } from './meituan-backend';
import { xiaohongshuPm } from './xiaohongshu-pm';

export const DEMO_SESSIONS: DemoSession[] = [
  bytedanceFe,
  tencentSeniorFe,
  alibabaFullstack,
  meituanBackend,
  xiaohongshuPm,
];
```

- [ ] **Step 6: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/renderer/features/demoData/sessions/
git commit -m "feat(demo): add 5 demo interview sessions with full data"
```

---

## Task 5: Create Seed Logic

**Files:**
- Create: `src/renderer/features/demoData/seed.ts`
- Create: `src/renderer/features/demoData/index.ts`

- [ ] **Step 1: Create seed.ts**

Create `src/renderer/features/demoData/seed.ts`:
```typescript
import { createPreloadInterviewReplayFacade } from 'renderer/facade/preload/PreloadInterviewReplayFacade';
import { DEMO_SESSIONS } from './sessions';
import { DEMO_DATA_SEEDED_KEY, DEMO_DATA_VERSION } from './constants';

/**
 * Seed demo interview data into the SQLite database.
 * Called once on app startup from MainScreen.container.tsx.
 *
 * Guard conditions (two-level):
 * 1. localStorage fast path: if DEMO_DATA_SEEDED_KEY matches current version, skip
 * 2. DB slow path: check for sessions with ID prefix 'demo-' — if found, skip
 */
export async function seedDemoData(): Promise<boolean> {
  // 1. Fast path: localStorage check
  const seeded = localStorage.getItem(DEMO_DATA_SEEDED_KEY);
  if (seeded === String(DEMO_DATA_VERSION)) return false;

  const facade = createPreloadInterviewReplayFacade();

  // 2. Slow path: check for existing demo sessions
  const existing = await facade.listSessions({ limit: 100, order: 'desc' });
  const hasDemoSessions = existing.some(s => s.id.startsWith('demo-'));
  if (hasDemoSessions) {
    localStorage.setItem(DEMO_DATA_SEEDED_KEY, String(DEMO_DATA_VERSION));
    return false;
  }

  // 3. Insert demo data
  for (const demo of DEMO_SESSIONS) {
    await facade.upsertSession(demo.session);
    for (const card of demo.cards) {
      await facade.upsertCard({
        ...card,
        interviewId: demo.session.id,
        createdAt: demo.session.startedAt + card.createdAtOffsetMs,
      });
    }
  }

  // 4. Mark as seeded
  localStorage.setItem(DEMO_DATA_SEEDED_KEY, String(DEMO_DATA_VERSION));
  return true;
}

/**
 * Delete all demo sessions (ID prefix 'demo-') and clear the seed marker.
 * Used by "Reset demo data" in settings.
 */
export async function clearDemoData(): Promise<void> {
  const facade = createPreloadInterviewReplayFacade();
  const sessions = await facade.listSessions({ limit: 100, order: 'desc' });
  for (const session of sessions) {
    if (session.id.startsWith('demo-')) {
      await facade.deleteSession(session.id);
    }
  }
  localStorage.removeItem(DEMO_DATA_SEEDED_KEY);
}

/**
 * Reset demo data: delete existing demo sessions, clear marker, re-seed.
 * User's real sessions are not affected.
 */
export async function resetDemoData(): Promise<boolean> {
  await clearDemoData();
  return seedDemoData();
}
```

- [ ] **Step 2: Create index.ts**

Create `src/renderer/features/demoData/index.ts`:
```typescript
export { seedDemoData, clearDemoData, resetDemoData } from './seed';
export { DEMO_SESSIONS } from './sessions';
export { DEMO_DATA_SEEDED_KEY, DEMO_DATA_VERSION } from './constants';
```

- [ ] **Step 3: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/demoData/seed.ts src/renderer/features/demoData/index.ts
git commit -m "feat(demo): add seed logic for demo data injection"
```

---

## Task 6: Create Onboarding Wizard Components

**Files:**
- Create: `src/renderer/features/onboarding/OnboardingWizard.tsx`
- Create: `src/renderer/features/onboarding/steps/WelcomeStep.tsx`
- Create: `src/renderer/features/onboarding/steps/ServerConfigStep.tsx`
- Create: `src/renderer/features/onboarding/steps/ByokConfigStep.tsx`
- Create: `src/renderer/features/onboarding/steps/AudioDeviceStep.tsx`
- Create: `src/renderer/features/onboarding/steps/FeaturePreviewStep.tsx`

- [ ] **Step 1: Read InterviewEmptyGuide for styling reference**

Read `src/renderer/features/interview/ui/InterviewEmptyGuide.tsx` to understand the styling patterns (UI_SURFACE, Tailwind classes, data-testid).

- [ ] **Step 2: Create WelcomeStep**

Create `src/renderer/features/onboarding/steps/WelcomeStep.tsx` with two mode selection cards (Server/BYOK). Each card shows icon, title, description, badge. On select, calls `onSelect('server' | 'byok')`.

- [ ] **Step 3: Create ServerConfigStep**

Create `src/renderer/features/onboarding/steps/ServerConfigStep.tsx` with provider selection dropdowns for LLM, STT, Embedding (optional), OCR (optional). Includes login button and skip button.

- [ ] **Step 4: Create ByokConfigStep**

Create `src/renderer/features/onboarding/steps/ByokConfigStep.tsx` with API key input fields for OpenAI, Claude, 阿里云, Ollama. STT section shows macOS内置 as "已就绪". Security tip at bottom.

- [ ] **Step 5: Create AudioDeviceStep**

Create `src/renderer/features/onboarding/steps/AudioDeviceStep.tsx` with device selection list (MacBook mic, AirPods, BlackHole). Video面试 tip at bottom.

- [ ] **Step 6: Create FeaturePreviewStep**

Create `src/renderer/features/onboarding/steps/FeaturePreviewStep.tsx` with 6 feature cards in a 2x3 grid. CTA button "开始第一次面试" and skip link.

- [ ] **Step 7: Create OnboardingWizard container**

Create `src/renderer/features/onboarding/OnboardingWizard.tsx`:
```typescript
import { useState } from 'react';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { WelcomeStep } from './steps/WelcomeStep';
import { ServerConfigStep } from './steps/ServerConfigStep';
import { ByokConfigStep } from './steps/ByokConfigStep';
import { AudioDeviceStep } from './steps/AudioDeviceStep';
import { FeaturePreviewStep } from './steps/FeaturePreviewStep';

type OnboardingStep = 'welcome' | 'serverConfig' | 'byokConfig' | 'audioDevice' | 'featurePreview';

export function OnboardingWizard() {
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [mode, setMode] = useState<'server' | 'byok' | null>(null);
  const completeOnboarding = useSettingsStore(s => s.completeOnboarding);

  const handleModeSelect = (selected: 'server' | 'byok') => {
    setMode(selected);
    setStep(selected === 'server' ? 'serverConfig' : 'byokConfig');
  };

  const handleConfigDone = () => setStep('audioDevice');
  const handleAudioDone = () => setStep('featurePreview');
  const handleComplete = () => completeOnboarding();
  const handleSkip = () => completeOnboarding();

  return (
    <div data-testid="onboarding-wizard">
      {step === 'welcome' && <WelcomeStep onSelect={handleModeSelect} onSkip={handleSkip} />}
      {step === 'serverConfig' && <ServerConfigStep onNext={handleConfigDone} onSkip={handleSkip} />}
      {step === 'byokConfig' && <ByokConfigStep onNext={handleConfigDone} onSkip={handleSkip} />}
      {step === 'audioDevice' && <AudioDeviceStep onNext={handleAudioDone} onSkip={handleSkip} />}
      {step === 'featurePreview' && <FeaturePreviewStep onComplete={handleComplete} />}
    </div>
  );
}
```

- [ ] **Step 8: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add src/renderer/features/onboarding/
git commit -m "feat(onboarding): add wizard components with Server/BYOK paths"
```

---

## Task 7: Integrate into MainScreen

**Files:**
- Modify: `src/renderer/features/interview/MainScreen.container.tsx`
- Modify: `src/renderer/features/interview/MainScreen.view.tsx`

- [ ] **Step 1: Read MainScreen files**

Read both files to understand the current structure.

- [ ] **Step 2: Add seed call in container**

In `MainScreen.container.tsx`, add a new `useEffect` after the existing one (between lines 39 and 41):
```typescript
// Seed demo data on first launch
useEffect(() => {
  seedDemoData().catch(() => {
    // Seed failure is non-fatal; demo data is a nice-to-have
  });
}, []);
```

Add import at top:
```typescript
import { seedDemoData } from 'features/demoData';
```

- [ ] **Step 3: Add onboarding condition in view**

In `MainScreen.view.tsx`, add import and state:
```typescript
import { OnboardingWizard } from 'features/onboarding/OnboardingWizard';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
```

Inside the component:
```typescript
const hasCompletedOnboarding = useSettingsStore(s => s.hasCompletedOnboarding);
```

Replace the empty state logic:
```tsx
{hasSelectedSession ? (
  <MainScreenPanels ... />
) : !hasCompletedOnboarding ? (
  <OnboardingWizard />
) : (
  <InterviewEmptyGuide />
)}
```

- [ ] **Step 4: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 5: Run existing tests**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/interview/MainScreen.container.tsx src/renderer/features/interview/MainScreen.view.tsx
git commit -m "feat(main): integrate onboarding wizard and demo data seeding"
```

---

## Task 8: Optimize InterviewEmptyGuide

**Files:**
- Modify: `src/renderer/features/interview/ui/InterviewEmptyGuide.tsx`

- [ ] **Step 1: Read InterviewEmptyGuide**

Read the component to understand current implementation.

- [ ] **Step 2: Add action buttons**

Add below the existing title/subtitle:
```tsx
<div className="flex gap-3 mt-4">
  <button
    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg"
    data-testid="empty-guide-new-interview"
    onClick={() => {/* trigger new session */}}
  >
    {TEXT.cta}
  </button>
</div>
<p className="text-xs text-muted-foreground mt-2">{TEXT.shortcutHint}</p>
```

Update the `TEXT` proxy to include the new keys:
```typescript
const TEXT = createI18nTextProxy('interview', 'emptyGuide', {
  title: '开启一次高质量面试。',
  subtitle: '实时转写 · 回答辅助 · 记忆系统 · 等关键功能',
  cta: '新建面试会话',
  shortcutHint: '或按 ⌘+N 快速开始',
});
```

- [ ] **Step 3: Verify typecheck passes**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 4: Run all tests**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/InterviewEmptyGuide.tsx
git commit -m "feat(empty-guide): add action CTAs to empty state"
```

---

## Task 9: Add Storybook and Unit Tests

**Files:**
- Create: `src/renderer/features/onboarding/__storybooks__/OnboardingWizard.stories.tsx`
- Create: `src/renderer/features/onboarding/__test__/OnboardingWizard.test.tsx`

- [ ] **Step 1: Read existing storybook/test patterns**

Read `src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsPage.basic.stories.tsx` and `src/renderer/features/interview/ui/__test__/InterviewEmptyGuide.test.tsx`.

- [ ] **Step 2: Create Storybook stories**

Create stories with `MemoryRouter` decorator, multiple variants (Default, ServerMode, ByokMode).

- [ ] **Step 3: Create unit tests**

Test: renders welcome step by default, can navigate between steps, calls completeOnboarding on finish.

- [ ] **Step 4: Run tests**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 5: Run storybook**

Run: `pnpm storybook`
Expected: Stories render correctly

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/onboarding/__storybooks__/ src/renderer/features/onboarding/__test__/
git commit -m "test(onboarding): add storybook stories and unit tests"
```

---

## Task 10: Final Verification

- [ ] **Step 1: Run full lint**

Run: `pnpm lint`
Expected: PASS

- [ ] **Step 2: Run full typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 3: Run full test suite**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 4: Manual verification**

1. Clear localStorage and delete the SQLite database
2. Launch the app
3. Verify onboarding wizard appears (Step 1: Welcome)
4. Choose Server mode → configure → audio → features → complete
5. Verify 5 demo sessions appear in sidebar
6. Select a session → verify resume/job extraction, word cloud, Q&A cards
7. Restart app → verify onboarding does NOT appear again
8. Verify demo data persists
9. Test "Reset demo data" in settings → verify demo sessions re-appear

---

## Summary

This plan implements:
1. **Onboarding wizard** with Server/BYOK paths (4 steps)
2. **5 demo interview sessions** with full data (resume/job extraction + Q&A cards)
3. **Maintainable data structure** — each session is a separate file
4. **Seed logic** — auto-inject on first launch via `createPreloadInterviewReplayFacade()`
5. **Optimized empty state** with action CTAs

Total: 10 tasks, ~45 steps. Each task produces working, testable code.
