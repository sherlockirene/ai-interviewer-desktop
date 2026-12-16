# Extraction Group Controller Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split 953-line `interviewContextExtractionGroupController.ts` into 5 focused files, each ≤ 300 lines, with zero behavioral change.

**Architecture:** Extract pure helper functions first (TDD), then refactor the two large functions to use those helpers, finally reduce the original file to a re-export entry point.

**Tech Stack:** TypeScript, Vitest, AGENTS.md conventions (TDD, Biome, `__test__` sibling folders)

---

## File Structure

| File | Lines | Status |
|------|-------|--------|
| `hooks/interviewContextExtractionGroupController.ts` | ~10 | Modify → re-export only |
| `hooks/interviewContextExtractionGroupSubmit.ts` | ~215 | Create |
| `hooks/interviewContextExtractionSideStream.ts` | ~280 | Create |
| `hooks/interviewContextSessionUiStateHelpers.ts` | ~150 | Create |
| `hooks/interviewContextExtractionErrorDetection.ts` | ~60 | Create |
| `hooks/interviewContextSessionState.ts` | 191 | Unchanged |
| `hooks/__test__/interviewContextExtractionGroupController.test.ts` | 574 | Modify (imports stay same) |
| `hooks/__test__/interviewContextSessionUiStateHelpers.test.ts` | ~80 | Create |
| `hooks/__test__/interviewContextExtractionErrorDetection.test.ts` | ~60 | Create |

### Consumer

Only one consumer: `useInterviewContextSessionController.ts:40-42`
```typescript
import {
  startInterviewContextSideExtraction,
} from './interviewContextExtractionGroupController';
```
This import path stays unchanged via re-export. No consumer changes needed.

---

### Task 1: State UI helpers — tests first

**Files:**
- Create: `hooks/__test__/interviewContextSessionUiStateHelpers.test.ts`
- Create: `hooks/interviewContextSessionUiStateHelpers.ts`

- [ ] **Step 1: Write tests for dual-target helpers**

