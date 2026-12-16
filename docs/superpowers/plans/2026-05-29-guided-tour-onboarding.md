# 高亮引导式新手引导 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the fake onboarding wizard with a react-joyride guided tour on top of the real UI with demo data.

**Architecture:** Delete existing OnboardingWizard → add ModeSelectModal for mode selection → add GuidedTour (6 steps on main screen) + SettingsPageTour (sub-tour for config) using react-joyride → fix seed race condition → add data-testid attributes for tour targeting.

**Tech Stack:** React, Zustand, react-joyride v2.9+, i18next, Tailwind CSS, Vitest

**Spec:** `docs/superpowers/specs/2026-05-29-guided-tour-onboarding-design.md`

---

## File Structure

### New Files

| File | Responsibility |
|------|----------------|
| `src/renderer/features/onboarding/ModeSelectModal.tsx` | Mode selection modal (Server/BYOK) |
| `src/renderer/features/onboarding/GuidedTour.tsx` | Main tour component (6 steps on main screen) |
| `src/renderer/features/onboarding/SettingsPageTour.tsx` | Settings page sub-tour (config steps) |
| `src/renderer/features/onboarding/tourSteps.ts` | Main tour step configuration |
| `src/renderer/features/onboarding/settingsTourSteps.ts` | Settings sub-tour step configuration |
| `src/renderer/features/onboarding/joyrideStyles.ts` | Custom joyride theme styles |
| `src/renderer/features/onboarding/text/tourText.ts` | i18n text proxy |
| `src/renderer/features/onboarding/__test__/ModeSelectModal.test.tsx` | Mode modal tests |
| `src/renderer/features/onboarding/__test__/GuidedTour.test.tsx` | Tour flow tests |

### Modified Files

| File | Change |
|------|--------|
| `package.json` | Add `react-joyride` dependency |
| `src/renderer/store/settings/settingsStore.types.ts` | Add `usageMode` field |
| `src/renderer/store/settings/settingsStoreDefaults.ts` | Add default value `null` |
| `src/renderer/store/settings/settingsStoreDefaults.migration.ts` | Add `usageMode` migration |
| `src/renderer/features/interview/MainScreen.view.tsx` | Replace OnboardingWizard with ModeSelectModal + GuidedTour |
| `src/renderer/features/interview/MainScreen.container.tsx` | Fix seed race condition |
| `src/locales/zh-CN/interview.json` | Replace `onboarding` keys with `tour` keys |
| `src/locales/en/interview.json` | Replace `onboarding` keys with `tour` keys |
| `src/renderer/features/onboarding/text/onboardingText.ts` | Delete (replaced by tourText.ts) |
| `src/renderer/features/onboarding/OnboardingWizard.tsx` | Delete |
| `src/renderer/features/onboarding/steps/*.tsx` | Delete all 5 step files |
| `src/renderer/features/onboarding/__test__/OnboardingWizard.test.tsx` | Delete |
| `src/renderer/features/onboarding/__storybooks__/OnboardingWizard.stories.tsx` | Delete |
| `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx` | Add `data-testid="interview-context-panel"` |
| Sidebar nav item component | Add `data-testid="settings-button"` |
| Settings page components | Add `data-testid` attributes for tour targeting |

---

## Task 1: Install react-joyride and Add usageMode to Settings Store

**Files:**
- Modify: `package.json`
- Modify: `src/renderer/store/settings/settingsStore.types.ts`
- Modify: `src/renderer/store/settings/settingsStoreDefaults.ts`
- Modify: `src/renderer/store/settings/settingsStore.actions.ts`
- Modify: `src/renderer/store/settings/settingsStoreDefaults.migration.ts`

- [ ] **Step 1: Install react-joyride**

Run: `cd /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/onboarding-sample-data && pnpm add react-joyride`

Expected: react-joyride v2.9+ installed

- [ ] **Step 2: Read current settings store files**

Read:
- `src/renderer/store/settings/settingsStore.types.ts`
- `src/renderer/store/settings/settingsStoreDefaults.ts`
- `src/renderer/store/settings/settingsStore.actions.ts`
- `src/renderer/store/settings/settingsStoreDefaults.migration.ts`

- [ ] **Step 3: Add usageMode to SettingsSnapshot**

