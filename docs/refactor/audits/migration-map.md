# Shared UI Migration Map

Date: 2026-02-20

## Round 2 Scope (Completed)

- ✅ `AnswerArea` -> `features/interview/ui/AnswerArea`
- ✅ `QuestionArea` -> `features/interview/ui/QuestionArea`
- ✅ `InterviewOverlay` -> `features/interview/ui/InterviewOverlay`
- ✅ `PendingQuestionPanel` -> `features/interview/ui/PendingQuestionPanel`
- ✅ `QuickControls` -> `features/stt/ui/QuickControls`

## Import Rollback Check

- `renderer/shared/ui/AnswerArea`: `0`
- `renderer/shared/ui/QuestionArea`: `0`
- `renderer/shared/ui/InterviewOverlay`: `0`
- `renderer/shared/ui/PendingQuestionPanel`: `0`
- `renderer/shared/ui/QuickControls`: `0`

## Shared UI Directory Check

Removed from `src/renderer/shared/ui`:

- ✅ `AnswerArea`
- ✅ `QuestionArea`
- ✅ `InterviewOverlay`
- ✅ `PendingQuestionPanel`
- ✅ `QuickControls`

## Legacy Folder Check

- `src/renderer/features/legacy/**`: N/A (directory not present)

## Remaining Migration Items

- `0` (domain UI migration is complete for this scope)

## Phase 1 Follow-up (Settings Page)

- ✅ `shared/ui/features/settings/SettingsPage/**`
  -> `features/settings/ui/SettingsPage/**`
- ✅ `renderer/shared/ui/features/settings/SettingsPage` import refs: `0`
- ✅ `shared/ui/features` removed

## Notes

- This round is path-only refactor: file moves + import rewrites.
- Component naming, props, exports, and runtime behavior were kept stable.
