# Cleanup Audit

Date: 2026-02-20

## Candidate Scan

### Orphan (heuristic, excluded __test__/__storybooks__)

| Path | Decision | Reason | Risk | Action |
| --- | --- | --- | --- | --- |
| src/renderer/features/interview/ui/layout/mainReplaySidebar.tsx | Keep | Used by `features/interview/ui/layout/index.ts` export and container consumption chain | Low | None |
| src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/providerCardFactory.tsx | Keep | Referenced by provider cards (`AiProviderCard`/`EmbeddingProviderCard`/`SttProviderCard`) | Low | None |
| src/renderer/index.tsx | Keep | Renderer entrypoint | Low | None |

### Transitional

| Path | Decision | Reason | Risk | Action |
| --- | --- | --- | --- | --- |
| src/renderer/features/settings/index.ts re-export of AuthSessionSettingsSection | Remove | Transitional compat from Phase 1, now unnecessary | Low | Removed re-export |
| src/renderer/features/settings/ui/index.ts re-export of AuthSessionSettingsSection | Remove | Transitional compat from Phase 1, now unnecessary | Low | Removed re-export |
| src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayOverlaySection.tsx | Remove | Placeholder transitional implementation not used by runtime | Low | Deleted file |
| src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayOverlaySection.stories.tsx | Remove | Story depended on deleted placeholder only | Low | Deleted file |

### Duplicates

| Group | Decision | Reason | Risk | Action |
| --- | --- | --- | --- | --- |
| `useSettingScreenState.selectors.ts` (`core/selectors` + `core/orchestrator`) | Merge (same domain) | Orchestrator file was one-line wrapper over `buildSettingCoreOrchestration` | Low | Deleted wrapper and imported source directly |
| `InterviewReplayOverlaySection.tsx` (interview/replay) | Partial cleanup | Replay copy was transitional placeholder while interview copy is active runtime implementation | Low | Removed replay placeholder copy |
| `catalogSync/messages/presentation/rules/validateRunner` (provider vs stt) | Keep | Same basename but domain-specific implementations (not functional duplicates) | Medium | None |

## Completed Actions

- Updated runtime import to avoid settings compat export:
  - `src/renderer/features/interview/MainScreen.view.tsx`
- Removed transitional exports:
  - `src/renderer/features/settings/index.ts`
  - `src/renderer/features/settings/ui/index.ts`
- Removed replay transitional placeholder + dependent story:
  - `src/renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayOverlaySection.tsx`
  - `src/renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayOverlaySection.stories.tsx`
- Merged same-domain duplicate wrapper:
  - removed `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.selectors.ts`
  - `useSettingScreenState.core.ts` now imports `buildSettingCoreOrchestration` directly

## Transitional Whitelist (remaining)

- `src/renderer/features/settings/ui/SettingsPage/sections/__examples__/dummy/index.ts`
  - Purpose: template-only onboarding sample, excluded from production section render.


## Orphan Round-2 Candidates

- Script: `scripts/audit-orphans.mjs`
- Command: `node scripts/audit-orphans.mjs`
- Note: index-only barrels under application domain are architecture entry chains, default keep unless targeted refactor is approved.


### A) Wrapper-like files only referenced by index.ts

| Path | Reason | Suggested Action |
| --- | --- | --- |
| src/renderer/application/domain/coordinator/core/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/coordinator/effects/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/coordinator/handlers/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/coordinator/state/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/commands/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/core/ai/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/core/facade/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/core/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/crud/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/crud/read/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/crud/shared/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/crud/write/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/application/domain/replay/queries/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/dev/smoke/pages/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/hooks/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/model/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/settings/SettingsActions.tsx | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/settings/SettingsHeader.tsx | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/settings/SettingsSummary.tsx | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/settings/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/auth/ui/AuthSessionPanel/text/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/interview/container/bindings/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/interview/container/page/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/interview/model/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/interview/ui/layout/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |
| src/renderer/features/settings/ui/index.ts | only imported by index.ts and file looks like forwarding wrapper | inspect |

### B) Transitional keyword hits

| Path | Reason | Suggested Action |
| --- | --- | --- |
| src/renderer/features/settings/ui/SettingsPage/sections/__examples__/dummy/index.ts | keyword match | inspect |

### C) Duplicate basename top list

| Path | Reason | Suggested Action |
| --- | --- | --- |
| index.ts | duplicate basename x59 | inspect |
| useSettingScreenState.helpers.ts | duplicate basename x2 | inspect |
| catalogSync.ts | duplicate basename x2 | inspect |
| messages.ts | duplicate basename x2 | inspect |
| presentation.ts | duplicate basename x2 | inspect |
| rules.ts | duplicate basename x2 | inspect |
| validateRunner.ts | duplicate basename x2 | inspect |

### Round-2 Review Decisions

| Path/Group | Decision | Reason | Risk |
| --- | --- | --- | --- |
| `src/renderer/application/domain/**/index.ts` chain wrappers | keep | Domain API barrels and layering boundary, not safe for this cleanup batch | Med |
| `src/renderer/features/settings/ui/index.ts` wrapper | keep | Public feature UI barrel still used by `features/settings/index.ts` | Low |
| `src/renderer/features/auth/ui/AuthSessionPanel/settings/*` | keep | Presentation components; script marked by heuristic only | Low |
| `src/renderer/features/settings/ui/SettingsPage/sections/__examples__/dummy/index.ts` | keep | Intentional template sample, now blocked from production imports by guardrails | Low |
| duplicate basenames `catalogSync/messages/presentation/rules/validateRunner` | keep | Provider/STT parallel modules are domain-specific, non-duplicate behavior | Med |

### Round-2 Processed in Commit C

| Path | Decision | Reason | Risk | Action |
| --- | --- | --- | --- | --- |
| `src/renderer/features/interview/container/bindings/index.ts` | Delete | Index-only forwarding wrapper, no direct consumers | Low | Removed and flattened exports in `container/index.ts` |
| `src/renderer/features/interview/container/page/index.ts` | Delete | Index-only forwarding wrapper, no direct consumers | Low | Removed and flattened exports in `container/index.ts` |
| `src/renderer/features/interview/model/index.ts` | Delete | Index-only forwarding wrapper, no direct consumers | Low | Removed and flattened exports in `container/index.ts` |
| `src/renderer/features/interview/ui/layout/index.ts` | Delete | Index-only forwarding wrapper, no direct consumers | Low | Removed and flattened exports in `container/index.ts` |

## 本轮执行记录（A/B/C）

| Commit | Summary | Acceptance | Gap |
| --- | --- | --- | --- |
| A (`8cac499`) | 增加 `__examples__` 生产引用守门并完成 settings 自查 | `lint:structure/typecheck/test` 通过；`lint` 受仓外既有问题阻断 | 0 |
| B (`19744e6`) | 新增 `scripts/audit-orphans.mjs`，补充 Round-2 候选清单 | `lint:structure/typecheck/test` 通过；`lint` 受仓外既有问题阻断 | 0 |
| C (current) | 删除 4 个低风险 wrapper 并扁平 interview container 导出 | 本 commit 提交前复跑四项质量门与关键 `rg` 检查 | 0 |
