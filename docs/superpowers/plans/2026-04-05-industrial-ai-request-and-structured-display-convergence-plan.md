# Industrial AI Request and Structured Display Convergence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Consolidate AI orchestration, extraction parsing, and structured rendering into one industrial-grade path while physically deleting legacy paths to prevent drift.

**Architecture:** Route all interview/replay/extraction requests through `UnifiedAiRequestOrchestrator.execute(input)` with true `mode` branching. Use a shared `parse -> unwrap -> adapter(mode)` pipeline, keep `AiAnswer` as the stable runtime contract, and map both QA/extraction outputs into a unified `DisplayModel` consumed by primitives-only UI rendering.

**Tech Stack:** TypeScript, React, Vitest, Electron preload facade, custom lint structure scripts.

---

## File Structure Map

### New Files
- `src/renderer/application/flows/ai/executeQaRequest.ts` - QA execution path for orchestrator `mode='qa'`.
- `src/renderer/application/flows/ai/executeExtractionRequest.ts` - Extraction execution path for orchestrator `mode='extraction'`.
- `src/lib/ai/parsing/unwrap/unwrapPayload.ts` - Shared recursive unwrap engine with whitelist-first and guarded dynamic fallback.
- `src/lib/ai/parsing/unwrap/__test__/unwrapPayload.test.ts` - Unit tests for A/B/C/D wrapper cases.
- `src/renderer/domain/display/DisplayModel.ts` - Unified UI display contract.
- `src/renderer/domain/display/adapters/mapAiAnswerToDisplayModel.ts` - QA display adapter.
- `src/renderer/domain/display/adapters/mapExtractedInfoToDisplayModel.ts` - Extraction display adapter.
- `src/renderer/features/interview/ui/structuredDisplay/types.ts` - Display schema config types extracted from legacy smartLayout.
- `src/renderer/features/interview/ui/structuredDisplay/config/resumeDisplayConfig.ts` - Resume display config.
- `src/renderer/features/interview/ui/structuredDisplay/config/jobDisplayConfig.ts` - Job display config.
- `scripts/check-no-legacy-ai-paths.ts` - Structure guard for forbidden legacy AI imports/calls.
- `scripts/__test__/check-no-legacy-ai-paths.test.ts` - Guard script tests.

### Modified Files
- `src/renderer/application/flows/ai/aiRequestExecution.ts` - true `mode` branch dispatch.
- `src/renderer/application/flows/ai/aiFlow.ts` - consume unified orchestrator output and `DisplayModel`.
- `src/renderer/application/domain/replay/ai/replayAiService.ts` - consume unified orchestrator output and `DisplayModel`.
- `src/renderer/facade/preload/aiFacade.ts` - remove runtime fallback to legacy `generateAnswer`.
- `src/renderer/facade/__test__/PreloadInterviewFacade.test.ts` - update strict expectations for new-only path.
- `src/lib/ai/extraction/extractionPayloadParser.ts` - use shared unwrap and parser policy.
- `src/lib/ai/resultInterpreters/extractionInterpreterShared.ts` - consume shared unwrap output before adapter.
- `src/lib/ai/__test__/resultInterpreters.test.ts` - enforce nested-wrapper resolution and malformed fallback.
- `src/renderer/features/interview/ui/interviewContext/PrimitivesStructuredInfoCard.tsx` - consume `DisplayModel` fields instead of ad-hoc object traversal.
- `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx` - use new structured display config path.
- `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx` - use new structured display config path.
- `package.json` - extend `lint:structure` with new guard script.

### Deleted Files/Directories
- `src/lib/ai/extraction/normalizers/smartNormalizer.ts`
- `src/lib/ai/extraction/normalizers/__test__/smartNormalizer.test.ts`
- `src/renderer/features/interview/ui/smartLayout/**` (all legacy renderer code and tests, after references reach zero)

---

### Task 1: Enforce Single AI Entry and True Mode Branching

**Files:**
- Create: `src/renderer/application/flows/ai/executeQaRequest.ts`
- Create: `src/renderer/application/flows/ai/executeExtractionRequest.ts`
- Modify: `src/renderer/application/flows/ai/aiRequestExecution.ts`
- Test: `src/renderer/application/domain/replay/ai/__test__/replayAiService.test.ts`
- Test: `src/renderer/application/flows/ai/__test__/aiFlow.modeRouting.test.ts` (new)

