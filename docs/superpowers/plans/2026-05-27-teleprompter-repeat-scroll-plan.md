# Teleprompter Repeat Scroll Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Repeat Scroll" feature to the teleprompter — when enabled, the teleprompter loops: scrolls to bottom, waits a configurable pause, then smoothly rewinds to top and resumes.

**Architecture:** Extend the existing inline rAF-based auto-scroll in `TeleprompterPanel.tsx` with a pausable countdown (setInterval + elapsed tracking) and rAF-based rewind. Add two new settings fields (`repeatScroll`, `repeatDelay`) through the full zustand→hook→props→UI chain.

**Tech Stack:** React, Zustand (persisted store), requestAnimationFrame, setInterval, i18n (react-i18next)

---

### Task 1: Add `repeatScroll` and `repeatDelay` to types and defaults

**Files:**
- Modify: `src/renderer/store/settings/settingsStore.types.ts:30-40`
- Modify: `src/renderer/store/settings/settingsStoreDefaults.ts:303-312`

- [ ] **Step 1: Add fields to TeleprompterSettings interface**

In `settingsStore.types.ts`, add two new fields to the `TeleprompterSettings` interface after `panelWidthPercent`:

```typescript
  /** 提词器面板宽度百分比 (20-50)，默认 30 */
  panelWidthPercent: number;
  /** 重复滚动：滚到底部后自动回到顶部继续滚动 */
  repeatScroll: boolean;
  /** 重复滚动停留时间（秒），1-10，默认 4 */
  repeatDelay: number;
```

- [ ] **Step 2: Add defaults**

In `settingsStoreDefaults.ts`, add to the `teleprompterSettings` object after `panelWidthPercent: 30`:

```typescript
    repeatScroll: false,
    repeatDelay: 4,
```

- [ ] **Step 3: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS (no errors — new fields are optional via defaults spread)

- [ ] **Step 4: Commit**

```bash
git add src/renderer/store/settings/settingsStore.types.ts src/renderer/store/settings/settingsStoreDefaults.ts
git commit -m "feat(settings): add repeatScroll and repeatDelay to TeleprompterSettings"
```

---

### Task 2: Settings migration (version 5 → 6)

**Files:**
- Modify: `src/renderer/store/settings/useSettingsStore.ts:43`
- Modify: `src/renderer/store/settings/settingsStoreDefaults.migration.ts:741-744`

- [ ] **Step 1: Bump store version**

In `useSettingsStore.ts`, change `version: 5` to `version: 6` (line 43).

- [ ] **Step 2: Add teleprompterSettings merge in migration**

In `settingsStoreDefaults.migration.ts`, insert the following between the `knowledgeBases` field (line 741-743) and the closing `};` (line 744):

```typescript
      teleprompterSettings: {
        ...defaults.teleprompterSettings,
        ...snapshotWithoutLegacyAuthSelection.teleprompterSettings,
      },
```

This ensures existing users upgrading from v5 get the new `repeatScroll: false` and `repeatDelay: 4` defaults merged into their persisted `teleprompterSettings`.

- [ ] **Step 3: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/store/settings/useSettingsStore.ts src/renderer/store/settings/settingsStoreDefaults.migration.ts
git commit -m "feat(settings): bump store version 5→6, merge teleprompterSettings in migration"
```

---

### Task 3: Update `useTeleprompterSettings` hook

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/useTeleprompterSettings.ts`

- [ ] **Step 1: Add repeatScroll and repeatDelay to interface and return**

Add to `UseTeleprompterSettingsResult` interface:

```typescript
  repeatScroll: boolean;
  repeatDelay: number;
  setTeleprompterRepeatScroll: (repeatScroll: boolean) => void;
  setTeleprompterRepeatDelay: (repeatDelay: number) => void;
```

Add the two new setter `useCallback` implementations (following the existing pattern):

```typescript
  const setTeleprompterRepeatScroll = useCallback(
    (repeatScroll: boolean) => {
      setTeleprompterSetting('repeatScroll', repeatScroll);
    },
    [setTeleprompterSetting]
  );

  const setTeleprompterRepeatDelay = useCallback(
    (repeatDelay: number) => {
      setTeleprompterSetting('repeatDelay', repeatDelay);
    },
    [setTeleprompterSetting]
  );
```

Add to the return object:

```typescript
    repeatScroll: settings.repeatScroll,
    repeatDelay: settings.repeatDelay,
    setTeleprompterRepeatScroll,
    setTeleprompterRepeatDelay,
```

