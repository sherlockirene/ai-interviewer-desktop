# Pages Hardening Plan (Phase 3)

Date: 2026-02-20

## Goal

Keep `src/renderer/pages/*` as thin route assembly only:

- compose feature container
- no domain branch logic
- no deep side-effects
- no direct deep imports from `application/domain`

## Inventory and Complexity Check

| Page File | Lines | Deep Imports (`application/facade/store`) | Side-Effect Chain | Domain Branch Logic | Risk |
| --- | ---: | --- | --- | --- | --- |
| `src/renderer/pages/MainPage.container.tsx` | 5 | none | none | none | Low |
| `src/renderer/pages/SettingsPage.container.tsx` | 5 | none | none | none | Low |
| `src/renderer/pages/ReplayPage.container.tsx` | 8 | none | none | none | Low |
| `src/renderer/pages/AboutPage.container.tsx` | 5 | none | none | none | Low |

Current state already satisfies thin-page target.

## Line Threshold

- soft threshold: `< 150` lines for pages
- if a page exceeds threshold or introduces business flow logic, move logic to
  `features/<domain>/container/*.container.tsx`

## Planned Changes in This Round

1. ✅ Add `features/about/About.container.tsx` + feature public `index.ts`.
2. ✅ Make `pages/AboutPage.container.tsx` consume feature container.
3. ✅ Harden guardrails:
   - pages can only import `renderer/app/*`, `renderer/features/*`,
     `renderer/shared/*`
   - block relative imports that resolve to `application/*`, `facade/*`,
     `store/*`, or non-whitelist roots.

## Acceptance

- ✅ all pages remain `< 150` lines
- ✅ pages do not import deep runtime internals
- quality gates:
  - `pnpm lint:structure`
  - `pnpm lint`
  - `pnpm typecheck`
  - `CI=1 pnpm test`

Current blocker note:
- `pnpm lint` is blocked by non-renderer file
  `src/lib/logger/__test__/logger.env.test.ts` (`noDelete`),
  which is outside this phase's allowed edit scope.
