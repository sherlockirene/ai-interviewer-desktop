# Replay Performance Hard-Cut Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 以不保留长期兼容路径的方式完成回放读取链路硬切，达成会话切换 TTI `P95 <= 300ms` 与内存稳定性目标。

**Architecture:** 采用“列表轻量 + 详情按需”的单一读链路，拆分 `ReplayCardListItem` 与 `ReplayCardDetail`，并通过 renderer 详情 LRU(5) 与请求取消/门禁防止主线程阻塞和旧响应回写。实现按两批垂直切片推进，每批均可独立验证和回滚。

**Tech Stack:** Electron IPC, TypeScript, React hooks, better-sqlite3, Vitest, pnpm

---

## 提交门禁（强制）

每一次 `git commit` 前必须通过以下门禁，任一失败不得提交：

1. `pnpm typecheck`
2. `pnpm lint`
3. 与当前改动直接相关的测试（最小相关测试集合）

执行要求：

1. 先跑相关测试，再跑 `pnpm typecheck` 与 `pnpm lint`。
2. 若失败，先修复再重跑，直到全部通过。
3. 提交说明中必须附带本次门禁通过证据（命令与结果摘要）。

---

### Task 1: 共享契约与 IPC 通道硬切

**Files:**
- Modify: `src/shared/interview-replay/types.ts`
- Modify: `src/shared/interview-replay/ipc.ts`
- Modify: `src/preload/interviewReplay/interviewReplayAPI.ts`
- Test: `src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts`

- [ ] **Step 1: 先写失败测试（新增 lite/detail IPC 断言）**

```ts
await api.listCardsLite('session-1');
await api.getCardDetail('session-1', 'card-1');

expect(invokeMock).toHaveBeenCalledWith(
  INTERVIEW_REPLAY_IPC_CHANNELS.listCardsLite,
  'session-1',
  undefined
);
expect(invokeMock).toHaveBeenCalledWith(
  INTERVIEW_REPLAY_IPC_CHANNELS.getCardDetail,
  'session-1',
  'card-1'
);
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `pnpm vitest src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts`
Expected: FAIL（`listCardsLite/getCardDetail` 未定义或通道不存在）

- [ ] **Step 3: 最小实现共享类型与 IPC 通道**

```ts
export type ReplayCardListItem = {
  cardId: string;
  interviewId: string;
  questionText: string;
  createdAt: number;
  answerStatus?: 'partial';
};

export type ReplayCardDetail = {
  cardId: string;
  interviewId: string;
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  reasoning?: string;
  metadata?: Record<string, unknown>;
  inputImages?: string[];
  finalTokenUsage?: { input: number; output: number };
  provider?: { id: string; displayName: string };
  performance?: {
    totalDurationMs: number;
    streamDeltaCount: number;
    streamFallbackOccurred: boolean;
  };
};
```

```ts
export const INTERVIEW_REPLAY_IPC_CHANNELS = {
  listSessions: 'interview-replay:list-sessions',
  getSession: 'interview-replay:get-session',
  upsertSession: 'interview-replay:upsert-session',
  updateSession: 'interview-replay:update-session',
  deleteSession: 'interview-replay:delete-session',
  upsertCard: 'interview-replay:upsert-card',
  updateCard: 'interview-replay:update-card',
  listCardsLite: 'interview-replay:list-cards-lite',
  getCardDetail: 'interview-replay:get-card-detail',
} as const;
```

- [ ] **Step 4: 最小实现 preload API 新方法并保留编译通过**

```ts
listCardsLite: (interviewId: string, query?: InterviewCardQuery) =>
  ipcRenderer.invoke(
    INTERVIEW_REPLAY_IPC_CHANNELS.listCardsLite,
    interviewId,
    query
  ),
getCardDetail: (interviewId: string, cardId: string) =>
  ipcRenderer.invoke(
    INTERVIEW_REPLAY_IPC_CHANNELS.getCardDetail,
    interviewId,
    cardId
  ),
