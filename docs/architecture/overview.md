<!-- Architecture reference for agents -->

# Architecture Notes

## Layers and Responsibilities
- `src/main`: Electron lifecycle, permissions, native integrations.
- `src/preload`: IPC bridge and security boundary for renderer.
- `src/renderer`: React UI, routes, screens, and application layer.
- `src/renderer/application`: controller/service/flow/state/mapping/types for UI orchestration.
- `src/renderer/facade`: IO/IPC adapters used by the application layer.
- `src/lib`: cross-process reusable logic (AI/STT/OCR/audio/logger).
- `src/shared`: shared types and IPC contracts.

## Key Boundaries
- UI consumes `InterviewViewState` only.
- Application layer orchestrates flows and state transitions.
- Facades perform IO/IPC/provider calls only and do not own domain state.

## Integration Timing and Connection Policy
- Real Facades are selected only at renderer application bootstrapping.
- Tests and Storybook use mock Facades.
- Connection topology is fixed: UI → Application → Facade → Preload/Main.

## Integration Anti-Patterns
- UI directly calling IPC or providers.
- Facades returning ViewModel or UI state.
- Application depending on UI modules.
- UI storing domain state.

## Extensions (Application Layer)
- Extensions implement `ExtensionCapability` with optional initialize/execute/dispose.
- Extensions receive `ExtensionContext` with `getViewState()` only.
- Execution uses `ExtensionExecutionInput` with `intent` and optional payload.
- Results are wrapped as `ExtensionExecutionResult` with `ok`/`error` status.
- Registration happens via `InterviewExtensionRegistry` in the application layer.
- Extensions MUST NOT call facades, IPC, or providers directly.

## Extension Regression Checklist
- Core flows (STT/AI/Interview) must pass without extension registration.
- Extension failures must not change `InterviewViewState` or app status.
- Remove or disable extensions should not require code changes outside registry wiring.
- Rollback trigger: any extension-caused test failure or state mutation.

## Structure Checks
- Ensure UI does not depend on Facade/Provider directly.
- Ensure application-layer tests run with mock Facades.

## Directory Map
- `src/renderer/components`: presentational UI components and stories.
- `src/renderer/store`: UI-only state (Zustand).
- `src/resources` / `public`: assets.
- `docs`: project docs.

## Common Commands
- `pnpm dev`: run Electron + Vite.
- `pnpm vitest`: unit tests.
- `pnpm test:storybook`: story tests.
- `pnpm lint`: Biome checks.

## Design Decisions
- Streaming and batch STT coexist; application layer decides strategy.
- AI providers are swappable behind a shared interface.
- Logging uses a unified Logger abstraction.

## Coding Style & Naming Conventions
- Format via Biome: 2-space indent, single quotes, semicolons, 80-char line width.
- React components use PascalCase (`Main.tsx`, `SettingScreen.tsx`).
- Hooks use `useX` naming (`useUserStore.ts`).
- Stories are co-located as `Component.stories.tsx`.
- Prefer TypeScript types/interfaces over `any` unless required.

## File Size Guard Rationale
- Purpose: prevent oversized, multi-responsibility files and enforce early structural discipline.
- Violation definition: adding new logic to a file over 500 lines without a split recommendation.

## Logging System Notes
- The project uses a single unified Logger abstraction as the only logging entry point.
- Logger implementation and interfaces are located under `src/lib/logger/`.
- Pino is an implementation detail and must not be referenced directly by business/UI code.
- When to log: entering/exiting significant process boundaries, state transitions, external capability calls, error paths.
- When not to log: high-frequency normal execution paths, UI rendering/visual updates, trivial state-inferred info.

## UI Design Intent
- The UI should feel calm, mature, and trustworthy for live interviews.
- Visual clarity and restraint are prioritized over visual excitement.
- The interface should resemble native macOS utilities (Raycast, Spotlight, system panels).

## UI Text Localization Examples
- Not allowed: inline conditional strings, string concatenation in JSX.
- Allowed: local constant maps, centralized text objects, explicit props carrying display text.