- [ ] **Step 1: Write failing mode-routing test**

```ts
it('routes qa and extraction through different execution handlers', async () => {
  const deps = createMockDeps();
  const orchestrator = new UnifiedAiRequestOrchestrator(deps);
  await orchestrator.execute({ mode: 'qa', question: 'q1' });
  await orchestrator.execute({ mode: 'extraction', question: 'q2' });

  expect(executeQaRequestSpy).toHaveBeenCalledTimes(1);
  expect(executeExtractionRequestSpy).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/application/flows/ai/__test__/aiFlow.modeRouting.test.ts`  
Expected: FAIL because `execute` currently ignores `mode`.

- [ ] **Step 3: Implement `executeQaRequest` and `executeExtractionRequest`**

```ts
// executeQaRequest.ts
export const executeQaRequest = async (deps: AiRequestDeps, input: UnifiedAiFlowRequestInput) => {
  return executeAiRequest(deps, input.question, input.aiInput);
};

// executeExtractionRequest.ts
export const executeExtractionRequest = async (deps: AiRequestDeps, input: UnifiedAiFlowRequestInput) => {
  return executeAiRequest(deps, input.question, {
    ...(input.aiInput ?? { question: input.question }),
    mode: 'extraction',
  });
};
```

- [ ] **Step 4: Update orchestrator to branch by mode**

```ts
public async execute(input: UnifiedAiFlowRequestInput): Promise<AiAnswer> {
  if (input.mode === 'extraction') {
    return executeExtractionRequest(this.deps, input);
  }
  return executeQaRequest(this.deps, input);
}
```

- [ ] **Step 5: Run focused routing tests**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/application/flows/ai/__test__/aiFlow.modeRouting.test.ts src/renderer/application/domain/replay/ai/__test__/replayAiService.test.ts`  
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/application/flows/ai/executeQaRequest.ts \
  src/renderer/application/flows/ai/executeExtractionRequest.ts \
  src/renderer/application/flows/ai/aiRequestExecution.ts \
  src/renderer/application/flows/ai/__test__/aiFlow.modeRouting.test.ts \
  src/renderer/application/domain/replay/ai/__test__/replayAiService.test.ts
git commit -m "refactor(ai-request): 按mode分流统一编排入口"
```

---

### Task 2: Remove Legacy Facade Runtime Fallback

**Files:**
- Modify: `src/renderer/facade/preload/aiFacade.ts`
- Modify: `src/renderer/facade/__test__/PreloadInterviewFacade.test.ts`

- [ ] **Step 1: Write failing test for no-legacy fallback rule**

```ts
it('throws provider_not_configured when generateAnswerResult is unavailable', async () => {
  mockAppAi({ generateAnswerResult: undefined, generateAnswer: vi.fn() });
  await expect(new PreloadAiFacade().generateAnswerResult({ question: 'q' })).rejects.toMatchObject({
    reason: 'provider_not_configured',
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/facade/__test__/PreloadInterviewFacade.test.ts`  
Expected: FAIL because current code falls back to legacy one-shot API.

- [ ] **Step 3: Remove runtime fallback in facade**

```ts
public async generateAnswerResult(input: AiGenerateAnswerInput): Promise<AiAnswer> {
  const aiApi = getAppAiApi();
  if (!aiApi?.generateAnswerResult) {
    throw createProviderNotConfiguredError();
  }
  const result = await aiApi.generateAnswerResult(input);
  return { ...result.answer, usage: result.usage, provider: result.answer.provider };
}
```

- [ ] **Step 4: Run facade tests**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/facade/__test__/PreloadInterviewFacade.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/facade/preload/aiFacade.ts \
  src/renderer/facade/__test__/PreloadInterviewFacade.test.ts