```

- [ ] **Step 5: 运行测试确认 GREEN**

Run: `pnpm vitest src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/shared/interview-replay/types.ts src/shared/interview-replay/ipc.ts src/preload/interviewReplay/interviewReplayAPI.ts src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts
git commit -m "feat(replay-ipc): 增加轻量列表与详情读取契约"
```

### Task 2: Main 存储层实现 lite/detail 查询

**Files:**
- Modify: `src/main/interviewReplay/replayStoreListQueries.ts`
- Modify: `src/main/interviewReplay/replayMappers.ts`
- Modify: `src/main/interviewReplay/InterviewReplayStore.ts`
- Modify: `src/main/interviewReplay/registerInterviewReplayIpc.ts`
- Test: `src/main/interviewReplay/__test__/InterviewReplayStore.test.ts`

- [ ] **Step 1: 先写失败测试（Store 支持 lite 与 detail）**

```ts
const cardsLite = await store.listCardsLite('session-1');
expect(cardsLite[0]).toMatchObject({
  cardId: 'card-1',
  questionText: 'How to scale?',
});
expect((cardsLite[0] as Record<string, unknown>).answerText).toBeUndefined();

const detail = await store.getCardDetail('session-1', 'card-1');
expect(detail?.summary).toBeDefined();
expect(detail?.metadata).toBeDefined();
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `pnpm vitest src/main/interviewReplay/__test__/InterviewReplayStore.test.ts`
Expected: FAIL（`listCardsLite/getCardDetail` 未实现）

- [ ] **Step 3: 最小实现 Query 与 Mapper**

```ts
export const selectCardLiteRows = (
  db: Database.Database,
  interviewId: string,
  query: InterviewCardQuery = {}
): Record<string, unknown>[] => {
  const normalized = normalizeCardQuery(query);
  const stmt = db.prepare(
    `SELECT cardId, interviewId, questionText, createdAt, metadata
     FROM Cards
     WHERE interviewId = ?
     ORDER BY createdAt ASC
     LIMIT ? OFFSET ?`
  );
  return stmt.all(
    interviewId,
    normalized.pageSize,
    (normalized.page - 1) * normalized.pageSize
  ) as Record<string, unknown>[];
};

export const selectCardDetailRow = (
  db: Database.Database,
  interviewId: string,
  cardId: string
): Record<string, unknown> | undefined => {
  const stmt = db.prepare(
    `SELECT cardId, interviewId, summary, metadata, inputImages,
            finalTokenUsage, provider, performance
     FROM Cards
     WHERE interviewId = ? AND cardId = ?`
  );
  return stmt.get(interviewId, cardId) as Record<string, unknown> | undefined;
};
```

```ts
export const rowToCardListItem = (row: Record<string, unknown>) => ({
  cardId: String(row.cardId),
  interviewId: String(row.interviewId),
  questionText: String(row.questionText),
  createdAt: Number(row.createdAt),
  answerStatus:
    (parseJsonObject(row.metadata, {}) as Record<string, unknown>).answerStatus ===
    'partial'
      ? 'partial'
      : undefined,
});
```

- [ ] **Step 4: 最小实现 Store + IPC handler**

```ts
listCardsLite: async (interviewId, query = {}) => {
  const rows = selectCardLiteRows(db, interviewId, query);
  return rows.map(rowToCardListItem);
},
getCardDetail: async (interviewId, cardId) => {
  const row = selectCardDetailRow(db, interviewId, cardId);
  return row ? rowToCardDetail(row) : null;
},
```

- [ ] **Step 5: 运行测试确认 GREEN**

Run: `pnpm vitest src/main/interviewReplay/__test__/InterviewReplayStore.test.ts`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/main/interviewReplay/replayStoreListQueries.ts src/main/interviewReplay/replayMappers.ts src/main/interviewReplay/InterviewReplayStore.ts src/main/interviewReplay/registerInterviewReplayIpc.ts src/main/interviewReplay/__test__/InterviewReplayStore.test.ts
git commit -m "feat(replay-store): 落地轻量列表与详情查询路径"
```

### Task 3: Facade 与应用层读取路径替换

**Files:**
- Modify: `src/renderer/facade/domain/InterviewReplayFacade.ts`
- Modify: `src/renderer/facade/preload/PreloadInterviewReplayFacade.ts`
- Modify: `src/renderer/application/types/InterviewReplayTypes.ts`
- Modify: `src/renderer/application/domain/replay/crud/read/replayCrud.read.ts`
- Create: `src/renderer/application/domain/replay/crud/read/__test__/replayCrud.read.selectSessionLite.test.ts`

- [ ] **Step 1: 先写失败测试（selectSession 先拉 lite，再拉 active detail）**

```ts
await selectSession({ facade, logger, state, sessionId: 'session-1' });

