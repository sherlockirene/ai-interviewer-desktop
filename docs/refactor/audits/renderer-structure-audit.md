# Renderer Structure Audit Report

Date: 2026-02-20

## Critical Smoke Guardrails

- Added renderer critical smoke suite:
  `src/renderer/dev/smoke/__test__/rendererCriticalPaths.smoke.test.tsx`
- Covered paths:
  - app main/interview entry render
  - settings provider/behavior/validation render path
  - STT start/stop quick control flow
  - commit window action trigger flow
  - replay list/detail render path
- This suite runs under default `CI=1 pnpm test`.

## Settings Section Spec Template

- Added section-spec contract:
  `src/renderer/features/settings/model/SettingsSectionSpec.ts`
- `SettingsPageSections` now renders by `spec[]`:
  `src/renderer/features/settings/ui/SettingsPage/SettingsPageSections.tsx`
- Section public entries (modular plug-in style):
  - `sections/provider/index.ts`
  - `sections/behavior/index.ts`
  - `sections/knowledge-base/index.ts`
  - `sections/prompt/index.ts`
  - `sections/ui-control/index.ts`
- Added dummy spec sample (not in production render):
  `sections/__examples__/dummy/index.ts`

## Phase 4 Commit Timeline

1. Commit A: `this commit`
   - Hardened boundary guardrails:
     - blocked `application -> features`
     - blocked `application -> shared/ui`
   - Kept and strengthened directional guardrails:
     - blocked `shared -> features`
     - blocked `features -> pages`
   - Added lightweight feature naming checks:
     - `container/*.container.tsx`
     - `types/*.types.ts`
     - `hooks/useX.ts`
     - `ui/PascalCase.tsx` (with explicit allowlist for current legacy names)

## Phase 3 Commit Timeline

1. Commit A: `bbd036f`
   - Added pages hardening audit and threshold plan.
2. Commit B: `a39f5b8`
   - Added about feature container entry and thinned page assembly usage.
3. Commit C: `this commit`
   - Hardened pages import guardrails to block relative-path bypass.

## Phase 2 Commit Timeline

1. Commit A: `12687ab`
   - Added domain skeleton migration mapping document.
2. Commit B: `24056db`
   - Removed `features/interview/main` and moved files to
     `container/ui/layout/model/text`.
3. Commit C: `this commit`
   - Sealed guardrails/docs to forbid `features/*/main` rollback.

## Phase 1 Follow-up Commit

1. Commit D: `this commit`
   - Moved `shared/ui/features/settings/SettingsPage` to
     `features/settings/ui/SettingsPage`.
   - Sealed guardrails to forbid `shared/ui/features` and rollback imports.

## Round 2 Commit Timeline

1. Commit A: `c1af78a`
   - Refreshed remaining shared-ui migration stats for Round 2.
2. Commit B: `770ab5f`
   - Moved remaining domain UI from `shared/ui` to feature domains.
3. Commit C: `this commit`
   - Sealed guardrails and documentation to forbid rollback into `shared/ui`.

## Round 2 Migration Result

Completed migrations:

- `shared/ui/AnswerArea/**` -> `features/interview/ui/AnswerArea/**`
- `shared/ui/QuestionArea/**` -> `features/interview/ui/QuestionArea/**`
- `shared/ui/InterviewOverlay/**` -> `features/interview/ui/InterviewOverlay/**`
- `shared/ui/PendingQuestionPanel/**` -> `features/interview/ui/PendingQuestionPanel/**`
- `shared/ui/QuickControls/**` -> `features/stt/ui/QuickControls/**`

Rollback import checks (all expected zero):

- `renderer/shared/ui/AnswerArea`
- `renderer/shared/ui/QuestionArea`
- `renderer/shared/ui/InterviewOverlay`
- `renderer/shared/ui/PendingQuestionPanel`
- `renderer/shared/ui/QuickControls`
- `renderer/shared/ui/features/settings/SettingsPage`

## Enforcement State

- Forbidden roots remain removed: `screens`, `components`, `services`, `lib`.
- Legacy transitional paths remain removed: `features/legacy`, `shared/ui_legacy`.
- Dependency direction remains enforced:
  - `shared -> features` forbidden
  - `features -> pages` forbidden
  - `pages` limited to `app/features/shared`
- Sealed domain-ui rollback block active for:
  - `AnswerArea`
  - `QuestionArea`
  - `InterviewOverlay`
  - `PendingQuestionPanel`
  - `QuickControls`
  - `InterviewReplay`
  - `AuthSessionPanel`

## Gap List

- `0`

Phase 2 remaining (next rounds):

- align replay folder names to skeleton (`actions/errors/stream/viewModel`)
- incremental skeleton completion for `settings/stt/auth/about`

Phase 3 status:

- pages remain thin (`< 150` lines)
- pages import boundary hardened to app/features/shared only
- lint gate blocker outside renderer/docs scope:
  - `src/lib/logger/__test__/logger.env.test.ts` (`noDelete`)

## Required Gates

- `pnpm lint:structure`
- `pnpm lint`
- `pnpm typecheck`
- `CI=1 pnpm test`