git commit -m "refactor(ai-request): 移除preload运行时旧回退路径"
```

---

### Task 3: Build Shared `parse -> unwrap -> adapter(mode)` Pipeline

**Files:**
- Create: `src/lib/ai/parsing/unwrap/unwrapPayload.ts`
- Create: `src/lib/ai/parsing/unwrap/__test__/unwrapPayload.test.ts`
- Modify: `src/lib/ai/extraction/extractionPayloadParser.ts`
- Modify: `src/lib/ai/resultInterpreters/extractionInterpreterShared.ts`
- Modify: `src/lib/ai/__test__/resultInterpreters.test.ts`

- [ ] **Step 1: Add failing unwrap tests for A/B/C/D payloads**

```ts
it('unwraps extractedInfo.extractedInfo recursively (format D)', () => {
  const input = { extractedInfo: { extractedInfo: { position: '工程师' } } };
  const out = unwrapPayload(input, { mode: 'extraction' });
  expect(out.data).toEqual({ position: '工程师' });
  expect(out.depth).toBe(2);
});
```

- [ ] **Step 2: Run unwrap test to verify failure**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/lib/ai/parsing/unwrap/__test__/unwrapPayload.test.ts`  
Expected: FAIL because unwrap module does not exist yet.

- [ ] **Step 3: Implement whitelist-first guarded unwrap**

```ts
const WRAPPER_PRIORITY = ['extractedInfo', 'payload', 'data', 'resume', 'job'] as const;

export const unwrapPayload = (input: unknown, opts: { mode: 'qa' | 'extraction'; maxDepth?: number }) => {
  // recursive descent with depth guard + seen set
  // whitelist first; guarded single-child object fallback
  // return { data, depth, path }
};
```

- [ ] **Step 4: Wire unwrap into extraction parser/interpreter**

```ts
const payload = parseExtractionPayload(result);
const unwrapped = unwrapPayload(payload, { mode: 'extraction', maxDepth: 8 });
const adapted = adaptResumeToSchema(unwrapped.data);
```

- [ ] **Step 5: Run parser/interpreter tests**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/lib/ai/parsing/unwrap/__test__/unwrapPayload.test.ts src/lib/ai/__test__/resultInterpreters.test.ts src/lib/ai/extraction/__test__/ResumeExtractionService.parseResult.test.ts src/lib/ai/extraction/__test__/JobDescriptionExtractionService.test.ts`  
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/ai/parsing/unwrap/unwrapPayload.ts \
  src/lib/ai/parsing/unwrap/__test__/unwrapPayload.test.ts \
  src/lib/ai/extraction/extractionPayloadParser.ts \
  src/lib/ai/resultInterpreters/extractionInterpreterShared.ts \
  src/lib/ai/__test__/resultInterpreters.test.ts
git commit -m "refactor(ai-parsing): 统一parse-unwrap-adapter链路"
```

---

### Task 4: Delete `smartNormalizer` Legacy Module

**Files:**
- Delete: `src/lib/ai/extraction/normalizers/smartNormalizer.ts`
- Delete: `src/lib/ai/extraction/normalizers/__test__/smartNormalizer.test.ts`
- Modify: references found by `rg "smartNormalizer|smartNormalize|smartDeepUnwrap|smartUnwrap"`

- [ ] **Step 1: Verify no runtime references remain**

Run: `rg -n "smartNormalizer|smartNormalize|smartDeepUnwrap|smartUnwrap" /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration/src -S`  
Expected: only legacy file itself and its tests remain.

- [ ] **Step 2: Delete legacy files**

Run:

```bash
rm /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration/src/lib/ai/extraction/normalizers/smartNormalizer.ts
rm /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration/src/lib/ai/extraction/normalizers/__test__/smartNormalizer.test.ts
```

- [ ] **Step 3: Run extraction test suite**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/lib/ai/extraction/__test__/schemaIntegration.test.ts src/lib/ai/extraction/__test__/ResumeExtractionService.test.ts src/lib/ai/extraction/__test__/JobDescriptionExtractionService.test.ts`  
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add -A src/lib/ai/extraction/normalizers src/lib/ai/extraction/__test__
git commit -m "refactor(ai-parsing): 删除smartNormalizer旧模块"
```

---

### Task 5: Introduce Unified `DisplayModel` and Route QA/Extraction to It

**Files:**
- Create: `src/renderer/domain/display/DisplayModel.ts`
- Create: `src/renderer/domain/display/adapters/mapAiAnswerToDisplayModel.ts`
- Create: `src/renderer/domain/display/adapters/mapExtractedInfoToDisplayModel.ts`
- Modify: `src/renderer/features/interview/ui/interviewContext/PrimitivesStructuredInfoCard.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/__test__/ResumeInfoCard.test.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/__test__/JobInfoCard.test.tsx`