expect(facade.listCardsLite).toHaveBeenCalledWith('session-1', { query: '' });
expect(facade.getCardDetail).toHaveBeenCalledWith('session-1', 'card-2');

expect(state.getViewState().cardsStatus).toBe('ready');
expect(state.getViewState().activeCardDetailStatus).toBe('ready');
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `pnpm vitest src/renderer/application/domain/replay/crud/read/__test__/replayCrud.read.selectSessionLite.test.ts`
Expected: FAIL（facade/state 字段未切换）

- [ ] **Step 3: 最小实现 Facade 接口与 State 类型**

```ts
export interface InterviewReplayFacade {
  listSessions: (query?: InterviewListQuery) => Promise<InterviewSession[]>;
  getSession: (id: string) => Promise<InterviewSession | null>;
  listCardsLite: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<ReplayCardListItem[]>;
  getCardDetail: (
    interviewId: string,
    cardId: string
  ) => Promise<ReplayCardDetail | null>;
}
```

```ts
export type InterviewReplayViewState = {
  status: ReplayLoadStatus;
  sessions: InterviewSession[];
  selectedSessionId: string | null;
  selectedSession: InterviewSession | null;
  cards: ReplayCardListItem[];
  cardsStatus: ReplayLoadStatus;
  sessionQuery: string;
  cardQuery: string;
  activeCardDetail: ReplayCardDetail | null;
  activeCardDetailStatus: 'idle' | 'loading' | 'ready' | 'error';
  errorMessage?: string;
};
```

- [ ] **Step 4: 最小实现 selectSession 新流程**

```ts
const cards = await facade.listCardsLite(sessionId, {
  query: viewState.cardQuery,
});
const fallbackCardId = cards.length > 0 ? cards[cards.length - 1].cardId : null;

state.setViewState({ cards, cardsStatus: 'ready', activeCardDetailStatus: 'loading' });

if (fallbackCardId) {
  const detail = await facade.getCardDetail(sessionId, fallbackCardId);
  state.setViewState({
    activeCardDetail: detail,
    activeCardDetailStatus: detail ? 'ready' : 'error',
  });
}
```

- [ ] **Step 5: 运行测试确认 GREEN**

Run: `pnpm vitest src/renderer/application/domain/replay/crud/read/__test__/replayCrud.read.selectSessionLite.test.ts`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/renderer/facade/domain/InterviewReplayFacade.ts src/renderer/facade/preload/PreloadInterviewReplayFacade.ts src/renderer/application/types/InterviewReplayTypes.ts src/renderer/application/domain/replay/crud/read/replayCrud.read.ts src/renderer/application/domain/replay/crud/read/__test__/replayCrud.read.selectSessionLite.test.ts
git commit -m "refactor(replay-read): 切换到轻量列表加详情按需读取"
```

### Task 4: 详情缓存与并发取消门禁

**Files:**
- Create: `src/renderer/features/replay/hooks/useReplayCardDetailLoader.ts`
- Create: `src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx`
- Modify: `src/renderer/features/replay/hooks/useInterviewReplayState.ts`

- [ ] **Step 1: 先写失败测试（LRU=5 + 旧请求取消/门禁）**

```ts
it('keeps only 5 details in LRU cache', async () => {
  const loader = createDetailLoader({ loadDetail });
  await loader.load('s-1', 'c-1');
  await loader.load('s-1', 'c-2');
  await loader.load('s-1', 'c-3');
  await loader.load('s-1', 'c-4');
  await loader.load('s-1', 'c-5');
  await loader.load('s-1', 'c-6');

  expect(loader.cacheKeys()).toEqual(['c-2', 'c-3', 'c-4', 'c-5', 'c-6']);
});

it('drops stale detail response after rapid card switch', async () => {
  const deferredA = createDeferred<ReplayCardDetail | null>();
  const deferredB = createDeferred<ReplayCardDetail | null>();
  loadDetail.mockImplementation((_, cardId) =>
    cardId === 'card-A' ? deferredA.promise : deferredB.promise
  );

  const loader = createDetailLoader({ loadDetail });
  const first = loader.load('s-1', 'card-A');
  const second = loader.load('s-1', 'card-B');

  deferredB.resolve({ cardId: 'card-B', interviewId: 's-1', summary: 'B' });
  deferredA.resolve({ cardId: 'card-A', interviewId: 's-1', summary: 'A' });
  await Promise.all([first, second]);

  expect(loader.getActiveDetail()?.cardId).toBe('card-B');
});
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `pnpm vitest src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx`
Expected: FAIL（hook 不存在或行为不满足）