In `settingsStoreDefaults.ts`, add to `SettingsSnapshot` type (near `hasCompletedOnboarding`):
```typescript
usageMode: 'server' | 'byok' | 'skipped' | null;
```

- [ ] **Step 4: Add default value**

In `settingsStoreDefaults.ts`, add to `DEFAULT_SETTINGS` (near `hasCompletedOnboarding`):
```typescript
usageMode: null,
```

- [ ] **Step 5: Add setUsageMode action type**

In `settingsStore.types.ts`, add to `SettingsState` interface (near `completeOnboarding`):
```typescript
setUsageMode: (mode: 'server' | 'byok' | 'skipped') => void;
```

- [ ] **Step 6: Add action implementation**

In `settingsStore.actions.ts`, add to `createSettingsActions` (near `completeOnboarding`):
```typescript
setUsageMode: (mode) => set({ usageMode: mode }),
```

- [ ] **Step 7: Add migration**

In `settingsStoreDefaults.migration.ts`, find the return statement (around line 680-690) where `hasCompletedOnboarding` is already migrated. Add `usageMode` alongside it, inside the return object:
```typescript
// alongside hasCompletedOnboarding: snapshot.hasCompletedOnboarding ?? defaults.hasCompletedOnboarding,
usageMode: snapshot.usageMode ?? (snapshot.hasCompletedOnboarding ? 'skipped' : defaults.usageMode),
```

- [ ] **Step 8: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add package.json pnpm-lock.yaml src/renderer/store/settings/
git commit -m "feat(settings): add usageMode field and install react-joyride"
```

---

## Task 2: Create i18n Text and Styles

**Files:**
- Modify: `src/locales/zh-CN/interview.json`
- Modify: `src/locales/en/interview.json`
- Create: `src/renderer/features/onboarding/text/tourText.ts`
- Create: `src/renderer/features/onboarding/joyrideStyles.ts`

- [ ] **Step 1: Read current locale files**

Read `src/locales/zh-CN/interview.json` and `src/locales/en/interview.json`.

- [ ] **Step 2: Replace onboarding keys with tour keys in zh-CN**

Remove the entire `onboarding` key block from the JSON. Add the `tour` key block with all sub-keys (modeSelect, steps, settingsTour, validation) as specified in the spec document lines 349-399. Also remove `emptyGuide.cta` and `emptyGuide.shortcutHint` if present (no longer needed).

- [ ] **Step 3: Replace onboarding keys with tour keys in en**

Same changes for the English locale file. Provide natural English translations.

- [ ] **Step 4: Delete onboardingText.ts**

Delete `src/renderer/features/onboarding/text/onboardingText.ts`.

- [ ] **Step 5: Create tourText.ts**

Create `src/renderer/features/onboarding/text/tourText.ts`. Use **English** fallback values (matching codebase convention):

```typescript
import { createI18nTextProxy } from 'i18n/proxyText';

export const TOUR_TEXT = createI18nTextProxy('interview', 'tour', {
  modeSelect: {
    title: 'Choose Usage Mode',
    serverMode: 'Server Mode',
    serverModeDesc: 'No API Key needed, pay as you go',
    serverModeBadge: 'Recommended',
    byokMode: 'BYOK Mode',
    byokModeDesc: 'Use your own API Key, free direct connection',
    byokBadge: 'Advanced',
    skip: 'Skip for now',
  },
  steps: {
    step1Title: 'Interview List',
    step1Desc: 'All your interview sessions are here. Click to switch or create new ones.',
    step2Title: 'Interview Context',
    step2Desc: 'Paste your resume and job description, AI will extract structured info, word cloud, and summary.',
    step3Title: 'Q&A Cards',
    step3Desc: 'AI generates answer suggestions with summary, key points, detailed explanation, and reasoning.',
    step4Title: 'Voice Input',
    step4Desc: 'After enabling speech-to-text, interviewer questions are transcribed here. You can also type manually.',
    step5Title: 'Audio Device & STT',
    step5Desc: 'Select your audio input device, then click STT Start to test speech-to-text. Confirm it works before continuing.',
    step6Title: 'Settings',
    step6Desc: 'Click here to open settings, configure API Key and audio device to start using Interview Pod.',
    skip: 'Skip tour',
    next: 'Next',
  },
  settingsTour: {
    serverLoginTitle: 'Login',
    serverLoginDesc: 'Login first to use Server mode AI services.',
    serverProviderTitle: 'Select Service Provider',
    serverProviderDesc: 'Choose your LLM and STT service providers under the Server tab.',
    serverBillingTitle: 'Top Up',
    serverBillingDesc: 'AI calls are charged by actual Token usage. Top up before use.',
    byokApiKeyTitle: 'Configure API Key',
    byokApiKeyDesc: 'Enter your LLM API Key. Requests go directly to the AI provider, no platform credits needed.',
    byokSttTitle: 'Speech-to-Text',
    byokSttDesc: 'macOS built-in speech-to-text is ready. You can also configure other STT services.',
    byokSecurityTitle: 'Secure Storage',
    byokSecurityDesc: 'Your API Key is stored securely in the system keychain and never uploaded to any server.',
    finish: 'Finish Setup',
  },
  validation: {
    sttNotStarted: 'Please select an audio device and start STT first, confirm no errors before continuing',
    notLoggedIn: 'Please login first and confirm sufficient balance',
    noApiKey: 'Please configure at least one LLM API Key',
  },
});
```

- [ ] **Step 6: Create joyrideStyles.ts**

Create `src/renderer/features/onboarding/joyrideStyles.ts`:

```typescript
import type { Styles } from 'react-joyride';