- [ ] **Step 2: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/useTeleprompterSettings.ts
git commit -m "feat(hook): add repeatScroll/repeatDelay to useTeleprompterSettings"
```

---

### Task 4: Add localization strings

**Files:**
- Modify: `src/locales/zh-CN/interview.json:374-379`
- Modify: `src/locales/en/interview.json:374-379`

- [ ] **Step 1: Add zh-CN translations**

In `zh-CN/interview.json`, after the `scrollSpeed` object (after the closing `}` of `scrollSpeed`, before `"openSettings"`), add:

```json
    "repeatScroll": {
      "label": "重复滚动"
    },
    "repeatDelay": {
      "label": "停留时间",
      "unit": "s"
    },
```

- [ ] **Step 2: Add en translations**

In `en/interview.json`, after the `scrollSpeed` block, add:

```json
    "repeatScroll": {
      "label": "Repeat Scroll"
    },
    "repeatDelay": {
      "label": "Pause",
      "unit": "s"
    },
```

- [ ] **Step 3: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/locales/zh-CN/interview.json src/locales/en/interview.json
git commit -m "feat(i18n): add repeat scroll localization strings"
```

---

### Task 5: Implement repeat scroll logic in TeleprompterPanel

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx`

**Key design decision:** The main auto-scroll effect currently depends on `isPaused` in its dependency array. Adding the repeat countdown interval inside this effect would cause the interval to be destroyed every time `isPaused` changes (hover in/out), breaking the pausable countdown. The fix: **remove `isPaused` from the effect dependency array** and handle pause directly inside the rAF/interval callbacks via a ref (`isPausedRef`). This way the effect only re-runs when `autoScroll`, `scrollSpeed`, `repeatScroll`, `repeatDelay`, or `contentVersion` change — not on hover.

- [ ] **Step 1: Add new props to TeleprompterPanelProps**

Add to the props type:

```typescript
  repeatScroll?: boolean;
  repeatDelay?: number;
```

Add to destructured props with defaults:

```typescript
  repeatScroll = false,
  repeatDelay = 4,
```

- [ ] **Step 2: Add isPausedRef, state and refs for repeat logic**

Add an `isPausedRef` to track `isPaused` in a ref (so rAF/interval callbacks can read current value without being in the effect dependency array). Add after the existing state/ref declarations (after line 92):

```typescript
  const isPausedRef = React.useRef(false);
  const [isWaitingRepeat, setIsWaitingRepeat] = React.useState(false);
  const repeatElapsedRef = React.useRef(0);
  const repeatIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const isRewindingRef = React.useRef(false);
```

- [ ] **Step 3: Sync isPausedRef with isPaused state**

Add a small effect to keep the ref in sync (place before the main auto-scroll effect):

```typescript
  React.useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
