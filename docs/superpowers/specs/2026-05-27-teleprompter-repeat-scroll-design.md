# Teleprompter Repeat Scroll Design

## Overview

Add a "Repeat Scroll" feature to the teleprompter. When enabled, the teleprompter automatically loops: scrolls to the bottom, waits a configurable pause duration, then smoothly rewinds to the top and resumes scrolling.

## Requirements

- **Toggle**: "Repeat Scroll" on/off in teleprompter settings
- **Pause duration**: Configurable 1–10 seconds, default 4s
- **Behavior**: Smooth rewind to top (rAF-based decrement, not native scrollTo)
- **Hover interaction**: Pause timer respects existing hover-to-pause behavior
- **Visibility**: Repeat controls only shown when auto-scroll is enabled

## Affected Files

### 1. Types & Defaults

**`src/renderer/store/settings/settingsStore.types.ts`**
- Add to `TeleprompterSettings` interface:
  - `repeatScroll: boolean` — whether repeat is enabled
  - `repeatDelay: number` — pause duration in seconds (1–10)

**`src/renderer/store/settings/settingsStoreDefaults.ts`**
- Add defaults to `teleprompterSettings`:
  - `repeatScroll: false`
  - `repeatDelay: 4`

### 2. Settings Migration

**`src/renderer/store/settings/useSettingsStore.ts`**
- Bump store version from 5 to 6

**`src/renderer/store/settings/settingsStoreDefaults.migration.ts`**
- Add explicit merge for `teleprompterSettings` in the migration function:
  ```ts
  teleprompterSettings: {
    ...defaults.teleprompterSettings,
    ...(snapshot.teleprompterSettings ?? {}),
  }
  ```
- Without this, existing users upgrading will have `repeatScroll` and `repeatDelay` as `undefined` because the persisted nested object entirely replaces the default.

### 3. Scroll Logic

**`src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx`**

Add two new props: `repeatScroll?: boolean`, `repeatDelay?: number`.

#### Phase transitions

The auto-scroll lifecycle has three phases:
1. **Scrolling** — rAF loop running, incrementing `scrollTop`
2. **Waiting** — at bottom, countdown timer running, rAF loop stopped
3. **Rewinding** — rAF loop running in reverse, decrementing `scrollTop` back to 0

When rewinding completes, transition back to **Scrolling**.

#### Countdown timer (pauISABLE)

Use `setInterval` (100ms tick) with elapsed-time tracking so the timer can be paused:

```
repeatElapsedRef: number       — ms elapsed so far
repeatIntervalRef: setInterval — 100ms tick

On each tick:
  if (isPausedRef.current) return;  // don't increment elapsed
  repeatElapsedRef += 100;
  if (repeatElapsedRef >= repeatDelay * 1000) {
    clearInterval(repeatIntervalRef);
    startRewind();
  }
```

Uses `isPausedRef` (a ref synced with `isPaused` state) so the interval callback can read the current pause state without being in the effect dependency array. This prevents the effect from re-running on hover, which would destroy the interval.

On pause (hover/manual-scroll): the interval keeps running but ticks are no-ops.
On unpause: ticks resume incrementing.
On cancel (toggle off / card switch): `clearInterval` + reset elapsed.

#### Smooth rewind (rAF-based)

**Do NOT use `scrollTo({ behavior: 'smooth' })`** — it animates `scrollTop` over multiple frames, which the manual-scroll detector (`Math.abs(scrollTop - lastScrollTopRef.current) > 5`) would interpret as user intervention and pause the loop.

Instead, reuse the rAF loop to decrement `scrollTop` each frame:

```
rewindStep():
  if scrollTop <= 0:
    // Rewind complete
    set isWaitingRepeat = false
    lastScrollTopRef = 0
    resume normal forward scroll loop
    return

  const pixelsPerFrame = speedToPixelsPerFrame(scrollSpeed) * 3  // 3x forward speed for snappy rewind
  scrollTop = max(0, scrollTop - pixelsPerFrame)
  requestAnimationFrame(rewindStep)
```

During rewind, the manual-scroll detector is bypassed (check `isWaitingRepeat` before comparing `scrollTop` delta).

