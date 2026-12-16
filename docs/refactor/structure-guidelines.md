# Structure Guidelines

Updated: 2026-02-20

## Renderer Root Policy

`src/renderer` top-level whitelist:

- `app`
- `pages`
- `features`
- `shared`
- `application`
- `facade`
- `store`
- `i18n`
- `dev`
- `__test__`

Forbidden roots/nested paths:

- `src/renderer/screens/**`
- `src/renderer/components/**`
- `src/renderer/services/**`
- `src/renderer/lib/**`
- `src/renderer/features/legacy/**`
- `src/renderer/features/*/main/**`
- `src/renderer/shared/ui_legacy/**`
- `src/renderer/shared/ui/features/**`

## Final UI Ownership Rule

- Business-semantic UI must live in `src/renderer/features/<domain>/ui/**`.
- `src/renderer/shared/ui/**` is primitives-only.
- `shared/ui` must not host domain-level view modules.

Forbidden under `src/renderer/shared/ui`:

- `AnswerArea`
- `QuestionArea`
- `InterviewOverlay`
- `PendingQuestionPanel`
- `QuickControls`
- `InterviewReplay`
- `AuthSessionPanel`

Allowed primitive directories under `shared/ui`:

- `Modal`
- `HeaderBar`
- `StatusBar`
- `NotificationHost`
- `ProviderKeyInputList`
- `UIControlPanel`
- `StorybookExamples`
- `BehaviorToggles`
- `AboutDiagnosticsPage`
- `shared`

## Dependency Direction

- `application/*` must not import `features/*`.
- `application/*` must not import `shared/ui/*`.
  - `application/*` may import `shared/utils/*` and `shared/types/*`.
- `shared/*` must not import `features/*`.
- `features/*` must not import `pages/*`.
- `features/*` must not re-introduce `main/` bucket under domain root.
- `app/*`, `pages/*`, `application/*`, and `shared/*` must import feature
  modules via `renderer/features/<domain>` public entry only.
  - forbidden deep imports:
    `renderer/features/<domain>/(ui|hooks|model|utils)/*`
- `pages/*` can import only `renderer/app/*`, `renderer/features/*`,
  and `renderer/shared/*`.
- `pages/*` remains composition-only.
- `pages/*` must not import `renderer/application/*`, `renderer/facade/*`,
  `renderer/store/*` directly (including relative-path bypass).

## Feature Skeleton

`features/<domain>` uses unified intent-first names (as needed):

- `ui/`, `container/`, `hooks/`, `model/`, `types/`, `utils/`, `text/`,
  `services/` (domain-local only)
- Avoid generic root buckets like `main/`.

## Naming Guardrails (Lightweight)

Scoped to `features/*` to avoid false positives during incremental cleanup:

- `container/*` React files use `*.container.tsx`.
- `types/*` TS files use `*.types.ts` (`index.ts` allowed).
- hook entry files use `useX.ts` naming.
- `ui/*` React files use PascalCase (`PascalCase.tsx`), except temporary
  allowlist entries tracked in guardrails.
- view files use `*.view.tsx` with PascalCase prefix.

## Pages Hardening

- `pages/*` should stay under `150` lines.
- Heavy page logic (effects, domain branching) must be moved into
  `features/<domain>/container/*`.

## Import Guardrails

Renderer source imports must not contain:

- `/screens/`, `/components/`, `/services/`, `/lib/`, `/legacy/`, `/ui_legacy/`
- `renderer/shared/ui/AnswerArea`
- `renderer/shared/ui/QuestionArea`
- `renderer/shared/ui/InterviewOverlay`
- `renderer/shared/ui/PendingQuestionPanel`
- `renderer/shared/ui/QuickControls`
- `renderer/shared/ui/InterviewReplay`
- `renderer/shared/ui/AuthSessionPanel`
- `renderer/shared/ui/features/settings/SettingsPage`
- `renderer/features/*/main/*`

## Quality Gates

- `pnpm lint:structure`
- `pnpm lint`
- `pnpm typecheck`
- `CI=1 pnpm test`

All gates must pass before merge.

## Settings Persist Guardrail

- `src/renderer/store/settings/useSettingsStore.ts` 的 `partialize` 结果不得包含
  敏感字段名：
  - `ApiKey`
  - `Secret`
  - `Token`
  - `Authorization`
  - `Credential`
- BYOK 相关仅允许持久化非敏感引用字段（如 profileId、selectedKeyId）。
