# RAG Embedding 维度隔离 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Isolate Qdrant collections per embedding provider+model to prevent dimension mismatch when users switch providers, while preserving all existing user data.

**Architecture:** Each embedding provider gets its own Qdrant collection (`ai-interviewer-memory-{providerId}[-{modelSlug}]`). `KnowledgeBaseConfig` gains `embeddingProviderId` and `embeddingModel` fields to track provenance. The settings UI shows compatibility prompts and disables mismatched knowledge bases.

**Tech Stack:** TypeScript, Vitest, React, Zustand (settings store), Qdrant, LangChain

**Spec:** `docs/superpowers/specs/2026-05-27-rag-dimension-isolation-design.md`

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `src/lib/memory/knowledgeBase.ts` | Modify | Add `embeddingProviderId` and `embeddingModel` to `KnowledgeBaseConfig` |
| `src/renderer/application/runtime/factories/createVectorStore.ts` | Modify | Add `resolveCollectionName`, `sanitizeSegment`, `slugify`; make `collectionName` required |
| `src/renderer/application/runtime/factories/createEmbeddingProvider.ts` | Modify | Add `providerId` and `model` to `EmbeddingProviderResolution.available` |
| `src/renderer/application/runtime/bootstrap/memoryRuntime.ts` | Modify | Derive collection name from resolution, pass to `createVectorStore` |
| `src/renderer/application/runtime/bootstrap/interviewRuntime.ts` | Modify | Filter knowledge bases by provider+model compatibility |
| `src/renderer/application/domain/memory/MemoryWriteService.ts` | Modify | Add `onWriteSuccess` callback to record provider info after writes |
| `src/renderer/application/runtime/bootstrap/memoryWriteRuntime.ts` | Modify | Wire `onWriteSuccess` callback that records provider info to settings store |
| `src/renderer/application/domain/replay/core/facade/replayMemoryExportService.ts` | Modify | No code changes needed — `onWriteSuccess` fires automatically via `MemoryWriteService` |
| `src/renderer/features/settings/utils/settingsKnowledgeBaseHandlers.ts` | Modify | Pass provider info to `onWriteSuccess` for file imports |
| `src/locales/en/settings.json` | Modify | Add i18n keys for dimension isolation UI |
| `src/locales/zh-CN/settings.json` | Modify | Add i18n keys for dimension isolation UI |
| `src/renderer/features/settings/ui/SettingsPage/text/commonSectionText.ts` | Modify | Add text keys for embedding column, legacy label, mismatch tooltip |
| `src/renderer/features/settings/ui/SettingsPage/sections/common/ui/SettingsKnowledgeBaseSection.tsx` | Modify | Add embedding model column, disabled state for mismatched KBs |
| `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/EmbeddingProviderSection.tsx` | Modify | Add inline compatibility prompt on provider switch |

---

### Task 1: Add `embeddingProviderId` and `embeddingModel` to `KnowledgeBaseConfig`

**Files:**
- Modify: `src/lib/memory/knowledgeBase.ts`
- Test: `src/lib/memory/__test__/knowledgeBase.test.ts` (create if not exists)

- [ ] **Step 1: Write the failing test**

```typescript
// src/lib/memory/__test__/knowledgeBase.test.ts
import { describe, expect, it } from 'vitest';
import { createInterviewKnowledgeBase } from '../knowledgeBase';
import type { KnowledgeBaseConfig } from '../knowledgeBase';

describe('KnowledgeBaseConfig', () => {
  it('supports embeddingProviderId and embeddingModel fields', () => {
    // This test verifies the type accepts the new fields.
    // Before the type change, this will fail to compile because the fields don't exist.
    const kb: KnowledgeBaseConfig = {
      ...createInterviewKnowledgeBase(),
      embeddingProviderId: 'openai',
      embeddingModel: 'text-embedding-3-small',
    };
    expect(kb.embeddingProviderId).toBe('openai');
    expect(kb.embeddingModel).toBe('text-embedding-3-small');
  });

  it('createInterviewKnowledgeBase has undefined embedding fields by default', () => {
    const kb = createInterviewKnowledgeBase();
    expect(kb.embeddingProviderId).toBeUndefined();
    expect(kb.embeddingModel).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/lib/memory/__test__/knowledgeBase.test.ts`
Expected: FAIL (TypeScript compile error — `embeddingProviderId` does not exist on `KnowledgeBaseConfig`)

- [ ] **Step 3: Add fields to `KnowledgeBaseConfig` type**

In `src/lib/memory/knowledgeBase.ts`, add two optional fields to `KnowledgeBaseConfig`:

```typescript
export type KnowledgeBaseConfig = {
  id: string;
  name: string;
  description?: string;
  source: KnowledgeBaseSource;
  searchEnabled: boolean;
  embeddingProviderId?: string;  // NEW
  embeddingModel?: string;       // NEW
  createdAt: number;
  updatedAt: number;
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/lib/memory/__test__/knowledgeBase.test.ts`
Expected: PASS

- [ ] **Step 5: Run typecheck**

Run: `pnpm typecheck`
Expected: No errors (optional fields are backward-compatible)

- [ ] **Step 6: Commit**