#### State additions

- `isWaitingRepeat` state (boolean) — true during waiting + rewinding phases
- `repeatElapsedRef` (number) — ms elapsed in countdown
- `repeatIntervalRef` (Interval ID) — the countdown interval
- `isRewindingRef` (boolean) — true during rewind phase only (guards manual-scroll detection)

#### Relationship between `isWaitingRepeat` and `isPaused`

- `isPaused` is **removed from the main auto-scroll effect's dependency array**. Instead, an `isPausedRef` (synced via a small effect) lets rAF/interval callbacks read the current pause state without triggering effect re-runs.
- During **waiting** phase: `isPaused` is NOT set to true. `isWaitingRepeat` tracks the state. The countdown interval checks `isPausedRef.current` on each tick — if true, elapsed is not incremented (timer pauses).
- During **rewinding** phase: `isPaused` is NOT set to true. The rAF loop runs in reverse mode (decrementing). `isRewindingRef` bypasses manual-scroll detection. The `rewindStep` function checks `isPausedRef.current` — if true, it skips the decrement but keeps the rAF loop alive.
- Hover-to-pause during any phase: `setIsPaused(true)` + `isPausedRef.current = true` — the running rAF/interval callback sees this on its next tick and pauses. On mouse leave, `setIsPaused(false)` + `isPausedRef.current = false` — the callback resumes on its next tick. No effect re-run needed.

#### Edge case: `autoScroll` toggle-off

When `autoScroll` is toggled off while waiting or rewinding:
- Clear the countdown interval
- Reset `isWaitingRepeat` to false
- Reset `isRewindingRef` to false
- The existing effect cleanup handles stopping the rAF loop

#### Edge case: card switch

The existing `answer` change effect already resets scroll to top and clears pause state. Extend it to also:
- Clear the countdown interval
- Reset `isWaitingRepeat` to false
- Reset `isRewindingRef` to false

### 4. Settings UI

**`src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterSettingsPopup.tsx`**

Add two new props: `repeatScroll: boolean`, `repeatDelay: number`, `onRepeatScrollChange`, `onRepeatDelayChange`.

Add UI controls after the scroll speed slider:
1. **Repeat Scroll toggle** — same style as auto-scroll toggle, only visible when `autoScroll` is true
2. **Pause Duration slider** — range 1–10, step 1, label shows `Ns`, only visible when `repeatScroll` is true

### 5. Hook Integration

**`src/renderer/features/interview/ui/answerArea/teleprompter/useTeleprompterSettings.ts`**
- Add `repeatScroll` and `repeatDelay` to the returned values
- Add `setTeleprompterRepeatScroll` and `setTeleprompterRepeatDelay` setter functions

### 6. Parent Components

Pass the new props through the component chain:
- `src/renderer/features/interview/ui/teleprompter/TeleprompterResizablePanel.tsx` → `TeleprompterPanel` + `TeleprompterSettingsPopup`
- `src/renderer/features/interview/ui/answerArea/AnswerAreaResult.tsx` → `TeleprompterPanel` (focus mode)
- `src/renderer/features/interview/ui/InterviewReplayOverlaySection.tsx` → `TeleprompterPanel` (focus mode, line 264), `TeleprompterSettingsPopup` (line 230), `TeleprompterResizablePanel` (line 142)

### 7. Localization

**`src/locales/zh-CN/interview.json`**
```json
"repeatScroll": { "label": "重复滚动" },
"repeatDelay": { "label": "停留时间", "unit": "s" }
```

**`src/locales/en/interview.json`**
```json
"repeatScroll": { "label": "Repeat Scroll" },
"repeatDelay": { "label": "Pause", "unit": "s" }
```

### 8. Tests

**`src/renderer/features/interview/ui/answerArea/teleprompter/__test__/TeleprompterPanel.behavior.test.tsx`**

Add tests for:
- Repeat scroll: reaches bottom → waits → rewinds → resumes
- Countdown pauses on hover, resumes on mouse leave
- Countdown cancels on card switch
- Countdown cancels on `autoScroll` toggle off
- Countdown cancels on `repeatScroll` toggle off
- Rewind bypasses manual-scroll detection
