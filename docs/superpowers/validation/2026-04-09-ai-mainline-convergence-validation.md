# AI Mainline Convergence Validation (2026-04-09)

## Scope
- Unified request mainline for `qa/extraction`
- Replay legacy AI path decommission (runtime path removed)
- Provider capability resolved from settings snapshot
- Extraction stream lifecycle + token telemetry wiring

## Verification Commands
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer lint`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer lint:structure`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer test --run src/renderer/application/domain/__test__/InterviewReplayService.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.test.ts scripts/__test__/check-no-legacy-ai-paths.test.ts src/renderer/application/flows/ai/__test__/executeExtractionRequest.test.ts`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer test --run src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts`

## Results
- typecheck: PASS
- lint: PASS
- lint:structure: PASS
- targeted tests: PASS

## Decommission Evidence
- Removed runtime legacy replay modules:
  - `src/renderer/application/domain/replay/core/ai/replayAiOrchestrator.ts`
  - `src/renderer/application/domain/replay/core/ai/replayAiBridge.ts`
- Removed legacy replay service entrypoint:
  - `InterviewReplayService` legacy answer entrypoint
- Added guardrails to block legacy reintroduction:
  - `legacy-ai-path:replay-legacy-orchestrator`
  - `legacy-ai-path:replay-service-generate-answer`

## Notes
- Replay cancel path remains supported via `aiFacade.cancelGenerateAnswer` scoped by card request meta.
- `qa/extraction` now share consistent request metadata and telemetry lifecycle semantics.

## Redundancy Cleanup (Follow-up)
- Added shared factory:
  - `src/renderer/application/runtime/factories/createGenerateAnswerUseCase.ts`
- Replaced duplicated wiring:
  - `src/renderer/application/domain/coordinator/core/coordinatorOrchestration.ts`
  - `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- Removed dead constructor dependencies from use case:
  - `notifier` / `promptBuilder`
- Removed dead error type:
  - `AiRequestRejectedError`
- Improved replay error observability:
  - `src/renderer/features/replay/actions/replayOverlayActions.ts`
  - card-creation failure and usecase-unavailable now emit structured logger events.
- Replaced replay request card repository stub with runtime adapter:
  - `src/renderer/application/domain/replay/core/read/ReplayInterviewCardRepository.ts`
  - `src/renderer/features/replay/hooks/useInterviewReplayState.ts`
- Added replay repository unit test:
  - `src/renderer/application/domain/replay/core/read/__test__/ReplayInterviewCardRepository.test.ts`
- Added admission control for QA/replay requests:
  - `src/renderer/application/ai/GenerateAnswerUseCase.ts`
  - source-scoped concurrency slot acquire/release with rejection reason `max_concurrency_exceeded`.
- Runtime default max concurrent requests:
  - `src/renderer/application/runtime/factories/createGenerateAnswerUseCase.ts`
  - default value set to `4` (can be overridden by `ConfigPort` implementation in tests/runtime).
- Guardrail allowlist de-staled:
  - `scripts/check-no-legacy-ai-paths.ts`
  - removed deleted file path `replayAiOrchestrator.ts` from allowlist.

### Follow-up Verification Commands
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer test --run src/renderer/application/ai/__tests__/GenerateAnswerUseCase.test.ts src/renderer/application/ai/__tests__/GenerateAnswerUseCase.architecture.test.ts src/renderer/__test__/ai-concurrency-scenarios.test.ts src/renderer/features/replay/actions/__test__/replayOverlayActions.test.ts src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx scripts/__test__/check-no-legacy-ai-paths.test.ts`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer typecheck`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer lint`
- `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer lint:structure`