- [ ] **Step 3: 最小实现独立 detail loader hook**

```ts
export const useReplayCardDetailLoader = (deps: {
  loadDetail: (sessionId: string, cardId: string) => Promise<ReplayCardDetail | null>;
}) => {
  const cacheRef = useRef<Map<string, ReplayCardDetail>>(new Map());
  const requestIdRef = useRef(0);
  const [activeDetail, setActiveDetail] = useState<ReplayCardDetail | null>(null);

  const load = useCallback(async (sessionId: string, cardId: string) => {
    const requestId = ++requestIdRef.current;
    const cached = cacheRef.current.get(cardId);
    if (cached) {
      setActiveDetail(cached);
      return cached;
    }
    const detail = await deps.loadDetail(sessionId, cardId);
    if (requestId !== requestIdRef.current) {
      return null;
    }
    if (detail) {
      cacheRef.current.set(cardId, detail);
      if (cacheRef.current.size > 5) {
        const firstKey = cacheRef.current.keys().next().value;
        if (firstKey) cacheRef.current.delete(firstKey);
      }
    }
    setActiveDetail(detail);
    return detail;
  }, [deps]);

  const clearSessionCache = useCallback(() => {
    cacheRef.current.clear();
    setActiveDetail(null);
  }, []);

  return { load, clearSessionCache, activeDetail };
};
```

- [ ] **Step 4: 在 useInterviewReplayState 仅做最小接线**

```ts
const { load, clearSessionCache } = useReplayCardDetailLoader({
  loadDetail: runtime.service.getCardDetail,
});
```

- [ ] **Step 5: 运行测试确认 GREEN**

Run: `pnpm vitest src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/renderer/features/replay/hooks/useReplayCardDetailLoader.ts src/renderer/features/replay/hooks/__tests__/useReplayCardDetailLoader.test.tsx src/renderer/features/replay/hooks/useInterviewReplayState.ts
git commit -m "feat(replay-detail): 增加详情缓存与并发取消门禁"
```

### Task 5: Overlay 映射与时间线推导降本

**Files:**
- Modify: `src/renderer/features/replay/model/replayOverlayViewModel.ts`
- Modify: `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts`
- Test: `src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts`
- Test: `src/renderer/features/interview/ui/interviewOverlay/__test__/useInterviewOverlayCards.test.tsx`

- [ ] **Step 1: 先写失败测试（不再依赖全量重字段，状态语义不回归）**

```ts
expect(next.cards?.all[0]?.answer).toBeUndefined();
expect(next.cards?.all[0]?.answerStatus).toBe('partial');
expect(next.cards?.activeCardId).toBe('card-2');
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `pnpm vitest src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts src/renderer/features/interview/ui/interviewOverlay/__test__/useInterviewOverlayCards.test.tsx`
Expected: FAIL（映射仍依赖旧结构）

- [ ] **Step 3: 最小实现映射拆分（timeline 与 detail）**

```ts
const cardModels = cards.map(card => ({
  cardId: card.cardId,
  questionText: card.questionText,
  answer: card.cardId === resolvedActiveCardId ? toAnswerFromDetail(activeCardDetail, aiState) : undefined,
  answerStatus: card.answerStatus,
  isActive: card.cardId === resolvedActiveCardId,
}));
```

- [ ] **Step 4: 简化 timeline 依赖与推导路径**

```ts
const timelineItems = useMemo(() => cards.map(toTimelineStatus), [
  cards,
  aiStateByCardId,
  aiState?.status,
  aiState?.cardId,
  viewState.status,
]);
```

- [ ] **Step 5: 运行测试确认 GREEN**

Run: `pnpm vitest src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts src/renderer/features/interview/ui/interviewOverlay/__test__/useInterviewOverlayCards.test.tsx`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/renderer/features/replay/model/replayOverlayViewModel.ts src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts src/renderer/features/interview/ui/interviewOverlay/__test__/useInterviewOverlayCards.test.tsx
git commit -m "refactor(replay-overlay): 分离时间线映射与详情渲染路径"
```