```

- [ ] **Step 4: Add cleanup helper**

Add a helper function to clear the repeat countdown (before the effects):

```typescript
  const clearRepeatCountdown = React.useCallback(() => {
    if (repeatIntervalRef.current) {
      clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
    repeatElapsedRef.current = 0;
    setIsWaitingRepeat(false);
    isRewindingRef.current = false;
  }, []);
```

- [ ] **Step 5: Modify the auto-scroll effect — remove isPaused dependency, add repeat logic**

Replace the entire main auto-scroll `useEffect` (currently keyed on `[autoScroll, scrollSpeed, isPaused, contentVersion]`). The new version:

```typescript
  // Auto-scroll implementation (with 1s initial delay for content to render)
  React.useEffect(() => {
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return;

    // Cancel any existing animation / delay timer
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    if (initialDelayTimerRef.current) {
      clearTimeout(initialDelayTimerRef.current);
      initialDelayTimerRef.current = null;
    }
    // Clear repeat countdown (safe — this effect only re-runs when
    // autoScroll/scrollSpeed/repeatScroll/repeatDelay/contentVersion change,
    // NOT on isPaused hover changes)
    clearRepeatCountdown();

    if (!autoScroll) {
      return;
    }

    const scrollStep = () => {
      if (!scrollContainer) return;

      // Skip scroll update when paused (hover / manual scroll), but keep loop alive
      if (isPausedRef.current) {
        animationRef.current = requestAnimationFrame(scrollStep);
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
      const maxScroll = scrollHeight - clientHeight;

      // Reached bottom
      if (scrollTop >= maxScroll - 1) {
        if (repeatScroll) {
          startRepeatCountdown();
        }
        return;
      }

      // Check if user manually scrolled (scrollTop changed unexpectedly)
      // Skip detection during rewind phase
      if (!isRewindingRef.current && Math.abs(scrollTop - lastScrollTopRef.current) > 5 && lastScrollTopRef.current !== 0) {
        // User manually scrolled, pause auto-scroll
        setIsPaused(true);
        isPausedRef.current = true;
        return;
      }

      // Auto scroll
      const pixelsPerFrame = speedToPixelsPerFrame(scrollSpeed);
      scrollContainer.scrollTop += pixelsPerFrame;
      lastScrollTopRef.current = scrollContainer.scrollTop;

      animationRef.current = requestAnimationFrame(scrollStep);
    };

    const startRepeatCountdown = () => {
      repeatElapsedRef.current = 0;
      const totalMs = repeatDelay * 1000;

      repeatIntervalRef.current = setInterval(() => {
        // Skip counting when paused (hover / manual scroll)
        if (isPausedRef.current) return;

        repeatElapsedRef.current += 100;
        if (repeatElapsedRef.current >= totalMs) {
          // Countdown complete — start rewind
          if (repeatIntervalRef.current) {
            clearInterval(repeatIntervalRef.current);
            repeatIntervalRef.current = null;
          }
          setIsWaitingRepeat(false);
          isRewindingRef.current = true;
          animationRef.current = requestAnimationFrame(rewindStep);
        }
      }, 100);

      setIsWaitingRepeat(true);
    };

    const rewindStep = () => {
      if (!scrollContainer) return;

      // Pause during rewind — keep loop alive
      if (isPausedRef.current) {
        animationRef.current = requestAnimationFrame(rewindStep);
        return;
      }

      if (scrollContainer.scrollTop <= 0) {
        // Rewind complete — resume normal scrolling
        scrollContainer.scrollTop = 0;
        lastScrollTopRef.current = 0;
        isRewindingRef.current = false;
        animationRef.current = requestAnimationFrame(scrollStep);
        return;
      }

      const pixelsPerFrame = speedToPixelsPerFrame(scrollSpeed) * 3;
      scrollContainer.scrollTop = Math.max(0, scrollContainer.scrollTop - pixelsPerFrame);
      lastScrollTopRef.current = scrollContainer.scrollTop;
      animationRef.current = requestAnimationFrame(rewindStep);
    };

    const startScrolling = () => {
      lastScrollTopRef.current = scrollContainer.scrollTop;
      animationRef.current = requestAnimationFrame(scrollStep);
    };

    // Wait 1s on first activation so Markdown content has time to render,
    // otherwise scrollHeight may be too small and the loop stops immediately.
    if (!initialDelayDoneRef.current) {
      initialDelayTimerRef.current = setTimeout(() => {
        initialDelayDoneRef.current = true;
        startScrolling();
      }, 1000);
      return () => {
        if (initialDelayTimerRef.current) {
          clearTimeout(initialDelayTimerRef.current);
        }
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
        clearRepeatCountdown();
      };
    }

    startScrolling();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      clearRepeatCountdown();
    };
  }, [autoScroll, scrollSpeed, contentVersion, repeatScroll, repeatDelay, clearRepeatCountdown]);
```

**Changes vs. original:**
1. **Dependency array**: Removed `isPaused`, added `repeatScroll`, `repeatDelay`, `clearRepeatCountdown`
2. **`clearRepeatCountdown()`** called at top of effect body AND in both cleanup return paths
3. **`scrollStep`**: Removed `if (isPaused) return` early exit; instead, when paused, skip scroll update but keep rAF loop alive via `requestAnimationFrame(scrollStep)`
4. **`scrollStep`**: Added repeat countdown trigger when reaching bottom
5. **`scrollStep`**: Added `isRewindingRef.current` guard on manual-scroll detection
6. **`scrollStep`**: Manual-scroll detection also sets `isPausedRef.current = true`
7. **`startRepeatCountdown`**: New function — starts `setInterval` with elapsed tracking, checks `isPausedRef.current` on each tick
8. **`rewindStep`**: New function — decrements `scrollTop` each frame at 3x speed, checks `isPausedRef.current`, resumes normal scroll on completion
9. **Cleanup functions**: Both cleanup return paths call `clearRepeatCountdown()`

- [ ] **Step 6: Update the isPaused toggle effect**

The existing `useEffect` that resets `isPaused` on `autoScroll` toggle (line 205-209) — replace with:

```typescript
  // Reset pause state when autoScroll is toggled on; clear repeat when toggled off
  React.useEffect(() => {
    if (autoScroll) {
      setIsPaused(false);
      isPausedRef.current = false;
    } else {
      clearRepeatCountdown();
    }
  }, [autoScroll, clearRepeatCountdown]);
```

- [ ] **Step 7: Clear repeat on card switch**

In the existing `useEffect` that resets on `answer` change (line 119-126), add `clearRepeatCountdown()`:

```typescript
  // When answer changes (card / interview switch), reset delay and scroll position
  React.useEffect(() => {
    initialDelayDoneRef.current = false;
    setContentVersion(v => v + 1);
    setIsPaused(false);
    isPausedRef.current = false;
    clearRepeatCountdown();
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [answer, clearRepeatCountdown]);
```

- [ ] **Step 8: Clean up refs on unmount**

Add a final `useEffect` for unmount cleanup:

```typescript
  React.useEffect(() => {
    return () => {
      clearRepeatCountdown();
    };
  }, [clearRepeatCountdown]);
```

- [ ] **Step 9: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx
git commit -m "feat(teleprompter): implement repeat scroll with pausable countdown and rAF rewind"
```

---

### Task 6: Add repeat scroll settings to TeleprompterSettingsPopup

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterSettingsPopup.tsx`

- [ ] **Step 1: Add new props**

Add to `TeleprompterSettingsPopupProps`:

```typescript
  repeatScroll: boolean;
  repeatDelay: number;
  onRepeatScrollChange: (value: boolean) => void;
  onRepeatDelayChange: (value: number) => void;
```

Add to destructured props.

- [ ] **Step 2: Add i18n text fallback entries**

Add to `TELEPROMPTER_SETTINGS_POPUP_TEXT_FALLBACK` after `scrollSpeed`:

```typescript
  repeatScroll: {
    label: 'Repeat Scroll',
  },
  repeatDelay: {
    label: 'Pause',
    unit: 's',
  },
```

- [ ] **Step 3: Add Repeat Scroll toggle in JSX**

After the scroll speed slider block (after the closing `)}` of the `{autoScroll && (...)}` conditional), add:

```tsx
        {/* Repeat Scroll Toggle */}
        {autoScroll && (
          <div className="flex items-center justify-between py-1">
            <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wide">
              {TELEPROMPTER_SETTINGS_POPUP_TEXT.repeatScroll.label}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={repeatScroll}
              onClick={() => onRepeatScrollChange(!repeatScroll)}
              className={[
                'relative h-4 w-7 rounded-full transition',
                repeatScroll ? 'bg-emerald-500/60' : 'bg-zinc-700',
              ].join(' ')}
            >
              <span
                className={[
                  'absolute top-0.5 h-3 w-3 rounded-full bg-white transition',
                  repeatScroll ? 'left-[calc(100%-0.875rem)]' : 'left-0.5',
                ].join(' ')}
              />
            </button>
          </div>
        )}

        {/* Repeat Delay Slider */}
        {autoScroll && repeatScroll && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wide">
                {TELEPROMPTER_SETTINGS_POPUP_TEXT.repeatDelay.label}
              </span>
              <span className="text-[10px] text-zinc-400">
                {repeatDelay}{TELEPROMPTER_SETTINGS_POPUP_TEXT.repeatDelay.unit}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={repeatDelay}
              onChange={e => onRepeatDelayChange(Number(e.target.value))}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        )}