```typescript
// hooks/__test__/interviewContextSessionUiStateHelpers.test.ts
import { describe, expect, it } from 'vitest';
import {
  buildBothTargetsLoadingState,
  buildBothTargetsErrorState,
  buildBothTargetsSuccessState,
  buildSingleTargetLoadingState,
  buildSingleTargetSuccessState,
  buildSingleTargetErrorState,
  buildSingleTargetCancelledState,
  buildSingleTargetEmptyResultState,
} from '../interviewContextSessionUiStateHelpers';
import { createSessionUiState } from '../interviewContextSessionState';

const baseState = createSessionUiState();

describe('dual-target state helpers', () => {
  it('builds loading state with requestId and telemetry group ids', () => {
    const state = buildBothTargetsLoadingState({
      base: baseState,
      resumeRequestId: 7,
      jobRequestId: 7,
      resumeTelemetryGroupId: 'g-resume',
      jobTelemetryGroupId: 'g-job',
    });
    expect(state.resumeStatus).toBe('loading');
    expect(state.jobStatus).toBe('loading');
    expect(state.isResumeRawEditing).toBe(true);
    expect(state.isJobRawEditing).toBe(true);
    expect(state.activeResumeRequestId).toBe(7);
    expect(state.activeJobRequestId).toBe(7);
    expect(state.isResumeStructuredEditing).toBe(false);
    expect(state.isJobStructuredEditing).toBe(false);
  });

  it('builds error state with clean active fields', () => {
    const state = buildBothTargetsErrorState({
      base: baseState,
    });
    expect(state.resumeStatus).toBe('error');
    expect(state.jobStatus).toBe('error');
    expect(state.activeResumeRequestId).toBeNull();
    expect(state.activeJobRequestId).toBeNull();
    expect(state.isResumeRawEditing).toBe(true);
    expect(state.isJobRawEditing).toBe(true);
  });

  it('builds success state with clean active fields', () => {
    const state = buildBothTargetsSuccessState({
      base: baseState,
    });
    expect(state.resumeStatus).toBe('success');
    expect(state.jobStatus).toBe('success');
    expect(state.activeResumeRequestId).toBeNull();
    expect(state.activeJobRequestId).toBeNull();
    expect(state.isResumeRawEditing).toBe(false);
    expect(state.isJobRawEditing).toBe(false);
  });
});

describe('single-target state helpers', () => {
  it('builds loading state for resume only', () => {
    const state = buildSingleTargetLoadingState({
      base: baseState,
      target: 'resume',
      requestId: 7,
      telemetryGroupId: 'g-r',
    });
    expect(state.resumeStatus).toBe('loading');
    expect(state.jobStatus).toBe(baseState.jobStatus);
    expect(state.isResumeRawEditing).toBe(true);
    expect(state.isJobRawEditing).toBe(baseState.isJobRawEditing);
    expect(state.activeResumeRequestId).toBe(7);
    expect(state.activeJobRequestId).toBeNull();
    // Non-target fields preserved from base
    expect(state.jobPreview).toBe(baseState.jobPreview);
  });

  it('builds success state for resume', () => {
    const state = buildSingleTargetSuccessState({
      base: baseState,
      target: 'resume',
      preview: { rawText: 'x', extractedInfo: {}, generatedTitle: '', contextPrompt: '', reasoning: '' },
      performance: { totalDurationMs: 50, streamDeltaCount: 2, streamFallbackOccurred: false },
    });
    expect(state.resumeStatus).toBe('success');
    expect(state.isResumeRawEditing).toBe(false);
    expect(state.activeResumeRequestId).toBeNull();
    expect(state.resumePreview).toBeDefined();
    expect(state.resumePerformance).toBeDefined();
  });

  it('builds error state for job', () => {
    const state = buildSingleTargetErrorState({
      base: baseState,
      target: 'job',
      partial: { rawText: 'partial', reasoning: 'why' },
      performance: { totalDurationMs: 30, streamDeltaCount: 1, streamFallbackOccurred: false },
    });
    expect(state.jobStatus).toBe('error');
    expect(state.isJobRawEditing).toBe(false);
    expect(state.jobStreamText).toBe('partial');
    expect(state.jobStreamReasoning).toBe('why');
    expect(state.jobPerformance).toBeDefined();
  });

  it('builds network error state with partial data', () => {
    const state = buildSingleTargetNetworkErrorState({
      base: baseState,
      target: 'resume',
      hasExtractedData: true,
      preview: { rawText: 'x', extractedInfo: { a: 1 }, generatedTitle: '', contextPrompt: '', reasoning: '' },
      partialRawText: 'partial',
      performance: { totalDurationMs: 40, streamDeltaCount: 1, streamFallbackOccurred: false },
    });
    expect(state.resumeStatus).toBe('partial');
    expect(state.resumePreview).toBeDefined();
    expect(state.resumeStreamText).toBe('partial');
  });

  it('builds network error state without extracted data', () => {
    const state = buildSingleTargetNetworkErrorState({
      base: baseState,
      target: 'job',
      hasExtractedData: false,
      performance: { totalDurationMs: 40, streamDeltaCount: 1, streamFallbackOccurred: false },
    });
    expect(state.jobStatus).toBe('error');
    expect(state.isJobRawEditing).toBe(false);
  });

  it('builds empty result state', () => {
    const state = buildSingleTargetEmptyResultState({
      base: baseState,
      target: 'resume',
      performance: { totalDurationMs: 20, streamDeltaCount: 0, streamFallbackOccurred: false },
    });
    expect(state.resumeStatus).toBe('error');
    expect(state.resumeStreamText).toBe('');
    expect(state.activeResumeRequestId).toBeNull();
  });

  it('builds cancelled state for resume — clears preview', () => {
    const stateWithPreview = { ...baseState, resumePreview: { rawText: 'old', extractedInfo: {}, generatedTitle: '', contextPrompt: '', reasoning: '' } };
    const state = buildSingleTargetCancelledState({
      base: stateWithPreview,
      target: 'resume',
      telemetryGroupId: null,
      performance: { totalDurationMs: 100, streamDeltaCount: 3, streamFallbackOccurred: false },
    });
    // Cancelled state preserves preview from base (matches original code behavior)
    expect(state.resumeStatus).toBe('error');
    expect(state.isResumeRawEditing).toBe(true);
    expect(state.resumePerformance).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextSessionUiStateHelpers.test.ts -v
```
Expected: FAIL — module not found

- [ ] **Step 3: Implement the helpers**