export const JOYRIDE_STYLES: Styles = {
  options: {
    primaryColor: '#10b981',
    backgroundColor: '#1f2937',
    textColor: '#e5e7eb',
    overlayColor: 'rgba(0, 0, 0, 0.7)',
    arrowColor: '#1f2937',
    zIndex: 10000,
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

/** Higher zIndex for settings sub-tour to layer above settings modal */
export const JOYRIDE_STYLES_SUB_TOUR: Styles = {
  ...JOYRIDE_STYLES,
  options: {
    ...JOYRIDE_STYLES.options!,
    zIndex: 10001,
  },
};
```

- [ ] **Step 7: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add src/locales/ src/renderer/features/onboarding/text/ src/renderer/features/onboarding/joyrideStyles.ts
git commit -m "feat(i18n): add tour text keys and joyride styles"
```

---

## Task 3: Delete Old Wizard and Create ModeSelectModal

**Files:**
- Delete: `src/renderer/features/onboarding/OnboardingWizard.tsx`
- Delete: `src/renderer/features/onboarding/steps/` (entire directory)
- Delete: `src/renderer/features/onboarding/__test__/OnboardingWizard.test.tsx`
- Delete: `src/renderer/features/onboarding/__storybooks__/OnboardingWizard.stories.tsx`
- Create: `src/renderer/features/onboarding/ModeSelectModal.tsx`

Note: This task combines deletion and creation into one atomic commit. The MainScreen integration (Task 5) will handle updating imports.

- [ ] **Step 1: Delete old wizard files**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/onboarding-sample-data
rm -f src/renderer/features/onboarding/OnboardingWizard.tsx
rm -rf src/renderer/features/onboarding/steps/
rm -f src/renderer/features/onboarding/__test__/OnboardingWizard.test.tsx
rm -f src/renderer/features/onboarding/__storybooks__/OnboardingWizard.stories.tsx
```

- [ ] **Step 2: Create ModeSelectModal.tsx**

Create `src/renderer/features/onboarding/ModeSelectModal.tsx`:

```tsx
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { TOUR_TEXT } from './text/tourText';

interface ModeSelectModalProps {
  onModeSelect: (mode: 'server' | 'byok') => void;
  onSkip: () => void;
}

export function ModeSelectModal({ onModeSelect, onSkip }: ModeSelectModalProps) {
  return (
    <div
      data-testid="mode-select-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onSkip}  // Click overlay = skip (per spec)
    >
      <div
        className={[UI_SURFACE.surface1, UI_SURFACE.ring, 'rounded-2xl p-8 max-w-lg w-full'].join(' ')}
        onClick={(e) => e.stopPropagation()}  // Prevent overlay click when clicking card
      >
        <h2 className="text-xl font-semibold text-center mb-2">{TOUR_TEXT.modeSelect.title}</h2>
        <div className="flex gap-4 mt-6">
          <button
            data-testid="mode-select-server"
            onClick={() => onModeSelect('server')}
            className={[UI_SURFACE.surface2, UI_SURFACE.ring, 'flex-1 rounded-xl p-4 text-left hover:ring-2 hover:ring-emerald-500 transition'].join(' ')}
          >
            <span className="text-xs text-emerald-500 font-medium">{TOUR_TEXT.modeSelect.serverModeBadge}</span>
            <h3 className="font-semibold mt-1">{TOUR_TEXT.modeSelect.serverMode}</h3>
            <p className="text-sm text-zinc-400 mt-1">{TOUR_TEXT.modeSelect.serverModeDesc}</p>
          </button>
          <button
            data-testid="mode-select-byok"
            onClick={() => onModeSelect('byok')}
            className={[UI_SURFACE.surface2, UI_SURFACE.ring, 'flex-1 rounded-xl p-4 text-left hover:ring-2 hover:ring-blue-500 transition'].join(' ')}
          >
            <span className="text-xs text-blue-500 font-medium">{TOUR_TEXT.modeSelect.byokBadge}</span>
            <h3 className="font-semibold mt-1">{TOUR_TEXT.modeSelect.byokMode}</h3>
            <p className="text-sm text-zinc-400 mt-1">{TOUR_TEXT.modeSelect.byokModeDesc}</p>
          </button>
        </div>
        <div className="text-center mt-6">
          <button
            data-testid="mode-select-skip"
            onClick={onSkip}
            className="text-sm text-zinc-500 hover:text-zinc-300 transition"
          >
            {TOUR_TEXT.modeSelect.skip}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Commit (files won't compile until Task 5)**

```bash
git add -A src/renderer/features/onboarding/
git commit -m "refactor(onboarding): remove old wizard, add ModeSelectModal"
```

---

## Task 4: Create Tour Steps and GuidedTour Component

**Files:**
- Create: `src/renderer/features/onboarding/tourSteps.ts`
- Create: `src/renderer/features/onboarding/GuidedTour.tsx`

- [ ] **Step 1: Create tourSteps.ts**

Create `src/renderer/features/onboarding/tourSteps.ts`:

```typescript
import type { Step } from 'react-joyride';
import { TOUR_TEXT } from './text/tourText';

export const TOUR_STEPS: Step[] = [
  {
    target: '[data-testid="replay-sidebar"]',
    title: TOUR_TEXT.steps.step1Title,
    content: TOUR_TEXT.steps.step1Desc,
    spotlightClicks: true,
    disableBeacon: true,
  },
  {
    target: '[data-testid="interview-context-panel"]',
    title: TOUR_TEXT.steps.step2Title,
    content: TOUR_TEXT.steps.step2Desc,
    spotlightClicks: true,
    disableBeacon: true,
  },
  {
    target: '[data-testid="replay-scroll-area"]',
    title: TOUR_TEXT.steps.step3Title,
    content: TOUR_TEXT.steps.step3Desc,
    spotlightClicks: true,
    disableBeacon: true,
  },
  {
    target: '[data-testid="pending-question-card"]',
    title: TOUR_TEXT.steps.step4Title,
    content: TOUR_TEXT.steps.step4Desc,
    spotlightClicks: true,
    disableBeacon: true,
  },
  {
    target: '[data-testid="quick-controls"]',
    title: TOUR_TEXT.steps.step5Title,
    content: TOUR_TEXT.steps.step5Desc,
    spotlightClicks: true,
    disableBeacon: true,
  },
  {
    target: '[data-testid="settings-button"]',
    title: TOUR_TEXT.steps.step6Title,
    content: TOUR_TEXT.steps.step6Desc,
    spotlightClicks: true,
    disableBeacon: true,
  },
];
```

- [ ] **Step 2: Create GuidedTour.tsx**

Create `src/renderer/features/onboarding/GuidedTour.tsx`:

The component:
- Imports `Joyride` from `react-joyride`, `TOUR_STEPS`, `JOYRIDE_STYLES`, `TOUR_TEXT`
- Uses `useSettingsStore` to access `completeOnboarding`
- Manages `stepIndex` state (number)
- Uses `continuous: false`, `spotlightClicks: true`
- Custom tooltip via `renderTooltip` prop or `tooltipComponent`
- On "Next" click: validates current step (step 5 checks STT status), advances if valid
- Step 6 "Next" click: calls `onOpenSettings()` instead of advancing
- On "Skip" click: calls `completeOnboarding()`
- On all steps completed: calls `completeOnboarding()`
- Exposes `resetToStep(stepIndex: number)` via `useImperativeHandle` or callback prop for settings abort scenario

Props:
```typescript
interface GuidedTourProps {
  onComplete: () => void;           // calls completeOnboarding
  onOpenSettings: () => void;       // opens settings modal for step 6
  settingsAbortReset?: number;      // increment to reset to step 5 (for settings abort)
}
```

- [ ] **Step 3: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS (still won't compile due to MainScreen, but individual files should be valid)

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/onboarding/tourSteps.ts src/renderer/features/onboarding/GuidedTour.tsx
git commit -m "feat(onboarding): add GuidedTour component with 6 steps"
```

---

## Task 5: Create SettingsPageTour and Integrate into MainScreen

**Files:**
- Create: `src/renderer/features/onboarding/settingsTourSteps.ts`
- Create: `src/renderer/features/onboarding/SettingsPageTour.tsx`
- Modify: `src/renderer/features/interview/MainScreen.view.tsx`
- Modify: `src/renderer/features/interview/MainScreen.container.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx`

This is the integration task. It combines the settings sub-tour with MainScreen integration into one atomic commit.

- [ ] **Step 1: Read MainScreen files**

Read:
- `src/renderer/features/interview/MainScreen.view.tsx`
- `src/renderer/features/interview/MainScreen.container.tsx`

- [ ] **Step 2: Fix seed race condition in container**

In `MainScreen.container.tsx`, find the seed useEffect (lines 44-48). Replace with:

```typescript
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';

useEffect(() => {
  seedDemoData().then((seeded) => {
    if (seeded) {
      getInterviewReplayRuntime().service.loadSessions();
    }
  }).catch(() => {
    // Seed failure is non-fatal
  });
}, []);
```

- [ ] **Step 3: Create settingsTourSteps.ts**

Create `src/renderer/features/onboarding/settingsTourSteps.ts` with two step arrays:
- `getServerSettingsSteps()`: returns Step[] for server mode (login → provider → billing)
- `getByokSettingsSteps()`: returns Step[] for BYOK mode (api key → stt → security)

Each step targets a `data-testid` on the settings page.

- [ ] **Step 4: Create SettingsPageTour.tsx**

Create `src/renderer/features/onboarding/SettingsPageTour.tsx`:

Props:
```typescript
interface SettingsPageTourProps {
  usageMode: 'server' | 'byok';
  onComplete: () => void;  // closes settings modal, resumes main tour
  onAbort: () => void;     // user closed settings, resume main tour at step 5
}
```

The component:
- Uses a separate `Joyride` instance with `JOYRIDE_STYLES_SUB_TOUR`
- Steps based on `usageMode`
- `continuous: false`, `spotlightClicks: true`
- On complete: calls `onComplete`
- Detects abort via callback when settings modal closes unexpectedly

- [ ] **Step 5: Update MainScreen.view.tsx**

Replace the OnboardingWizard integration. The current code at line 266-269:
```tsx
) : !hasCompletedOnboarding ? (
  <OnboardingWizard />
) : (
```

Replace with:
```tsx
) : !hasCompletedOnboarding ? (
  <ModeSelectModalAndTour />
) : (
```

Add a new internal component `ModeSelectModalAndTour` that manages the onboarding flow:

```tsx
function ModeSelectModalAndTour() {
  const [showModeSelect, setShowModeSelect] = useState(true);
  const [showTour, setShowTour] = useState(false);
  const [showSettingsTour, setShowSettingsTour] = useState(false);
  const [settingsAbortCounter, setSettingsAbortCounter] = useState(0);
  const usageMode = useSettingsStore((s) => s.usageMode);
  const setUsageMode = useSettingsStore((s) => s.setUsageMode);
  const completeOnboarding = useSettingsStore((s) => s.completeOnboarding);
  const setActiveModal = /* get from state or context */;

  const handleModeSelect = (mode: 'server' | 'byok') => {
    setUsageMode(mode);
    setShowModeSelect(false);
    setShowTour(true);
  };

  const handleSkip = () => {
    setUsageMode('skipped');
    completeOnboarding();
  };

  const handleOpenSettings = () => {
    setActiveModal('settings');
    setShowSettingsTour(true);
  };

  const handleSettingsComplete = () => {
    setActiveModal(null);
    setShowSettingsTour(false);
    // Main tour will advance past step 6
  };

  const handleSettingsAbort = () => {
    setShowSettingsTour(false);
    setSettingsAbortCounter((c) => c + 1); // triggers reset to step 5
  };

  if (showModeSelect && !usageMode) {
    return <ModeSelectModal onModeSelect={handleModeSelect} onSkip={handleSkip} />;
  }

  return (
    <>
      {showTour && (
        <GuidedTour
          onComplete={completeOnboarding}
          onOpenSettings={handleOpenSettings}
          settingsAbortReset={settingsAbortCounter}
        />
      )}
      {showSettingsTour && usageMode && (
        <SettingsPageTour
          usageMode={usageMode}
          onComplete={handleSettingsComplete}
          onAbort={handleSettingsAbort}
        />
      )}
    </>
  );
}
```

Note: `setActiveModal` needs to be obtained from the parent component's state. Pass it as a prop or via context.

- [ ] **Step 6: Add data-testid to InterviewContextPanel**

In `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.tsx`, find the element with `data-interview-context-panel` and add `data-testid="interview-context-panel"` alongside it.

- [ ] **Step 7: Add data-testid to settings button**

The settings button is a nav item in the sidebar. Find where `appNavItems` defines the settings nav item (likely in `mainReplaySidebar.tsx` or the nav configuration). Add `data-testid="settings-button"` to the rendered element.

- [ ] **Step 8: Add data-testid to settings page sections**

Search for the settings page components (likely in `src/renderer/features/settings/`). Add data-testid attributes:
- `settings-llm-section`: LLM provider selection area
- `settings-stt-section`: STT provider selection area
- `settings-audio-section`: Audio device selection area
- `settings-billing-section`: Login/billing area

- [ ] **Step 9: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 10: Run tests**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 11: Commit**

```bash
git add src/renderer/features/onboarding/ src/renderer/features/interview/ src/renderer/features/settings/
git commit -m "feat(main): integrate guided tour, settings sub-tour, and fix seed race"
```

---

## Task 6: Add Tests

**Files:**
- Create: `src/renderer/features/onboarding/__test__/ModeSelectModal.test.tsx`
- Create: `src/renderer/features/onboarding/__test__/GuidedTour.test.tsx`

- [ ] **Step 1: Read existing test patterns**

Read `src/renderer/features/interview/__test__/MainScreen.view.layout.test.tsx` for test patterns (mocking stores, rendering components).

- [ ] **Step 2: Create ModeSelectModal tests**

```typescript
// Mock useSettingsStore
// Test: renders modal with Server and BYOK options
// Test: calls onModeSelect('server') when Server card clicked
// Test: calls onModeSelect('byok') when BYOK card clicked
// Test: calls onSkip when skip link clicked
// Test: calls onSkip when overlay clicked
```

- [ ] **Step 3: Create GuidedTour tests**

```typescript
// Mock react-joyride (render a simple div instead of actual joyride)
// Mock useSettingsStore
// Test: renders with correct number of steps (6)
// Test: calls onComplete when joyride callback fires { type: 'tour:status', status: 'finished' }
// Test: calls onOpenSettings when step 5 (0-indexed) "Next" is clicked
// Test: handles skip correctly (calls completeOnboarding)
// Test: resets step when settingsAbortReset increments
```

- [ ] **Step 4: Run tests**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/onboarding/__test__/
git commit -m "test(onboarding): add ModeSelectModal and GuidedTour tests"
```

---

## Task 7: Final Verification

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
3. Verify ModeSelectModal appears
4. Choose Server mode → verify GuidedTour starts (6 steps)
5. Navigate through steps → verify each highlights the correct area
6. At step 6 → verify settings modal opens with sub-tour
7. Complete sub-tour → verify settings modal closes, main tour completes
8. Verify `hasCompletedOnboarding` is `true` in settings
9. Restart app → verify no modal/tour appears
10. Verify demo sessions are visible in sidebar

---

## Summary

This plan implements:
1. **ModeSelectModal** — lightweight modal for Server/BYOK selection
2. **GuidedTour** — 6-step react-joyride tour on real UI with demo data
3. **SettingsPageTour** — sub-tour for configuration in settings page
4. **Seed race fix** — refresh sidebar after demo data injection
5. **usageMode migration** — existing users won't see new onboarding

Total: 7 tasks, ~40 steps. Each task produces working, testable code.