```

- [ ] **Step 4: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterSettingsPopup.tsx
git commit -m "feat(ui): add repeat scroll toggle and pause duration slider to settings popup"
```

---

### Task 7: Thread repeat props through parent components

**Files:**
- Modify: `src/renderer/features/interview/ui/teleprompter/TeleprompterResizablePanel.tsx`
- Modify: `src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx`
- Modify: `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx`

- [ ] **Step 1: Update TeleprompterResizablePanel**

Add to `TeleprompterResizablePanelProps` interface:

```typescript
  repeatScroll: boolean;
  repeatDelay: number;
  onRepeatScrollChange: (repeatScroll: boolean) => void;
  onRepeatDelayChange: (repeatDelay: number) => void;
```

Add to destructured props.

Pass to `TeleprompterSettingsPopup`:

```tsx
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
              onRepeatScrollChange={onRepeatScrollChange}
              onRepeatDelayChange={onRepeatDelayChange}
```

Pass to `TeleprompterPanel`:

```tsx
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
```

- [ ] **Step 2: Update InterviewReplayOverlaySection**

In the `useTeleprompterSettings()` destructuring, add:

```typescript
    repeatScroll,
    repeatDelay,
    setTeleprompterRepeatScroll,
    setTeleprompterRepeatDelay,
```

