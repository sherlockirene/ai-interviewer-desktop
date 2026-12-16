# Split: interviewContextExtractionGroupController (953 lines)

## Problem

`interviewContextExtractionGroupController.ts` is 953 lines with 10+ duplicated UI state update blocks (15+ fields each), mixed error detection, streaming orchestration, and batch submission logic.

## Design

Split into 5 focused files under the same `hooks/` directory, keeping the original file as a pure re-export entry point (no breaking changes).

### File Structure

```
hooks/
  interviewContextExtractionGroupController.ts  → re-export only (~10 lines)
  interviewContextExtractionGroupSubmit.ts      → batch submission (~215 lines)
  interviewContextExtractionSideStream.ts       → single-target streaming (~280 lines)
  interviewContextSessionState.ts               → types + createDraftContext (~191 lines, unchanged)
  interviewContextSessionUiStateHelpers.ts      → state updater helpers (~120 lines, new)
  interviewContextExtractionErrorDetection.ts   → error detection helpers (~60 lines, new)
```

### Dual-Target vs Single-Target State Updates

The `submit` function updates **both** resume and job simultaneously (no conditional), while `startInterviewContextSideExtraction` updates **one** target at a time (conditional on `input.target`). These are fundamentally different patterns.

The state helper file exports two sets of helpers:

1. **Dual-target helpers** (used by Submit):
   - `buildBothTargetsLoadingState(requestId, telemetryGroupIds)`
   - `buildBothTargetsErrorState()`
   - `buildBothTargetsSuccessState()`
   Each returns a `SessionUiState` partial. Called inline: `updateSessionUiState(sid, () => buildBothTargetsLoadingState(...))`.

2. **Single-target helpers** (used by SideStream):
   - `buildSingleTargetState(target, requestId, telemetryGroupId, status)`
   - `buildSingleTargetSuccessState(target, result, ...)`
   - `buildSingleTargetErrorState(target, error, partial?)`
   - `buildSingleTargetCancelledState(target, ...)`
   - `buildSingleTargetEmptyResultState(target, ...)`
   Each returns a `SessionUiState` partial.

### Responsibilities

**interviewContextExtractionGroupSubmit.ts**
- Contains `submitInterviewContextExtractionGroup`
- Pure batch flow: draft → persist → dual extraction → normalize → save → UI update
- Depends on: `interviewContextSessionState`, `interviewContextSessionUiStateHelpers`, extraction domain services

**interviewContextExtractionSideStream.ts**
- Contains `startInterviewContextSideExtraction`
- Single-target streaming lifecycle: start → partial updates → done/error
- Depends on: `interviewContextSessionUiStateHelpers`, `interviewContextExtractionErrorDetection`, batched partial handler

**interviewContextSessionState.ts (unchanged)**
- Existing: `SessionUiState` type, `createDraftContext`
- No new code added (keeps at ~191 lines, well under 300-line guard)

**interviewContextSessionUiStateHelpers.ts (new)**
- All state update helper functions (dual-target + single-target)
- ~120 lines: clean, testable, single responsibility

**interviewContextExtractionErrorDetection.ts (new)**
- `isNetworkError(error)` — checks for network/timeout/retryable codes
- `createResultFromRawText(text)` — wraps raw text into minimal `{ answer, rawText }` shape for interpreters (type differs from canonical `ResumeExtractionResult`)
- `hasExtractedData(interpretedResult)` — checks `extractedInfo` keys length > 0 on the interpreted type (`ResumeInfo`/`JobDescriptionInfo`)
- Uses shared `isCancelledError` from `aiRequestErrors.ts`
- ~60 lines: pure functions, fully testable

**Error state helper design**: Three distinct paths (cancelled, network error with partial parsing, generic error) are handled by separate helpers: `buildSingleTargetCancelledState`, `buildSingleTargetNetworkErrorState` (includes notification + partial parsing), and `buildSingleTargetErrorState` (generic, calls `notifyAiError`). Empty result has its own helper: `buildSingleTargetEmptyResultState` (includes notification call inline or via optional parameter).

**`createBatchedPartialHandler`** lives in `interviewContextExtractionSideStream.ts` alongside the streaming logic (~55 lines).

**interviewContextExtractionGroupController.ts (reduced)**
- Pure re-export: both public functions
- Zero business logic

### Migration Plan (TDD)

1. Write tests for state helpers → implement `interviewContextSessionUiStateHelpers.ts`
2. Write tests for error detection → implement `interviewContextExtractionErrorDetection.ts`
3. Extract `submitInterviewContextExtractionGroup` → replace inline state blocks with helpers → verify existing tests pass
4. Extract `startInterviewContextSideExtraction` → replace inline state blocks with helpers → verify existing tests pass
5. Reduce original file to re-exports → verify lint + tests + build

### Success Criteria

- All existing tests pass (no behavioral change)
- Each file ≤ 300 lines
- `pnpm lint` clean
- No breaking changes to import paths