```bash
git add src/lib/memory/knowledgeBase.ts src/lib/memory/__test__/knowledgeBase.test.ts
git commit -m "feat(memory): add embeddingProviderId and embeddingModel to KnowledgeBaseConfig"
```

---

### Task 2: Add `resolveCollectionName` utility to `createVectorStore.ts`

**Files:**
- Modify: `src/renderer/application/runtime/factories/createVectorStore.ts`
- Test: `src/renderer/application/runtime/__test__/createVectorStore.test.ts`

- [ ] **Step 1: Write failing tests for `resolveCollectionName`**

Add to `src/renderer/application/runtime/__test__/createVectorStore.test.ts`:

```typescript
import { resolveCollectionName } from '../factories/createVectorStore';

describe('resolveCollectionName', () => {
  it('generates collection name with provider only', () => {
    expect(resolveCollectionName('openai')).toBe('ai-interviewer-memory-openai');
  });

  it('generates collection name with provider and model', () => {
    expect(resolveCollectionName('ollama', 'nomic-embed-text')).toBe(
      'ai-interviewer-memory-ollama-nomic-embed-text'
    );
  });

  it('generates collection name with provider only when model is empty', () => {
    expect(resolveCollectionName('openai', '')).toBe('ai-interviewer-memory-openai');
    expect(resolveCollectionName('openai', undefined)).toBe('ai-interviewer-memory-openai');
  });

  it('slugifies model with special characters', () => {
    expect(resolveCollectionName('ollama', 'Nomic Embed Text v1.5')).toBe(
      'ai-interviewer-memory-ollama-nomic-embed-text-v1-5'
    );
  });

  it('handles provider with uppercase characters', () => {
    expect(resolveCollectionName('OpenAI')).toBe('ai-interviewer-memory-openai');
  });

  it('handles provider with spaces', () => {
    expect(resolveCollectionName('my provider')).toBe('ai-interviewer-memory-my-provider');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/createVectorStore.test.ts`
Expected: FAIL (`resolveCollectionName` not exported)

- [ ] **Step 3: Implement `resolveCollectionName` and helpers**

In `src/renderer/application/runtime/factories/createVectorStore.ts`, add above `createVectorStore`:

```typescript
const sanitizeSegment = (input: string): string =>
  input.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').slice(0, 50);

const slugify = (input: string): string =>
  input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export const resolveCollectionName = (
  providerId: string,
  model?: string,
): string => {
  const base = 'ai-interviewer-memory';
  const safeProvider = sanitizeSegment(providerId);
  if (!model?.trim()) return `${base}-${safeProvider}`;
  const slug = slugify(model.trim());
  return `${base}-${safeProvider}-${slug}`;
};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/createVectorStore.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/application/runtime/factories/createVectorStore.ts src/renderer/application/runtime/__test__/createVectorStore.test.ts
git commit -m "feat(vectorstore): add resolveCollectionName with provider isolation"
```

---

### Task 3: Make `collectionName` required in `createVectorStore`

> **Note:** Tasks 3, 4, and 5 form an atomic unit — each breaks typecheck independently. Execute all three before committing, or commit Tasks 3+4+5 together as a single commit to keep the repo green.

**Files:**
- Modify: `src/renderer/application/runtime/factories/createVectorStore.ts`
- Test: `src/renderer/application/runtime/__test__/createVectorStore.test.ts`

- [ ] **Step 1: Update existing tests to pass `collectionName`**

In `src/renderer/application/runtime/__test__/createVectorStore.test.ts`, update all `createVectorStore` calls to include a collection name:

```typescript
// Before:
const store = createVectorStore(createEmbeddingProvider());
// After:
const store = createVectorStore(createEmbeddingProvider(), 'test-collection');

// Before:
const store = createVectorStore(createEmbeddingProvider(), logger);
// After:
const store = createVectorStore(createEmbeddingProvider(), 'test-collection', logger);
```

Also add a test that verifies the collection name is passed to Qdrant:

```typescript
it('passes collectionName to QdrantVectorStore.fromExistingCollection', async () => {
  vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
    similaritySearchVectorWithScore: vi.fn(async () => []),
    similaritySearch: vi.fn(async () => []),
    addDocuments: vi.fn(),
  } as never);

  const store = createVectorStore(createEmbeddingProvider(), 'my-custom-collection');
  await store.similaritySearch('query', 2);

  expect(QdrantVectorStore.fromExistingCollection).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ collectionName: 'my-custom-collection' }),
  );
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/createVectorStore.test.ts`
Expected: FAIL (signature mismatch — `collectionName` not yet a parameter)

- [ ] **Step 3: Update `createVectorStore` signature**

In `src/renderer/application/runtime/factories/createVectorStore.ts`:

1. Remove `DEFAULT_COLLECTION` constant
2. Remove `VITE_QDRANT_COLLECTION` / `QDRANT_COLLECTION` env var reads from `resolveQdrantConfig`
3. Change `resolveQdrantConfig` to `resolveQdrantUrl` (only returns URL string)
4. Update `createVectorStore` to accept `collectionName` as required second parameter:

```typescript
export const createVectorStore = (
  embeddingProvider: EmbeddingProvider,
  collectionName: string,
  logger?: Logger,
): LangChainVectorStore => {
  const url = resolveQdrantUrl();
  // ... rest uses collectionName parameter
};

export const resolveQdrantUrl = (): string => {
  return readEnv('VITE_QDRANT_URL', 'QDRANT_URL') ?? DEFAULT_QDRANT_URL;
};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/createVectorStore.test.ts`
Expected: PASS