- [ ] **Step 1: Write failing display contract test**

```ts
it('maps qa answer to display sections consumed by primitives', () => {
  const answer: AiAnswer = { summary: 'S', keyPoints: ['K1'], explanation: 'E' };
  const model = mapAiAnswerToDisplayModel(answer);
  expect(model.sections[0]?.fields[0]?.kind).toBe('text');
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/domain/display/__test__/DisplayModelAdapters.test.ts`  
Expected: FAIL because files do not exist.

- [ ] **Step 3: Implement `DisplayModel` and adapters**

```ts
export type DisplayField =
  | { kind: 'text'; key: string; label: string; value: string }
  | { kind: 'chips'; key: string; label: string; items: string[] }
  | { kind: 'timeline'; key: string; label: string; items: Record<string, unknown>[] }
  | { kind: 'table'; key: string; label: string; rows: Record<string, unknown>[] };

export interface DisplayModel {
  title?: string;
  sections: Array<{ key: string; label: string; fields: DisplayField[] }>;
}
```

- [ ] **Step 4: Update primitives card to render from `DisplayModel` entry-point path**

```ts
// Keep rendering internals in primitives, but external input is DisplayModel-derived.
const model = mapExtractedInfoToDisplayModel(data, config);
return <PrimitivesStructuredInfoCardView model={model} />;
```

- [ ] **Step 5: Run UI tests**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/features/interview/ui/interviewContext/__test__/ResumeInfoCard.test.tsx src/renderer/features/interview/ui/interviewContext/__test__/JobInfoCard.test.tsx src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx`  
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/domain/display src/renderer/features/interview/ui/interviewContext \
  src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx
git commit -m "refactor(display): 统一DisplayModel驱动primitives渲染"
```

---

### Task 6: Remove smartLayout Renderer and Keep Minimal Read-Only Config Bridge

