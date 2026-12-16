# Feature Skeleton Migration Plan (Phase 2)

Date: 2026-02-20

## Goal

Unify `src/renderer/features/<domain>` to a domain-first skeleton:

- `ui/`
- `container/`
- `hooks/`
- `model/`
- `types/`
- `utils/`
- `text/`
- `services/` (domain-local only)

This phase is path-only refactor: move folders/files and rewrite imports.
No behavior change, no API/props change.

## Current Domain Snapshot

### about
- Current: `ui/`
- Gap: no `container/` (not required if purely presentational)

### auth
- Current: `hooks/`, `types/`, `ui/`
- Gap: no `container/` (acceptable for now)

### interview
- Current: `container/`, `hooks/`, `model/`, `replay/`, `text/`, `ui/`, `utils/`
- Status: `main/` bucket removed in this round ✅

### replay
- Current: `actions/`, `errors/`, `hooks/`, `stream/`, `ui/`, `viewModel/`
- Gap: naming not aligned to target skeleton (`actions/errors/stream/viewModel`)

### settings
- Current: `hooks/`, `types/`, `ui/`, `utils/`
- Gap: no `container/`, `model/`, `text/` yet (can stay incremental)

### stt
- Current: `hooks/`, `types/`, `ui/`
- Gap: no `container/`, `model/`, `utils/` yet (can stay incremental)

## Phase 2 Scope (This Round)

Completed:

- `features/interview/main/*` -> `container/*`, `ui/layout/*`, `model/*`,
  `text/*`

Pending (next rounds):

- replay skeleton alignment (`actions/errors/stream/viewModel` -> target bones)
- settings/stt/auth/about container/model/text incremental completion

## Runtime Reference Check (post-migration)

- `renderer/features/interview/main/*`: `0`

Risk: `Medium` (central screen composition files are involved, but scope is
single domain and path-only).

## File-Level Mapping (completed)

| Source | Target | Reason |
| --- | --- | --- |
| `features/interview/main/bindings/*` | `features/interview/container/bindings/*` | action/view-model wiring belongs to container glue |
| `features/interview/main/layout/*` | `features/interview/ui/layout/*` | shell/panels/dialogs are presentational layout |
| `features/interview/main/model/*` | `features/interview/model/*` | screen model belongs to feature model |
| `features/interview/main/page/*` | `features/interview/container/page/*` | page orchestration and handlers are container glue |
| `features/interview/main/text/*` | `features/interview/text/*` | feature-local text constants |
| `features/interview/main/index.ts` | `features/interview/container/index.ts` | preserve import surface for container glue |

## Migration Order

1. `text` (lowest coupling)
2. `model`
3. `layout`
4. `bindings`
5. `page`
6. rewrite imports + remove `main/`

## Acceptance (this round)

- ✅ `features/interview/main` removed
- ✅ `features/interview` now has `ui/` + `container/`
- ✅ no imports from `renderer/features/interview/main/*`
- ✅ quality gates all green