- [ ] **Step 5: Run typecheck**

Run: `pnpm typecheck`
Expected: Compile errors in `memoryRuntime.ts` (expected — will fix in Task 5)

- [ ] **Step 6: Commit**

```bash
git add src/renderer/application/runtime/factories/createVectorStore.ts src/renderer/application/runtime/__test__/createVectorStore.test.ts
git commit -m "refactor(vectorstore): make collectionName required, remove env var override"
```

---

### Task 4: Add `providerId` and `model` to `EmbeddingProviderResolution`

**Files:**
- Modify: `src/renderer/application/runtime/factories/createEmbeddingProvider.ts`
- Test: `src/renderer/application/runtime/__test__/createEmbeddingProvider.test.ts` (create if not exists)

- [ ] **Step 1: Write failing tests**

```typescript
// src/renderer/application/runtime/__test__/createEmbeddingProvider.test.ts
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: {
    getState: vi.fn(() => ({
      selectedProviderByDomain: { embedding: 'openai' },
      selectedModelByDomain: { embedding: { openai: 'text-embedding-3-small' } },
      providerHealthByDomain: { embedding: {} },
      providerSourceByDomain: { embedding: { openai: 'byok' } },
      availableProvidersByDomain: { embedding: ['openai'] },
      serverManagedProvidersByDomain: { embedding: [] },
      providerConfigs: { openai: { baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test' } },
    })),
    subscribe: vi.fn(() => () => undefined),
  },
}));

describe('resolveEmbeddingProvider', () => {
  beforeEach(async () => {
    const { resetEmbeddingProvider } = await import('../factories/createEmbeddingProvider');
    resetEmbeddingProvider();
  });

  it('returns providerId and model when available', async () => {
    const { resolveEmbeddingProvider } = await import('../factories/createEmbeddingProvider');
    const result = resolveEmbeddingProvider();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.providerId).toBe('openai');
      expect(result.model).toBe('text-embedding-3-small');
    }
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/createEmbeddingProvider.test.ts`
Expected: FAIL (`providerId` and `model` not on type)

- [ ] **Step 3: Update `EmbeddingProviderResolution` type and resolution**

In `src/renderer/application/runtime/factories/createEmbeddingProvider.ts`:

```typescript
type EmbeddingProviderResolution =
  | { status: 'available'; provider: EmbeddingProvider; providerId: string; model: string }
  | { status: 'unavailable'; error: AppError };
```

Update every `cachedProvider = { status: 'available', provider: ... }` assignment to include `providerId` and `model`:

- Ollama branch (line ~179): `providerId: selectedProvider, model: selectedModel`
- PreloadEmbeddingProvider branch (line ~207): `providerId: selectedProvider, model: selectedModel`

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/createEmbeddingProvider.test.ts`
Expected: PASS

- [ ] **Step 5: Run typecheck**

Run: `pnpm typecheck`
Expected: Compile errors in `memoryRuntime.ts` and `interviewRuntime.ts` (expected — will fix in Tasks 5-6)

- [ ] **Step 6: Commit**

```bash
git add src/renderer/application/runtime/factories/createEmbeddingProvider.ts src/renderer/application/runtime/__test__/createEmbeddingProvider.test.ts
git commit -m "feat(embedding): expose providerId and model in EmbeddingProviderResolution"
```

---

### Task 5: Derive collection name in `memoryRuntime.ts`

**Files:**
- Modify: `src/renderer/application/runtime/bootstrap/memoryRuntime.ts`
- Test: `src/renderer/application/runtime/__test__/memoryRuntime.test.ts`

- [ ] **Step 1: Write failing test**

Add to `src/renderer/application/runtime/__test__/memoryRuntime.test.ts`:

```typescript
import { createMemoryRuntimeDeps } from '../bootstrap/memoryRuntime';
import type { EmbeddingProviderResolution } from '../factories/createEmbeddingProvider';

