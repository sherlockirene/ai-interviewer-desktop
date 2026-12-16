# Technology Stack (Agent Reference)

## Core Platform
- Electron 34+: desktop runtime for system integrations and IPC.
- electron-vite: unified build/dev workflow for main, preload, renderer.
- Node.js runtime: server-side APIs for desktop capabilities.

## Language and Type System
- TypeScript (strict): shared contracts and safe cross-layer interfaces.
- ES Modules: consistent module format across processes.

## UI
- React 19 (functional): renderer UI with hooks-only components.
- react-router-dom 7 + electron-router-dom: simple routing for overlay/settings.
- Zustand: UI-only state, no domain logic.

## Styling
- Tailwind CSS 4: utility-first styling for consistent UI.
- class-variance-authority, clsx, tailwind-merge, tailwindcss-animate: variants and class composition.

## Icons and UI Utilities
- lucide-react: icon set.
- react-split / split.js: optional split panes.

## Testing
- Vitest: unit tests across layers.
- Storybook 9 + @storybook/addon-vitest: UI stories and story tests.
- Playwright (via Vitest browser): story execution in CI.

## Tooling
- pnpm: package manager.
- Biome: formatting and linting.

## Explicit Constraints for Agents
- UI must not call AI/STT/OCR/memory or providers directly.
- UI dependencies must remain within UI layer or IPC adapters.
- AI providers must be swappable via shared interfaces, not duplicated logic.
