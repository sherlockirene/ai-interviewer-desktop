# Guard Rules

## Structure and Boundaries
- MUST keep `main` / `preload` / `renderer` separation.
- MUST NOT move files across `main`, `preload`, and `renderer`.
- MUST NOT change project structure unless explicitly requested.
- SHOULD extend existing modules before creating new ones.
- Changes in `src/preload/`, `src/main/`, `src/lib/memory/` MUST be minimal and well-tested.

## Tooling and Build
- MUST use `pnpm`.
- MUST edit `src/renderer/globals.css`; MUST NOT edit `output.tailwind.css` directly.
- MUST use Python 3.11 for native builds; MUST NOT use Python 3.12.

## Code Style
- MUST follow Biome formatting: 2-space indent, single quotes, semicolons, 80-char line width.
- MUST use TypeScript; MUST NOT add JavaScript unless requested.
- MUST use named exports.
- React components MUST be functional and PascalCase; hooks MUST be `useX`.
- MUST use explicit prop interfaces; one component per file.
- SHOULD avoid `any` unless required.
- MUST `for...of` instead of `forEach`.

## Documentation
- MUST add concise comments for public APIs and core business logic.
- MUST add a brief file-level comment for new files.

## File Size Guard (TS/TSX)
- If >300 lines, MUST flag “split evaluation zone” and state split decision.
- If >500 lines, MUST recommend split unless pure types, auto-generated, or explicitly temporary/experimental.
- If file contains >=2 responsibilities (flow control, state, IO/IPC, error handling, local utilities), MUST recommend split.
- Split recommendation MUST include boundaries, file structure, and public entry point.
- MUST NOT add new logic to >500-line files without split recommendation.
- Split warning MUST be a section titled “File Size and Split Recommendation”.

## Testing
- MUST place unit tests in sibling `__test__` folders.
- UI components MUST have Storybook stories in sibling `__storybooks__`.
- Features/modules MUST include unit tests with expected inputs/outputs/observable behavior.
- Tests MUST be deterministic and MUST mock external services.

## TDD Mandatory Gate (Hard Rule)
- ALL feature development and module refactors MUST follow strict TDD:
  1) write/adjust tests first,
  2) run tests and confirm failing assertions (red),
  3) implement minimum code to pass (green),
  4) refactor with tests kept green.
- MUST NOT implement business logic before corresponding failing tests exist.
- MUST update or add regression tests for every bug fix before code fix.
- If a change cannot be proven by automated tests, the task is incomplete.
- PR/task notes MUST include the red->green test evidence for the touched scope.

## Storybook Acceptance and Experiment Isolation

- Changes to production visual acceptance stories, Docs, harnesses, fixtures,
  or `.storybook-acceptance` MUST first read and follow
  `src/renderer/app/__storybooks__/AGENTS.md`.
- `Full Application` is the protected full-app visual acceptance entry. It MUST
  render the production `AppRoot` and route tree with deterministic in-memory
  fixtures; do not replace it with a visual mock or prototype.
- The acceptance Storybook MUST use `.storybook-acceptance` and load only
  the explicitly registered Full Application capability stories and Docs.
  Do not add experiment stories,
  preview decorators, or prototype imports to this config or its preview.
- New visual explorations MUST live under
  `src/renderer/experimentalStories/` and run through
  `pnpm storybook:experiments`. Keep experiment CSS scoped; do not import or
  edit global Storybook styles as part of an unapproved visual exploration.
- Storybook scripts bind to localhost by default. For an approved LAN review,
  bind to the exact LAN interface IP; do not use `0.0.0.0`, which makes the
  Storybook Vite middleware allow arbitrary Host headers.
- Experimental modules MUST NOT be imported by production renderer code.
  `pnpm lint:storybook-boundaries` is the automated gate and is part of
  `pnpm lint:structure`; fix a boundary failure before handoff.
- Verify the acceptance entry separately with
  `pnpm storybook:acceptance` or `pnpm storybook:acceptance:build`. Only after a
  visual direction is approved should its styles move into production
  components, then re-check Full Application in both themes.

## Logging
- MUST use Logger from `src/lib/logger`; MUST NOT use console or Pino directly.
- MUST NOT log sensitive data (audio, full transcripts/OCR, raw input, secrets).
- `debug` logs MUST be dev-only; prod logs MUST be `info`/`warn`/`error` only.
- SHOULD log process boundaries, state transitions, external calls, and error paths.
- MUST NOT log high-frequency UI rendering details.

## Application / Facade / UI
- UI MUST only consume `InterviewViewState`; MUST NOT access controllers/flows/internal state.
- UI MUST NOT call AI/STT/OCR/memory logic or providers directly.
- UI MUST be presentation-only and render from ViewState + callbacks.
- Facades MUST only perform IO/IPC/provider calls and MUST NOT return/mutate domain state.
- UI MUST NOT store domain state.

## UI Constraints
- UI MUST follow Raycast/native macOS utility style.
- MUST use dark neutral palette; MUST NOT use pure black/white.
- MUST keep borders low-contrast and shadows minimal; SHOULD use subtle blur/translucency.
- MUST use at most one accent color, only for primary actions or small status indicators.
- MUST avoid gradients, large rounded cards, heavy shadows, chat/dash layouts, decorative animations.
- Layout MUST be vertically stacked and stable; MUST NOT introduce layout shifts.
- Buttons MUST resemble macOS utility controls; hover/focus MUST be subtle.
- Text MUST be selectable/copyable.
- Code blocks MUST be visually distinct, use darker backgrounds, and include copy buttons.
- UI hierarchy MUST prioritize summary, key points, explanation, metadata/status.
- UI states MUST include Idle, Capturing, FinalizedQuestion, AwaitingAI, Generated, Error with clear feedback.
- UI MUST support always-on-top, adjustable transparency, hide/show toggles, and hotkeys.
- UI MUST NOT block core conferencing content.
- If ambiguous, MUST choose the option closest to native macOS utility behavior.

## Localization Readiness
- UI text MUST be constants/maps/props; MUST NOT inline literal strings in JSX or conditionals.
- MUST NOT concatenate strings in JSX.

## Dependency Boundaries
- UI MUST NOT import non-UI frameworks (LangChain, vector stores, AI SDKs).
- Dependencies MUST come from UI layer, renderer utilities, or IPC adapters/hooks.

## AI Provider Rules
- AI access MUST go through shared, parameterized interface.
- Provider switching MUST be configuration/parameters, not duplicated implementations.

## Extensions
- Extensions MUST be optional and MUST NOT affect core STT/AI/Interview flows.
- Extension failures MUST NOT block the app.
- Extensions MUST NOT mutate application state or call facades.
- Extensions MAY read state only via ExtensionContext.
- Extensions MUST be invoked only from ApplicationService/Coordinator, never UI.

## Commit/PR
- Commits MUST be short and descriptive (often Chinese).
- PRs MUST include summary, testing notes, and screenshots for UI changes.