describe('createMemoryRuntimeDeps', () => {
  it('uses provider-specific collection name when resolution is available', () => {
    const resolution: EmbeddingProviderResolution = {
      status: 'available',
      provider: { embed: vi.fn(async () => []), embedMany: vi.fn(async () => []) },
      providerId: 'ollama',
      model: 'nomic-embed-text',
    };
    const deps = createMemoryRuntimeDeps({
      embeddingProviderResolution: resolution,
      embeddingProvider: resolution.provider,
    });
    // Verify the memory provider was created (not DefaultMemoryProvider)
    expect(deps.memoryProvider).toBeDefined();
    expect(deps.memoryProvider.write).toBeDefined();
  });

  it('falls back to DefaultMemoryProvider when resolution is unavailable', () => {
    const resolution: EmbeddingProviderResolution = {
      status: 'unavailable',
      error: { code: 'provider_not_configured' },
    };
    const deps = createMemoryRuntimeDeps({
      embeddingProviderResolution: resolution,
    });
    // DefaultMemoryProvider does not have write
    expect(deps.memoryProvider.write).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/memoryRuntime.test.ts`
Expected: FAIL (compile error — `createVectorStore` now requires `collectionName`)

- [ ] **Step 3: Update `createMemoryRuntimeDeps`**

In `src/renderer/application/runtime/bootstrap/memoryRuntime.ts`:

```typescript
import { createVectorStore, resolveCollectionName } from 'renderer/application/runtime/factories/createVectorStore';

export const createMemoryRuntimeDeps = (
  input: MemoryRuntimeInput
): MemoryRuntimeDeps => {
  const collectionName = input.embeddingProviderResolution.status === 'available'
    ? resolveCollectionName(
        input.embeddingProviderResolution.providerId,
        input.embeddingProviderResolution.model,
      )
    : 'ai-interviewer-memory-unconfigured';

  const memoryProvider = input.embeddingProvider
    ? new LangChainMemoryProvider({
        logger: input.logger,
        embeddingProvider: input.embeddingProvider,
        vectorStore: createVectorStore(input.embeddingProvider, collectionName, input.logger),
      })
    : new DefaultMemoryProvider({ logger: input.logger });
  // ... rest unchanged
};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/memoryRuntime.test.ts`
Expected: PASS

- [ ] **Step 5: Run typecheck**

Run: `pnpm typecheck`
Expected: Compile errors in `interviewRuntime.ts` (expected — will fix in Task 6)

- [ ] **Step 6: Commit**

```bash
git add src/renderer/application/runtime/bootstrap/memoryRuntime.ts src/renderer/application/runtime/__test__/memoryRuntime.test.ts
git commit -m "feat(memory): derive collection name from embedding provider resolution"
```

---

### Task 6: Filter knowledge bases by provider+model in `interviewRuntime.ts`

**Files:**
- Modify: `src/renderer/application/runtime/bootstrap/interviewRuntime.ts`
- Test: `src/renderer/application/runtime/__test__/interviewRuntime.test.ts`

- [ ] **Step 1: Write failing test**

Add to `src/renderer/application/runtime/__test__/interviewRuntime.test.ts`:

```typescript
describe('knowledge base filtering by embedding provider', () => {
  it('filters out knowledge bases with mismatched embeddingProviderId', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();

    useSettingsStore.setState(state => ({
      ...state,
      selectedProviderByDomain: {
        ...state.selectedProviderByDomain,
        embedding: 'openai',
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: { ...state.selectedModelByDomain.embedding, openai: 'text-embedding-3-small' },
      },
      knowledgeBases: [
        {
          id: 'kb-openai',
          name: 'OpenAI KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'openai',
          embeddingModel: 'text-embedding-3-small',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'kb-ollama',
          name: 'Ollama KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'nomic-embed-text',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'kb-legacy',
          name: 'Legacy KB',
          source: 'interview',
          searchEnabled: true,
          // no embeddingProviderId — legacy
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    }));

    const runtime = module.getInterviewRuntime();
    const setMemoryConfigSpy = vi.spyOn(runtime.service, 'setMemoryConfig');

    // Trigger settings sync
    useSettingsStore.getState().setShortTermMemoryEnabled(true);

    // Find the last call to setMemoryConfig
    const lastCall = setMemoryConfigSpy.mock.calls[setMemoryConfigSpy.mock.calls.length - 1];
    const config = lastCall?.[0] as { knowledgeBaseIds?: string[] };

    // OpenAI KB should match, Ollama KB should be filtered, Legacy KB should pass
    expect(config.knowledgeBaseIds).toContain('kb-openai');
    expect(config.knowledgeBaseIds).not.toContain('kb-ollama');
    expect(config.knowledgeBaseIds).toContain('kb-legacy');
  });

  it('filters out knowledge bases with mismatched embeddingModel within same provider', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();

    useSettingsStore.setState(state => ({
      ...state,
      selectedProviderByDomain: {
        ...state.selectedProviderByDomain,
        embedding: 'ollama',
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: { ...state.selectedModelByDomain.embedding, ollama: 'nomic-embed-text' },
      },
      knowledgeBases: [
        {
          id: 'kb-nomic',
          name: 'Nomic KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'nomic-embed-text',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'kb-mxbai',
          name: 'Mxbai KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'mxbai-embed-large',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    }));

    const runtime = module.getInterviewRuntime();
    const setMemoryConfigSpy = vi.spyOn(runtime.service, 'setMemoryConfig');

    useSettingsStore.getState().setShortTermMemoryEnabled(true);

    const lastCall = setMemoryConfigSpy.mock.calls[setMemoryConfigSpy.mock.calls.length - 1];
    const config = lastCall?.[0] as { knowledgeBaseIds?: string[] };

    expect(config.knowledgeBaseIds).toContain('kb-nomic');
    expect(config.knowledgeBaseIds).not.toContain('kb-mxbai');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/interviewRuntime.test.ts`
Expected: FAIL (filtering logic not implemented yet)

- [ ] **Step 3: Implement knowledge base filtering**

In `src/renderer/application/runtime/bootstrap/interviewRuntime.ts`, update `applySettingsToRuntime`:

```typescript
const applySettingsToRuntime = (runtime: InterviewRuntime) => {
  const settings = useSettingsStore.getState();
  // ... existing STT and other config ...

  const currentProvider = settings.selectedProviderByDomain.embedding;
  const currentModel = settings.selectedModelByDomain.embedding[currentProvider ?? ''] ?? '';

  runtime.service.setMemoryConfig({
    shortTermEnabled: settings.shortTermMemoryEnabled,
    longTermEnabled: settings.longTermMemoryEnabled,
    shortTermN: settings.shortTermMemoryCount,
    longTermTopK: settings.longTermMemoryTopK,
    knowledgeBaseIds: settings.knowledgeBases
      .filter(base => {
        if (!base.searchEnabled) return false;
        // Legacy KBs (no embeddingProviderId) are always allowed
        if (!base.embeddingProviderId) return true;
        // Provider mismatch → incompatible
        if (base.embeddingProviderId !== currentProvider) return false;
        // Same provider but different model → may have different dimensions
        if (base.embeddingModel && base.embeddingModel !== currentModel) return false;
        return true;
      })
      .map(base => base.id),
  });
};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/renderer/application/runtime/__test__/interviewRuntime.test.ts`
Expected: PASS

- [ ] **Step 5: Run typecheck**

Run: `pnpm typecheck`
Expected: No errors

- [ ] **Step 6: Commit**

```bash
git add src/renderer/application/runtime/bootstrap/interviewRuntime.ts src/renderer/application/runtime/__test__/interviewRuntime.test.ts
git commit -m "feat(runtime): filter knowledge bases by embedding provider compatibility"
```

---

### Task 7: Record provider info after memory writes

**Files:**
- Modify: `src/renderer/application/domain/memory/MemoryWriteService.ts`
- Modify: `src/renderer/application/domain/replay/core/facade/replayMemoryExportService.ts`
- Modify: `src/renderer/features/settings/utils/settingsKnowledgeBaseHandlers.ts`
- Test: `src/renderer/application/domain/memory/__test__/MemoryWriteService.test.ts`

- [ ] **Step 1: Write failing test for `onWriteSuccess` callback**

Add to `src/renderer/application/domain/memory/__test__/MemoryWriteService.test.ts`:

```typescript
it('calls onWriteSuccess after successful session write', async () => {
  const { provider, write } = createProvider();
  const onWriteSuccess = vi.fn();
  const service = new MemoryWriteService({
    memoryProvider: provider,
    now: () => 10,
    onWriteSuccess,
  });

  await service.writeInterviewSession({
    sessionId: 'session-1',
    knowledgeBaseId: 'interview',
    cards: createCards(),
  });

  expect(onWriteSuccess).toHaveBeenCalledWith({
    knowledgeBaseId: 'interview',
    operation: 'session_write',
  });
});

it('calls onWriteSuccess after successful file import', async () => {
  const { provider } = createProvider();
  const onWriteSuccess = vi.fn();
  const service = new MemoryWriteService({
    memoryProvider: provider,
    now: () => 10,
    onWriteSuccess,
  });
  const file = new File(['Chunk A\n\nChunk B'], 'notes.txt', { type: 'text/plain' });

  await service.importFile({
    knowledgeBaseId: 'kb-1',
    file,
    displayName: 'notes.txt',
  });

  expect(onWriteSuccess).toHaveBeenCalledWith({
    knowledgeBaseId: 'kb-1',
    operation: 'file_import',
  });
});

it('does not call onWriteSuccess when write fails', async () => {
  const provider: MemoryProvider = {
    search: vi.fn(async () => []),
    write: vi.fn(async () => { throw new Error('boom'); }),
  };
  const onWriteSuccess = vi.fn();
  const service = new MemoryWriteService({
    memoryProvider: provider,
    now: () => 10,
    onWriteSuccess,
  });

  await service.writeInterviewSession({
    sessionId: 'session-1',
    knowledgeBaseId: 'interview',
    cards: createCards(),
  });

  expect(onWriteSuccess).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/renderer/application/domain/memory/__test__/MemoryWriteService.test.ts`
Expected: FAIL (`onWriteSuccess` not in config)

- [ ] **Step 3: Implement `onWriteSuccess` in `MemoryWriteService`**

In `src/renderer/application/domain/memory/MemoryWriteService.ts`:

```typescript
export type WriteSuccessPayload = {
  knowledgeBaseId: string;
  operation: string;
};

export class MemoryWriteService {
  private readonly memoryProvider: MemoryProvider;
  private readonly logger: Logger;
  private readonly notificationCenter?: Pick<NotificationCenter, 'notify'>;
  private readonly now: () => number;
  private readonly onWriteSuccess?: (payload: WriteSuccessPayload) => void;

  constructor(config: {
    memoryProvider: MemoryProvider;
    logger?: Logger;
    notificationCenter?: Pick<NotificationCenter, 'notify'>;
    now?: () => number;
    onWriteSuccess?: (payload: WriteSuccessPayload) => void;
  }) {
    // ... existing init
    this.onWriteSuccess = config.onWriteSuccess;
  }

  private async writeBatch(
    entries: MemoryEntry[],
    operation: string
  ): Promise<void> {
    // ... existing validation and write logic
    try {
      await this.memoryProvider.write(request);
      // NEW: notify caller of successful write
      if (entries.length > 0) {
        const knowledgeBaseId = entries[0]?.metadata.knowledgeBaseId;
        if (knowledgeBaseId && this.onWriteSuccess) {
          this.onWriteSuccess({ knowledgeBaseId, operation });
        }
      }
    } catch (_error) {
      // ... existing error handling
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/renderer/application/domain/memory/__test__/MemoryWriteService.test.ts`
Expected: PASS

- [ ] **Step 5: Wire up `onWriteSuccess` in `memoryWriteRuntime.ts`**

**`replayMemoryExportService.ts`**: No changes needed. It calls `memoryWriteService.writeInterviewSession()` which internally triggers `onWriteSuccess` after a successful write. The callback is configured at `MemoryWriteService` construction time, not at call sites.

**`settingsKnowledgeBaseHandlers.ts`**: No changes needed for the same reason — `memoryWriteService.importFile()` triggers `onWriteSuccess` internally.

**`memoryWriteRuntime.ts`** (the actual change): The `EmbeddingProviderResolution` destructuring at line 14-16 already uses `status === 'available'` narrowing. The new `providerId`/`model` fields are available on the narrowed type but unused here — this is fine because `onWriteSuccess` reads provider info from the settings store directly, not from the resolution.

Update `getMemoryWriteService` to pass `onWriteSuccess`:

```typescript
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export const getMemoryWriteService = (): MemoryWriteService => {
  // ... existing setup
  runtimeInstance = new MemoryWriteService({
    memoryProvider,
    logger,
    notificationCenter: getNotificationRuntime().center,
    onWriteSuccess: ({ knowledgeBaseId }) => {
      const settings = useSettingsStore.getState();
      const currentProvider = settings.selectedProviderByDomain.embedding;
      const currentModel = settings.selectedModelByDomain.embedding[currentProvider ?? ''] ?? '';
      if (currentProvider) {
        settings.updateKnowledgeBase(knowledgeBaseId, {
          embeddingProviderId: currentProvider,
          embeddingModel: currentModel,
        });
      }
    },
  });
  return runtimeInstance;
};
```

- [ ] **Step 6: Run full test suite**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/renderer/application/domain/memory/MemoryWriteService.ts \
        src/renderer/application/domain/memory/__test__/MemoryWriteService.test.ts \
        src/renderer/application/runtime/bootstrap/memoryWriteRuntime.ts
git commit -m "feat(memory): record embedding provider info after successful writes"
```

> **Note:** `replayMemoryExportService.ts` and `settingsKnowledgeBaseHandlers.ts` require no code changes — the `onWriteSuccess` callback fires automatically from within `MemoryWriteService.writeBatch()` after each successful write.

---

### Task 8: Add i18n keys for dimension isolation UI

**Files:**
- Modify: `src/locales/en/settings.json`
- Modify: `src/locales/zh-CN/settings.json`
- Modify: `src/renderer/features/settings/ui/SettingsPage/text/commonSectionText.ts`

- [ ] **Step 1: Add English i18n keys**

In `src/locales/en/settings.json`, add under `page.knowledgeBase`:

```json
{
  "page": {
    "knowledgeBase": {
      "embeddingColumn": "Embedding Model",
      "legacyLabel": "(Legacy)",
      "mismatchTooltip": "This knowledge base was created with {{provider}}. Switch back or regenerate.",
      "compatibility": {
        "heading": "Knowledge Base Compatibility",
        "description": "Current selection is {{provider}}, but these knowledge bases were created with {{oldProvider}}:",
        "regenerate": "Regenerate with {{provider}}",
        "switchBack": "Switch back to {{provider}}",
        "needsReimport": "Needs re-import"
      }
    }
  }
}
```

- [ ] **Step 2: Add Chinese i18n keys**

In `src/locales/zh-CN/settings.json`, add under `page.knowledgeBase`:

```json
{
  "page": {
    "knowledgeBase": {
      "embeddingColumn": "嵌入模型",
      "legacyLabel": "(旧版)",
      "mismatchTooltip": "此知识库使用 {{provider}} 创建，请切换回或重新生成",
      "compatibility": {
        "heading": "知识库兼容性提示",
        "description": "当前选中 {{provider}}，但以下知识库使用 {{oldProvider}} 创建：",
        "regenerate": "使用 {{provider}} 重新生成",
        "switchBack": "切回 {{provider}}",
        "needsReimport": "需重新导入"
      }
    }
  }
}
```

- [ ] **Step 3: Update `commonSectionText.ts` fallback**

In `src/renderer/features/settings/ui/SettingsPage/text/commonSectionText.ts`, add to `knowledgeBase`:

```typescript
knowledgeBase: {
  // ... existing keys
  embeddingColumn: 'Embedding Model',
  legacyLabel: '(Legacy)',
  mismatchTooltip: 'This knowledge base was created with {{provider}}. Switch back or regenerate.',
  compatibility: {
    heading: 'Knowledge Base Compatibility',
    description: 'Current selection is {{provider}}, but these knowledge bases were created with {{oldProvider}}:',
    regenerate: 'Regenerate with {{provider}}',
    switchBack: 'Switch back to {{provider}}',
    needsReimport: 'Needs re-import',
  },
},
```

- [ ] **Step 4: Run typecheck**

Run: `pnpm typecheck`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add src/locales/en/settings.json src/locales/zh-CN/settings.json src/renderer/features/settings/ui/SettingsPage/text/commonSectionText.ts
git commit -m "i18n: add dimension isolation UI text keys"
```

---

### Task 9: Add embedding model column and disabled state to knowledge base list

**Files:**
- Modify: `src/renderer/features/settings/ui/SettingsPage/sections/common/ui/SettingsKnowledgeBaseSection.tsx`

- [ ] **Step 1: Update `KnowledgeBaseListItem` type**

```typescript
export type KnowledgeBaseListItem = {
  id: string;
  name: string;
  description?: string;
  sourceLabel: string;
  searchEnabled: boolean;
  isDefault: boolean;
  embeddingModelLabel?: string;  // NEW: e.g. "OpenAI" or "Ollama (nomic)" or "(Legacy)"
  isMismatched?: boolean;         // NEW: true when provider doesn't match current
};
```

- [ ] **Step 2: Update `SettingsKnowledgeBaseText` type**

```typescript
export type SettingsKnowledgeBaseText = {
  // ... existing fields
  embeddingColumn: string;         // NEW
  legacyLabel: string;             // NEW
  mismatchTooltip: string;         // NEW
};
```

- [ ] **Step 3: Add embedding column to the list UI**

In the `SettingsKnowledgeBaseSection` component, add a new column after "Source":

```tsx
<SettingsFieldsGrid columns={4}>  // was 3
  {/* Name column — existing */}
  {/* Source column — existing */}
  {/* NEW: Embedding Model column */}
  <div className="flex min-w-0 flex-col gap-1">
    <span className="select-text truncate whitespace-nowrap text-[11px] font-medium text-muted-foreground">
      {text.embeddingColumn}
    </span>
    <span className={`select-text text-xs ${base.isMismatched ? 'text-zinc-500' : 'text-foreground'}`}>
      {base.embeddingModelLabel ?? '—'}
    </span>
  </div>
  {/* Search + Delete column — existing, but disabled when mismatched */}
  <div className="flex items-end justify-between gap-3">
    <label className="flex items-center gap-2 text-xs text-foreground" title={base.isMismatched ? text.mismatchTooltip : undefined}>
      <input
        data-testid="knowledge-base-search-checkbox"
        type="checkbox"
        checked={base.searchEnabled}
        disabled={base.isMismatched}
        onChange={event =>
          onToggleSearchEnabled(base.id, event.target.checked)
        }
      />
      <span className="select-text">{text.searchLabel}</span>
    </label>
    {/* ... delete button unchanged */}
  </div>
</SettingsFieldsGrid>
```

- [ ] **Step 4: Add disabled row styling**

When `base.isMismatched`, add visual treatment to the row:

```tsx
<div
  key={base.id}
  className={`space-y-2 border-b border-white/6 pb-2 ${base.isMismatched ? 'opacity-50' : ''}`}
  data-testid={`knowledge-base-row-${base.id}`}
>
```

- [ ] **Step 5: Run typecheck**

Run: `pnpm typecheck`
Expected: No errors (caller must now provide `embeddingModelLabel` and `isMismatched`)

- [ ] **Step 6: Commit (together with Task 11)**

```bash
# Commit after Task 11 is also complete to keep the repo green
git add src/renderer/features/settings/ui/SettingsPage/sections/common/ui/SettingsKnowledgeBaseSection.tsx
git commit -m "feat(ui): add embedding model column and mismatch disabled state to KB list"
```

---

### Task 10: Add inline compatibility prompt to embedding provider section

**Files:**
- Modify: `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/EmbeddingProviderSection.tsx`

- [ ] **Step 1: Add compatibility prompt props to `EmbeddingProviderSectionProps`**

```typescript
export type EmbeddingProviderSectionProps = CardSurfaceClassNames & {
  // ... existing props
  incompatibleKnowledgeBases?: Array<{
    id: string;
    name: string;
    providerLabel: string;
  }>;
  onRegenerateKnowledgeBase?: (id: string) => void;
  onSwitchBackProvider?: (providerId: EmbeddingProviderId) => void;
};
```

- [ ] **Step 2: Add inline compatibility prompt component**

Add a new component within or alongside `EmbeddingProviderSection`:

```tsx
const CompatibilityPrompt = ({
  incompatibleKBs,
  currentProviderLabel,
  text,
  onRegenerate,
  onSwitchBack,
}: {
  incompatibleKBs: Array<{ id: string; name: string; providerLabel: string }>;
  currentProviderLabel: string;
  text: { heading: string; description: string; regenerate: string; switchBack: string; needsReimport: string };
  onRegenerate: (id: string) => void;
  onSwitchBack: () => void;
}) => {
  if (incompatibleKBs.length === 0) return null;

  return (
    <div className="mt-2 rounded-md border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs">
      <p className="font-medium text-yellow-200">{text.heading}</p>
      <p className="mt-1 text-yellow-200/80">
        {text.description.replace('{{provider}}', currentProviderLabel)}
      </p>
      <ul className="mt-2 space-y-1">
        {incompatibleKBs.map(kb => (
          <li key={kb.id} className="flex items-center justify-between">
            <span>{kb.name} ({kb.providerLabel})</span>
            <button
              type="button"
              onClick={() => onRegenerate(kb.id)}
              className="ml-2 rounded bg-zinc-700 px-2 py-0.5 text-[10px] hover:bg-zinc-600"
            >
              {text.regenerate.replace('{{provider}}', currentProviderLabel)}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onSwitchBack}
        className="mt-2 text-yellow-200 underline hover:text-yellow-100"
      >
        {text.switchBack.replace('{{provider}}', incompatibleKBs[0]?.providerLabel ?? '')}
      </button>
    </div>
  );
};
```

- [ ] **Step 3: Integrate prompt into `EmbeddingProviderSection` render**

After the provider cards are rendered, append the compatibility prompt for the active provider:

```tsx
return (
  <>
    {embeddingAvailableProviders.map((providerId) => {
      // ... existing card rendering
    })}
    {incompatibleKnowledgeBases && incompatibleKnowledgeBases.length > 0 && activeEmbeddingProvider && (
      <CompatibilityPrompt
        incompatibleKBs={incompatibleKnowledgeBases}
        currentProviderLabel={activeEmbeddingProvider}
        text={compatibilityText}
        onRegenerate={onRegenerateKnowledgeBase ?? (() => undefined)}
        onSwitchBack={() => onSwitchBackProvider?.(incompatibleKnowledgeBases[0]?.providerLabel as EmbeddingProviderId)}
      />
    )}
  </>
);
```

- [ ] **Step 4: Run typecheck**

Run: `pnpm typecheck`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/EmbeddingProviderSection.tsx
git commit -m "feat(ui): add inline compatibility prompt for embedding provider switch"
```

---

### Task 11: Wire up UI data transformations

> **Note:** Tasks 9 and 11 must be committed together. Task 9 adds required fields to `KnowledgeBaseListItem` which breaks the caller until Task 11 provides the values.

**Files:**
- Modify: `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.helpers.ts` (or wherever `KnowledgeBaseListItem` is constructed — grep for `KnowledgeBaseListItem` or `sourceLabel`)

- [ ] **Step 1: Find where `KnowledgeBaseListItem` is constructed**

Grep for `KnowledgeBaseListItem` or `sourceLabel` to find the mapping code. The mapping likely lives in a settings hook or orchestrator file that transforms `KnowledgeBaseConfig[]` into `KnowledgeBaseListItem[]`.

- [ ] **Step 2: Add `embeddingModelLabel` and `isMismatched` to the mapping**

```typescript
const currentProvider = settings.selectedProviderByDomain.embedding;
const currentModel = settings.selectedModelByDomain.embedding[currentProvider ?? ''] ?? '';

const listItems: KnowledgeBaseListItem[] = settings.knowledgeBases.map(base => {
  const isMismatched = base.embeddingProviderId
    ? (base.embeddingProviderId !== currentProvider ||
       (!!base.embeddingModel && base.embeddingModel !== currentModel))
    : false;

  const embeddingModelLabel = base.embeddingProviderId
    ? resolveEmbeddingModelLabel(base.embeddingProviderId, base.embeddingModel)
    : text.legacyLabel;

  return {
    id: base.id,
    name: base.name,
    description: base.description,
    sourceLabel: resolveSourceLabel(base.source),
    searchEnabled: base.searchEnabled,
    isDefault: base.id === INTERVIEW_KNOWLEDGE_BASE_ID,
    embeddingModelLabel,
    isMismatched,
  };
});
```

- [ ] **Step 3: Wire up `incompatibleKnowledgeBases` for embedding provider section**

```typescript
const incompatibleKBs = settings.knowledgeBases
  .filter(base => {
    if (!base.embeddingProviderId) return false;
    return base.embeddingProviderId !== currentProvider ||
           (!!base.embeddingModel && base.embeddingModel !== currentModel);
  })
  .map(base => ({
    id: base.id,
    name: base.name,
    providerLabel: resolveProviderLabel(base.embeddingProviderId!),
  }));
```

- [ ] **Step 4: Run typecheck and tests**

Run: `pnpm typecheck && pnpm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add <modified files>
git commit -m "feat(ui): wire up KB provider mismatch data to settings UI"
```

---

### Task 12: Integration verification

> **Note:** The spec's test scenario 6 ("设置页 UI 测试") covers disabled state, inline prompt, and button behavior. These are verified manually in Step 4 below. Automated React Testing Library tests for the `CompatibilityPrompt` component and `SettingsKnowledgeBaseSection` disabled state are recommended as follow-up work but not blocking for this implementation.

- [ ] **Step 1: Run full typecheck**

Run: `pnpm typecheck`
Expected: No errors

- [ ] **Step 2: Run full test suite**

Run: `pnpm test`
Expected: All tests pass

- [ ] **Step 3: Run lint**

Run: `pnpm lint`
Expected: No errors

- [ ] **Step 4: Manual verification checklist**

1. Settings page → Switch embedding provider → Compatibility prompt appears for mismatched KBs
2. Settings page → Knowledge base list → "Embedding Model" column shows correct labels
3. Settings page → Knowledge base list → Mismatched KBs are grayed out with disabled checkbox
4. Settings page → Knowledge base list → Legacy KBs show "(旧版)" label
5. Knowledge base search → Only compatible KBs are searched
6. File import → New KB records current embedding provider
7. Session export → Interview KB records current embedding provider
8. Provider switch back → Old KBs become compatible again

- [ ] **Step 5: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: address integration issues from dimension isolation implementation"
```