**Files:**
- Create: `src/renderer/features/interview/ui/structuredDisplay/types.ts`
- Create: `src/renderer/features/interview/ui/structuredDisplay/config/resumeDisplayConfig.ts`
- Create: `src/renderer/features/interview/ui/structuredDisplay/config/jobDisplayConfig.ts`
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx`
- Delete: `src/renderer/features/interview/ui/smartLayout/**` (renderers + tests)

- [ ] **Step 1: Move config/types out of smartLayout with failing import test**

```ts
it('imports display config from structuredDisplay instead of smartLayout', async () => {
  const text = await fs.promises.readFile(RESUME_CARD_PATH, 'utf8');
  expect(text).toContain("structuredDisplay/config/resumeDisplayConfig");
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/features/interview/ui/interviewContext/__test__/SchemaBasedRendering.test.tsx`  
Expected: FAIL before import migration.

- [ ] **Step 3: Migrate imports and delete smartLayout renderer files**

Run:

```bash
# Move config/type ownership
mkdir -p src/renderer/features/interview/ui/structuredDisplay/config
# copy + update imports, then delete smartLayout renderer modules/tests once references hit 0
```

- [ ] **Step 4: Verify zero smartLayout runtime references**

Run: `rg -n "smartLayout|GroupedUniversalLayout|UniversalLayout" /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration/src -S`  
Expected: no runtime references, only transitional docs/comments if any.

- [ ] **Step 5: Run interview-context UI suite**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run src/renderer/features/interview/ui/interviewContext/__test__/ResumeInfoCard.test.tsx src/renderer/features/interview/ui/interviewContext/__test__/JobInfoCard.test.tsx src/renderer/features/interview/ui/interviewContext/__test__/SchemaBasedRendering.test.tsx`  
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A src/renderer/features/interview/ui/structuredDisplay \
  src/renderer/features/interview/ui/interviewContext \
  src/renderer/features/interview/ui/smartLayout
git commit -m "refactor(display): 下线smartLayout并收敛配置桥接"
```

---

### Task 7: Add Hard Guardrails to Prevent Drift

**Files:**
- Create: `scripts/check-no-legacy-ai-paths.ts`
- Create: `scripts/__test__/check-no-legacy-ai-paths.test.ts`
- Modify: `package.json` (`lint:structure`)
- Modify: `scripts/__test__/lint-structure.test.ts`

- [ ] **Step 1: Add failing guard test for forbidden imports**

```ts
it('fails when legacy ai path is imported', async () => {
  const result = await runGuardOnFixture('imports-smartlayout.ts');
  expect(result.exitCode).toBe(1);
  expect(result.stderr).toContain('legacy ai path');
});
```

- [ ] **Step 2: Run guard test to verify failure**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run scripts/__test__/check-no-legacy-ai-paths.test.ts`  
Expected: FAIL because script does not exist.

- [ ] **Step 3: Implement guard script and wire into lint**

```ts
const FORBIDDEN_PATTERNS = [
  'smartLayout/',
  'interviewContextStructuredInfo',
  '.generateAnswerResult(',
];
```

```json
"lint:structure": "tsx ./structure-check.ts && tsx ./scripts/lint-manifest-contract.ts && tsx ./scripts/check-no-legacy-ai-generate-answer.ts && tsx ./scripts/check-no-legacy-ai-paths.ts"
```

- [ ] **Step 4: Run structure lint and script tests**

Run: `pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run scripts/__test__/check-no-legacy-ai-paths.test.ts scripts/__test__/lint-structure.test.ts && pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration run lint:structure`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/check-no-legacy-ai-paths.ts scripts/__test__/check-no-legacy-ai-paths.test.ts \
  scripts/__test__/lint-structure.test.ts package.json
git commit -m "ci(ai-architecture): 新增旧链路禁入守门规则"
```

---

### Task 8: Final Verification and Cleanup Gate

**Files:**
- Modify: `docs/superpowers/specs/2026-04-05-industrial-ai-request-and-structured-display-convergence-design.md` (status + deletion checklist)
- Optional update: validation log under `docs/superpowers/` if required by team process

- [ ] **Step 1: Run full targeted regression set**

Run:

```bash
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration test --run \
  src/renderer/application/flows/ai/__test__/aiFlow.modeRouting.test.ts \
  src/renderer/application/domain/replay/ai/__test__/replayAiService.test.ts \
  src/renderer/facade/__test__/PreloadInterviewFacade.test.ts \
  src/lib/ai/parsing/unwrap/__test__/unwrapPayload.test.ts \
  src/lib/ai/__test__/resultInterpreters.test.ts \
  src/lib/ai/extraction/__test__/ResumeExtractionService.parseResult.test.ts \
  src/lib/ai/extraction/__test__/JobDescriptionExtractionService.test.ts \
  src/renderer/features/interview/ui/interviewContext/__test__/ResumeInfoCard.test.tsx \
  src/renderer/features/interview/ui/interviewContext/__test__/JobInfoCard.test.tsx \
  src/renderer/shared/ui/primitives/__test__/DataTable.test.tsx \
  scripts/__test__/check-no-legacy-ai-paths.test.ts
```

Expected: PASS all.

- [ ] **Step 2: Verify single acceptance gate metrics**

Run:

```bash
rg -n "smartLayout|smartNormalizer|interviewContextStructuredInfo" src -S
pnpm -C /Users/developer/Code/interviewer_workspace/ai-interviewer/.worktrees/universal-layout-migration run lint:structure
```

Expected: no runtime legacy refs + lint:structure PASS.

- [ ] **Step 3: Commit final convergence docs/checklist update**

```bash
git add docs/superpowers/specs/2026-04-05-industrial-ai-request-and-structured-display-convergence-design.md
git commit -m "docs(ai-architecture): 更新收口验收与下线清单"
```

---

## Spec Coverage Self-Check

1. Single entry + mode branching: covered by Task 1/2.
2. Shared parse/unwrap + mode adapter: covered by Task 3/4.
3. Keep `AiAnswer` stable and avoid naming drift: covered by Task 5 + adapter contract.
4. Unified `DisplayModel` and primitives route: covered by Task 5/6.
5. Physical deletion of legacy code: covered by Task 4/6.
6. Drift prevention guardrails: covered by Task 7.
7. Single acceptance gate evidence: covered by Task 8.

No TODO/TBD placeholders remain.