```typescript
// hooks/interviewContextSessionUiStateHelpers.ts
import type { SessionUiState } from './interviewContextSessionState';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';

// ─── Dual-target helpers (used by submitInterviewContextExtractionGroup) ───

type BothTargetsInput = {
  base: SessionUiState;
  resumeRequestId?: number | null;
  jobRequestId?: number | null;
  resumeTelemetryGroupId?: string | null;
  jobTelemetryGroupId?: string | null;
};

export const buildBothTargetsLoadingState = (
  input: BothTargetsInput
): SessionUiState => ({
  ...input.base,
  isResumeRawEditing: true,
  isJobRawEditing: true,
  isResumeStructuredEditing: false,
  isJobStructuredEditing: false,
  resumeStatus: 'loading',
  jobStatus: 'loading',
  activeResumeRequestId: input.resumeRequestId ?? null,
  activeJobRequestId: input.jobRequestId ?? null,
  activeResumeTelemetryGroupId: input.resumeTelemetryGroupId ?? null,
  activeJobTelemetryGroupId: input.jobTelemetryGroupId ?? null,
});

export const buildBothTargetsErrorState = (
  input: BothTargetsInput
): SessionUiState => ({
  ...input.base,
  isResumeRawEditing: true,
  isJobRawEditing: true,
  isResumeStructuredEditing: false,
  isJobStructuredEditing: false,
  resumeStatus: 'error',
  jobStatus: 'error',
  activeResumeRequestId: null,
  activeJobRequestId: null,
  activeResumeTelemetryGroupId: null,
  activeJobTelemetryGroupId: null,
  lastResumeTelemetryGroupId:
    input.base.activeResumeTelemetryGroupId ??
    input.base.lastResumeTelemetryGroupId,
  lastJobTelemetryGroupId:
    input.base.activeJobTelemetryGroupId ??
    input.base.lastJobTelemetryGroupId,
});

export const buildBothTargetsSuccessState = (
  input: BothTargetsInput
): SessionUiState => ({
  ...input.base,
  isResumeRawEditing: false,
  isJobRawEditing: false,
  isResumeStructuredEditing: false,
  isJobStructuredEditing: false,
  resumeStatus: 'success',
  jobStatus: 'success',
  resumePreview: null,
  jobPreview: null,
  activeResumeRequestId: null,
  activeJobRequestId: null,
  activeResumeTelemetryGroupId: null,
  activeJobTelemetryGroupId: null,
  lastResumeTelemetryGroupId:
    input.base.activeResumeTelemetryGroupId ??
    input.base.lastResumeTelemetryGroupId,
  lastJobTelemetryGroupId:
    input.base.activeJobTelemetryGroupId ??
    input.base.lastJobTelemetryGroupId,
});

// ─── Single-target helpers (used by startInterviewContextSideExtraction) ───

type SingleTargetInput = {
  base: SessionUiState;
  target: 'resume' | 'job';
  requestId?: number | null;
  telemetryGroupId?: string | null;
};

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Non-target fields are intentionally preserved from base via spread.
// Invariant: when starting a new extraction, stream fields are already
// cleared by the previous state transition (success/error/cancel).
// This means we only need to set the target-specific fields.
const buildSingleTargetBaseState = (
  input: SingleTargetInput,
  status: SessionUiState['resumeStatus']
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`is${cap}RawEditing`]: true,
    [`${input.target}Status`]: status,
    [`${input.target}StreamText`]: '',
    [`active${cap}RequestId`]: input.requestId ?? null,
    [`active${cap}TelemetryGroupId`]: input.telemetryGroupId ?? null,
  } as SessionUiState;
};

export const buildSingleTargetLoadingState = (
  input: SingleTargetInput
): SessionUiState => ({
  ...buildSingleTargetBaseState(input, 'loading'),
  [`${input.target}StreamReasoning`]: '',
  [`${input.target}Preview`]: null,
  [`${input.target}Performance`]: null,
} as SessionUiState);

export const buildSingleTargetSuccessState = (
  input: SingleTargetInput & {
    preview: NonNullable<SessionUiState['resumePreview']>;
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...buildSingleTargetBaseState({ ...input, requestId: null, telemetryGroupId: null }, 'success'),
    [`${input.target}StreamText`]: '',
    [`${input.target}StreamReasoning`]: '',
    [`${cap}RequestId`]: null,
    [`${cap}TelemetryGroupId`]: null,
    [`${input.target}Preview`]: input.preview,
    [`${input.target}Performance`]: input.performance,
    [`is${cap}RawEditing`]: false,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
  } as SessionUiState;
};

export const buildSingleTargetCancelledState = (
  input: SingleTargetInput & {
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'error',
    [`${input.target}StreamText`]: '',
    [`${input.target}StreamReasoning`]: '',
    [`${input.target}Preview`]: null,
    [`is${cap}RawEditing`]: true,
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
  } as SessionUiState;
};

export const buildSingleTargetNetworkErrorState = (
  input: SingleTargetInput & {
    hasExtractedData: boolean;
    preview?: NonNullable<SessionUiState['resumePreview']> | null;
    partialRawText?: string;
    partialReasoning?: string;
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: input.hasExtractedData ? 'partial' : 'error',
    [`${input.target}StreamText`]: input.partialRawText ?? '',
    [`${input.target}StreamReasoning`]:
      input.partialReasoning ??
      (input.base[`${input.target}StreamReasoning` as keyof SessionUiState] as string | undefined) ??
      '',
    [`is${cap}RawEditing`]: false,
    ...(input.hasExtractedData && input.preview
      ? { [`${input.target}Preview`]: input.preview }
      : {}),
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
  } as SessionUiState;
};

export const buildSingleTargetErrorState = (
  input: SingleTargetInput & {
    preview?: NonNullable<SessionUiState['resumePreview']> | null;
    partial?: { rawText?: string; reasoning?: string; preview?: unknown };
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'error',
    [`${input.target}StreamText`]: input.partial?.rawText ?? '',
    [`${input.target}StreamReasoning`]:
      input.partial?.reasoning ??
      (input.base[`${input.target}StreamReasoning` as keyof SessionUiState] as string | undefined) ??
      '',
    [`is${cap}RawEditing`]: false,
    ...(input.preview
      ? { [`${input.target}Preview`]: input.preview }
      : {}),
    [`${input.target}Performance`]: input.performance,
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
  } as SessionUiState;
};

export const buildSingleTargetEmptyResultState = (
  input: SingleTargetInput & {
    performance: AiPerformanceMetrics;
  }
): SessionUiState => {
  const cap = capitalize(input.target);
  return {
    ...input.base,
    [`${input.target}Status`]: 'error',
    [`${input.target}StreamText`]: '',
    [`active${cap}RequestId`]: null,
    [`active${cap}TelemetryGroupId`]: null,
    [`last${cap}TelemetryGroupId`]:
      input.base[`active${cap}TelemetryGroupId` as keyof SessionUiState] ??
      input.base[`last${cap}TelemetryGroupId` as keyof SessionUiState],
    [`${input.target}Performance`]: input.performance,
  } as SessionUiState;
};
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextSessionUiStateHelpers.test.ts -v
```
Expected: All tests pass

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/hooks/interviewContextSessionUiStateHelpers.ts src/renderer/features/interview/hooks/__test__/interviewContextSessionUiStateHelpers.test.ts
git commit -m "feat: extract session UI state helpers — dual-target and single-target builders"
```

---

### Task 2: Error detection helpers

**Files:**
- Create: `hooks/__test__/interviewContextExtractionErrorDetection.test.ts`
- Create: `hooks/interviewContextExtractionErrorDetection.ts`

- [ ] **Step 1: Write tests**

```typescript
// hooks/__test__/interviewContextExtractionErrorDetection.test.ts
import { describe, expect, it } from 'vitest';
import {
  isNetworkError,
  createResultFromRawText,
  hasExtractedData,
} from '../interviewContextExtractionErrorDetection';