### Task 6: 生命周期清理与性能验收脚本

**Files:**
- Modify: `src/renderer/features/replay/hooks/useReplayOverlayAiState.ts`
- Create: `scripts/replay-switch-tti-benchmark.ts`
- Create: `scripts/__test__/replay-switch-tti-benchmark.test.ts`

- [ ] **Step 1: 先写失败测试（会话切换触发清理 + 基准脚本输出格式）**

```ts
expect(cleanupOrchestratorForCard).toHaveBeenCalled();
expect(report.p95Ms).toBeLessThanOrEqual(300);
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `pnpm vitest src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.cleanup.test.tsx scripts/__test__/replay-switch-tti-benchmark.test.ts`
Expected: FAIL（未按新会话边界清理/基准脚本缺失）

- [ ] **Step 3: 最小实现会话边界清理与 benchmark 脚本**

```ts
const cleanupBySession = (sessionCardIds: string[]) => {
  const keep = new Set(sessionCardIds);
  for (const cardId of getGlobalOrchestrators().keys()) {
    if (!keep.has(cardId)) cleanupOrchestratorForCard(cardId);
  }
};
```

```ts
console.log(JSON.stringify({ p95Ms, p99Ms, samples: durations }));
```

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `pnpm vitest src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.cleanup.test.tsx scripts/__test__/replay-switch-tti-benchmark.test.ts`
Expected: PASS

- [ ] **Step 5: 运行全链路回归与门禁验证**

Run: `pnpm vitest src/main/interviewReplay/__test__/InterviewReplayStore.test.ts src/preload/interviewReplay/__test__/interviewReplayAPI.test.ts src/renderer/features/replay/model/__test__/replayOverlayViewModel.test.ts src/renderer/features/interview/ui/interviewOverlay/__test__/useInterviewOverlayCards.test.tsx src/renderer/features/replay/hooks/__tests__/useReplayOverlayAiState.cleanup.test.tsx src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx`
Expected: PASS

Run: `pnpm tsx scripts/replay-switch-tti-benchmark.ts`
Expected: 输出 JSON，且 `p95Ms <= 300`、`p99Ms <= 450`

- [ ] **Step 6: 提交**

```bash
git add src/renderer/features/replay/hooks/useReplayOverlayAiState.ts scripts/replay-switch-tti-benchmark.ts scripts/__test__/replay-switch-tti-benchmark.test.ts
git commit -m "test(replay-perf): 增加会话切换性能门禁与清理验证"
```

### Task 7: 全量验证与收口说明

**Files:**
- Modify: `docs/superpowers/specs/2026-04-18-replay-performance-architecture-design.md`
- Create: `docs/superpowers/specs/2026-04-18-replay-performance-validation.md`

- [ ] **Step 1: 记录 RED->GREEN 证据（每个关键测试）**

```md
- replayCrud.read.selectSessionLite.test.ts: RED(缺失 listCardsLite) -> GREEN
- useReplayCardDetailLoader.test.tsx: RED(旧请求回写) -> GREEN
```

- [ ] **Step 2: 运行最终验证命令并记录输出摘要**

Run: `pnpm vitest`
Expected: PASS（0 fail）

Run: `pnpm typecheck`
Expected: PASS

Run: `pnpm lint`
Expected: PASS

- [ ] **Step 3: 完成收口提交**

```bash
git add docs/superpowers/specs/2026-04-18-replay-performance-architecture-design.md docs/superpowers/specs/2026-04-18-replay-performance-validation.md
git commit -m "docs(replay-perf): 补充性能验收与红绿证据"
```

## File Size and Split Recommendation

1. `src/renderer/features/replay/hooks/useInterviewReplayState.ts` 已超过 300 行且职责混合。
   - Split decision: 本计划不新增复杂逻辑到该文件，改为新建
     `useReplayCardDetailLoader.ts` 并做最小接线。
2. `src/renderer/features/interview/ui/interviewOverlay/useInterviewOverlayCards.ts`
   复杂度高。
   - Split decision: 将时间线状态推导函数抽离为纯函数模块（如
     `timelineStatus.ts`）以降低 hook 认知负担。
3. 若实现过程中任一文件接近或超过 500 行，立即停止继续堆叠逻辑，
   先拆分后再继续实现。