In the `TeleprompterResizablePanel` render (teleprompter mode), add props:

```tsx
            repeatScroll={repeatScroll}
            repeatDelay={repeatDelay}
            onRepeatScrollChange={setTeleprompterRepeatScroll}
            onRepeatDelayChange={setTeleprompterRepeatDelay}
```

In the `TeleprompterSettingsPopup` render (focus mode, line 230), add props:

```tsx
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
              onRepeatScrollChange={setTeleprompterRepeatScroll}
              onRepeatDelayChange={setTeleprompterRepeatDelay}
```

In the `TeleprompterPanel` render (focus mode, line 264), add props:

```tsx
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
```

- [ ] **Step 3: Update AnswerAreaResult**

In the `useTeleprompterSettings()` destructuring, add:

```typescript
    repeatScroll,
    repeatDelay,
    setTeleprompterRepeatScroll,
    setTeleprompterRepeatDelay,
```

In the `TeleprompterSettingsPopup` render (focus mode header, line 341), add props:

```tsx
                repeatScroll={repeatScroll}
                repeatDelay={repeatDelay}
                onRepeatScrollChange={setTeleprompterRepeatScroll}
                onRepeatDelayChange={setTeleprompterRepeatDelay}
```

In the `TeleprompterPanel` render (focus mode content, line 387), add props:

```tsx
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
```

- [ ] **Step 4: Verify typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/teleprompter/TeleprompterResizablePanel.tsx src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx
git commit -m "feat(teleprompter): thread repeatScroll/repeatDelay props through parent components"
```

---

### Task 8: Add tests for repeat scroll behavior

**Files:**
- Modify: `src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterPanel.behavior.test.tsx`

- [ ] **Step 1: Add repeat scroll tests**

The existing tests use `renderToString` (SSR), which doesn't support effects, timers, or DOM interaction. For repeat scroll behavior tests, use `@testing-library/react` with `vi.useFakeTimers`.

Add at the top of the test file:

```typescript
import { render, act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
```

Add a new `describe('repeat scroll', ...)` block with these tests:

1. **does not repeat when repeatScroll is false** — render with `autoScroll={true}, repeatScroll={false}`, verify no countdown timer starts
2. **starts countdown when reaching bottom** — mock scroll container at bottom, verify countdown interval starts
3. **rewinds to top after delay completes** — advance timers by `repeatDelay * 1000` ms, verify `scrollTop` is decremented
4. **pauses countdown on hover** — start countdown, fire `mouseEnter`, advance timers, verify elapsed hasn't increased
5. **resumes countdown on mouse leave** — pause then `mouseLeave`, advance timers, verify elapsed resumes
6. **cancels countdown on card switch** — start countdown, change `answer` prop, verify countdown cleared
7. **cancels countdown on autoScroll toggle off** — start countdown, change `autoScroll` to false, verify countdown cleared
8. **rewind bypasses manual-scroll detection** — during rewind phase, simulate scrollTop change > 5px, verify `setIsPaused(true)` is NOT called

Note: Testing rAF-based scroll logic in jsdom requires mocking `requestAnimationFrame`. Use:
```typescript
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
    return setTimeout(() => cb(performance.now()), 16) as unknown as number;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => {
    clearTimeout(id as unknown as NodeJS.Timeout);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
```

- [ ] **Step 2: Run tests**

Run: `pnpm test -- --filter TeleprompterPanel`
Expected: All tests PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterPanel.behavior.test.tsx
git commit -m "test(teleprompter): add repeat scroll behavior tests"
```

---

### Task 9: Run full test suite and lint

- [ ] **Step 1: Run typecheck**

Run: `pnpm typecheck`
Expected: PASS

- [ ] **Step 2: Run lint**

Run: `pnpm lint`
Expected: PASS

- [ ] **Step 3: Run tests**

Run: `pnpm test`
Expected: All tests PASS

- [ ] **Step 4: Fix any issues found**

If any of the above fail, fix and re-run until clean.

- [ ] **Step 5: Final commit (if any fixes needed)**

```bash
git add -u
git commit -m "fix: lint/test fixes for repeat scroll feature"
```