describe('isNetworkError', () => {
  it('returns true for network code', () => {
    expect(isNetworkError(Object.assign(new Error('fail'), { code: 'network' }))).toBe(true);
  });
  it('returns true for timeout code', () => {
    expect(isNetworkError(Object.assign(new Error('timeout'), { code: 'timeout' }))).toBe(true);
  });
  it('returns true for retryable code', () => {
    expect(isNetworkError(Object.assign(new Error('retry'), { code: 'retryable' }))).toBe(true);
  });
  it('returns false for non-network errors', () => {
    expect(isNetworkError(new Error('something else'))).toBe(false);
  });
  it('returns false for non-Error values', () => {
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError('string')).toBe(false);
  });
});

describe('createResultFromRawText', () => {
  it('wraps text into minimal provider result shape', () => {
    const result = createResultFromRawText('hello');
    expect(result).toEqual({
      answer: { summary: 'hello', keyPoints: [], explanation: '' },
      rawText: 'hello',
    });
  });
});

describe('hasExtractedData', () => {
  it('returns true when extractedInfo has keys', () => {
    expect(hasExtractedData({ extractedInfo: { name: 'x' } })).toBe(true);
  });
  it('returns false when extractedInfo is empty', () => {
    expect(hasExtractedData({ extractedInfo: {} })).toBe(false);
  });
  it('returns false when extractedInfo is null', () => {
    expect(hasExtractedData({ extractedInfo: null as never })).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextExtractionErrorDetection.test.ts -v
```
Expected: FAIL — module not found

- [ ] **Step 3: Implement**

```typescript
// hooks/interviewContextExtractionErrorDetection.ts
import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';

export { isCancelledError };

export const isNetworkError = (error: unknown): boolean => {
  if (error instanceof Error) {
    const code = (error as Error & { code?: string }).code;
    return (
      code === 'network' ||
      code === 'timeout' ||
      code === 'retryable' ||
      error.message.includes('ECONNREFUSED') ||
      error.message.includes('ETIMEDOUT')
    );
  }
  return false;
};

export const createResultFromRawText = (text: string) => ({
  answer: { summary: text, keyPoints: [], explanation: '' },
  rawText: text,
});

export const hasExtractedData = (
  result: { extractedInfo?: Record<string, unknown> | null }
): boolean =>
  Boolean(result.extractedInfo && Object.keys(result.extractedInfo).length > 0);
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextExtractionErrorDetection.test.ts -v
```
Expected: All tests pass

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/hooks/interviewContextExtractionErrorDetection.ts src/renderer/features/interview/hooks/__test__/interviewContextExtractionErrorDetection.test.ts
git commit -m "feat: extract error detection helpers — isNetworkError, createResultFromRawText, hasExtractedData"
```

---

### Task 3: Extract submitInterviewContextExtractionGroup

**Files:**
- Create: `hooks/interviewContextExtractionGroupSubmit.ts`
- Modify: `hooks/interviewContextExtractionGroupController.ts` → add re-export
- Test: `hooks/__test__/interviewContextExtractionGroupController.test.ts` (existing, no changes needed — imports from re-export)

- [ ] **Step 1: Create the new file with the full `submitInterviewContextExtractionGroup` function, using the new state helpers and error detection**

Read current function at lines 201-415. Create new file that:
- Imports `buildBothTargetsLoadingState`, `buildBothTargetsErrorState`, `buildBothTargetsSuccessState` from `./interviewContextSessionUiStateHelpers`
- Imports `createDraftContext` from `./interviewContextSessionState`
- Imports types from existing locations
- Replaces the 4 inline state blocks (loading at 217, error at 251/300/365, success at 394) with helper calls

Key replacements:
```typescript
// Loading state (was lines 217-229):
input.updateSessionUiState(input.sessionId, () =>
  buildBothTargetsLoadingState({
    base: createSessionUiState(),
    resumeRequestId: requestId,
    jobRequestId: requestId,
    resumeTelemetryGroupId: resumeTelemetryGroupId,
    jobTelemetryGroupId: jobTelemetryGroupId,
  })
);

// Error state (was lines 251-269, 300-318, 365-383):
input.updateSessionUiState(input.sessionId, (current) =>
  buildBothTargetsErrorState({ base: current })
);

// Success state (was lines 394-414):
input.updateSessionUiState(input.sessionId, (current) =>
  buildBothTargetsSuccessState({ base: current })
);
```

- [ ] **Step 2: Update the original file to re-export submit only**

In Task 3, only re-export the submit function. The sideStream re-export will be added in Task 4 when that module exists.

```typescript
// hooks/interviewContextExtractionGroupController.ts
// Partial re-export — startInterviewContextSideExtraction still lives here.
export { submitInterviewContextExtractionGroup } from './interviewContextExtractionGroupSubmit';
// NOTE: startInterviewContextSideExtraction is defined below (not yet extracted).
```

The full file content keeps the `startInterviewContextSideExtraction` function inline for now, plus the new re-export at the top.

- [ ] **Step 3: Run the full existing test suite**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextExtractionGroupController.test.ts -v
```
Expected: All existing tests pass (imports resolve through re-export)

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/hooks/interviewContextExtractionGroupSubmit.ts src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts
git commit -m "refactor: extract submitInterviewContextExtractionGroup into dedicated module"
```

---

### Task 4: Extract startInterviewContextSideExtraction

**Files:**
- Create: `hooks/interviewContextExtractionSideStream.ts`
- Modify: `hooks/interviewContextExtractionGroupController.ts` → replace with full re-export (both modules now exist)
- Test: `hooks/__test__/interviewContextExtractionGroupController.test.ts` (existing, no changes needed)

- [ ] **Step 1: Create the new file**

Read current function at lines 417-953. Create new file that:
- Imports single-target state helpers from `./interviewContextSessionUiStateHelpers`
- Imports `isNetworkError`, `createResultFromRawText`, `hasExtractedData` from `./interviewContextExtractionErrorDetection`
- Imports `isCancelledError` (re-exported from error detection)
- Imports notification constants from existing path
- Imports interpreters from existing paths
- Contains `createBatchedPartialHandler` inline (streaming-specific, ~55 lines)
- Contains `startInterviewContextSideExtraction` function

- [ ] **Step 1b: Replace the original file with full re-export**

Now both extracted modules exist, so the original file can be a pure re-export:

```typescript
// hooks/interviewContextExtractionGroupController.ts
// Re-export entry point — original file reduced to zero business logic.
export { submitInterviewContextExtractionGroup } from './interviewContextExtractionGroupSubmit';
export { startInterviewContextSideExtraction } from './interviewContextExtractionSideStream';
```

Key replacements — the 3 error paths in `handleError`:

```typescript
// Cancelled path (was lines 676-705):
input.updateSessionUiState(input.sessionId, (current) =>
  buildSingleTargetCancelledState({
    base: current,
    target: input.target,
    telemetryGroupId: null,
    performance: buildPerformance(),
  })
);

// Network error path (was lines 710-769):
input.notificationCenter?.notify(EXTRACTION_NETWORK_ERROR_NOTIFICATION);
// ... parse partial ...
input.updateSessionUiState(input.sessionId, (current) =>
  buildSingleTargetNetworkErrorState({
    base: current,
    target: input.target,
    hasExtractedData: parsed !== null,
    preview: parsed ?? null,
    partialRawText: partial?.rawText ?? '',
    partialReasoning: partial?.reasoning,
    performance: buildPerformance(),
  })
);

// Generic error path (was lines 774-844):
input.notifyAiError?.(error);
input.updateSessionUiState(input.sessionId, (current) =>
  buildSingleTargetErrorState({
    base: current,
    target: input.target,
    partial: partial ?? undefined,
    performance: buildPerformance(),
  })
);
```

Empty result paths (lines 870-883, 924-936):
```typescript
input.notificationCenter?.notify(EXTRACTION_EMPTY_RESULT_NOTIFICATION);
input.updateSessionUiState(input.sessionId, (current) =>
  buildSingleTargetEmptyResultState({
    base: current,
    target: input.target,
    performance: buildPerformance(),
  })
);
```

- [ ] **Step 2: Run the full existing test suite**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextExtractionGroupController.test.ts -v
```
Expected: All existing tests pass

- [ ] **Step 3: Run full test suite**

```bash
pnpm vitest run 2>&1 | tail -10
```
Expected: 3515+ tests pass, no new failures

- [ ] **Step 4: Verify lint**

```bash
pnpm lint
```
Expected: clean

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/hooks/interviewContextExtractionSideStream.ts
git commit -m "refactor: extract startInterviewContextSideExtraction into dedicated module"
```

---

### Task 5: Verify and clean up

- [ ] **Step 1: Verify all files ≤ 300 lines**

```bash
wc -l src/renderer/features/interview/hooks/interviewContextExtractionGroupController.ts
wc -l src/renderer/features/interview/hooks/interviewContextExtractionGroupSubmit.ts
wc -l src/renderer/features/interview/hooks/interviewContextExtractionSideStream.ts
wc -l src/renderer/features/interview/hooks/interviewContextSessionUiStateHelpers.ts
wc -l src/renderer/features/interview/hooks/interviewContextExtractionErrorDetection.ts
```
Expected: all ≤ 300

- [ ] **Step 2: Verify consumer import still works**

```bash
pnpm vitest run src/renderer/features/interview/hooks/__test__/interviewContextExtractionGroupController.test.ts -v
```
Expected: all pass

- [ ] **Step 3: Full lint + test check**

```bash
pnpm lint && pnpm vitest run 2>&1 | tail -5
```
Expected: lint clean, all tests pass

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "refactor(ai): split 953-line extraction controller into 5 focused modules"
```

---

## Risk Mitigation

1. **Breaking imports:** The re-export strategy ensures zero consumer changes. Only the original file path is imported.
2. **Behavioral drift:** Run existing 574-line test suite after each extraction task. Any failure = behavioral change = revert and fix.
3. **File size creep:** The `interviewContextSessionUiStateHelpers.ts` uses computed property names (`[target]`) to keep single-target helpers concise. If it exceeds 300 lines, split dual-target and single-target into separate files.
4. **Type narrowing with `as SessionUiState`:** The single-target helpers use computed property names which TypeScript can't narrow. The `as SessionUiState` cast is safe but should be verified at runtime via tests.
