# Control Plane Lifecycle Unification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 AI 问答、embedding、STT server source 的控制面刷新重放与计费生命周期统一到一套 preload 基础设施，并为未来 server-managed OCR 保留可测试扩展点。

**Architecture:** 新增 `src/preload/controlPlane` 作为控制面唯一基础设施：`ControlPlaneClient` 负责 access token 注入、过期识别、refresh 去重后的单次重放；`MeteredOperationLifecycle` 负责 `reserve -> authorize -> provider -> report -> settle/cancel` 固定顺序。AI、embedding、STT 只构造 descriptor 和 provider executor，不再层层透传 `refreshSessionOnce`。

**Tech Stack:** TypeScript, Electron preload, Vitest, pnpm, Biome

---

## Scope Check

本计划只覆盖 `ai-interviewer` 子仓 preload 控制面重构，不改后端接口、不改 UI、不改变 provider 能力矩阵和计费策略。

必须保持的产品语义：

- reserve 或 authorize 失败时 provider 不执行。
- 只重放控制面请求，不重放 provider 数据面请求。
- BYOK、本地 OCR、本地模型不被强行纳入 server-managed 控制面。
- refresh 失败仍进入现有 auth required / session invalid 产品态。
- 迁移完成后删除旧的分散刷新传参和重复生命周期生产路径。

## File Structure

- Create: `src/preload/controlPlane/client/controlPlaneTypes.ts`  
  定义通用控制面请求、刷新、错误识别、headers、HTTP 依赖类型。
- Create: `src/preload/controlPlane/client/controlPlaneError.ts`  
  统一识别 refreshable control-plane errors。
- Create: `src/preload/controlPlane/client/controlPlaneClient.ts`  
  实现 token 注入、请求执行、token 过期后 refresh + replay once。
- Create: `src/preload/controlPlane/metered/meteredOperationDescriptor.ts`  
  定义 AI、embedding、STT、未来 OCR 共用的 operation descriptor。
- Create: `src/preload/controlPlane/metered/meteredOperationLifecycle.ts`  
  固定执行 reserve、authorize、provider、report、settle/cancel。
- Create: `src/preload/controlPlane/__test__/controlPlaneClient.test.ts`  
  覆盖正常请求、过期重放、refresh 失败、并发 refresh、单次重放上限。
- Create: `src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts`  
  覆盖固定顺序、失败阻断、provider 不重放、report/settle 过期重放。
- Modify: `src/preload/ai/controlPlane/authenticatedControlPlaneRequest.ts`  
  收敛为兼容导出或删除调用方后移除。
- Modify: `src/preload/ai/usage/aiUsageReserve.ts`  
  删除内部 refresh 包装，改为单次 reserve request 或由 `ControlPlaneClient` 调用。
- Modify: `src/preload/ai/egress/aiEgressAuthorize.ts`  
  删除内部 refresh 包装，改为单次 authorize request 或由 `ControlPlaneClient` 调用。
- Modify: `src/preload/ai/egress/aiEgressReport.ts`  
  删除内部 refresh 包装，保留 report payload 与错误映射语义。
- Modify: `src/preload/ai/usage/aiUsageSettle.ts`  
  删除内部 refresh 包装，保留 settle payload 与 fallback 语义。
- Modify: `src/preload/ai/usage/aiUsageCancel.ts`  
  删除内部 refresh 包装，保留 cancel payload 与 fallback 语义。
- Modify: `src/preload/ai/request/aiGenerateAnswerControlPlane.ts`  
  迁移 AI 问答 prepare 阶段到 `MeteredOperationLifecycle`。
- Modify: `src/preload/ai/request/aiGenerateAnswerFinalize.ts`  
  删除重复 finalize 控制面编排，保留 AI 结果归一化。
- Modify: `src/preload/ai/request/aiGenerateEmbedding.ts`  
  迁移 embedding 到统一 lifecycle，并保留 BYOK/本地路径跳过语义。
- Modify: `src/preload/stt/controlPlane/prepare.ts`  
  迁移 STT server source prepare 到统一 lifecycle。
- Modify: `src/preload/stt/controlPlane/finalize.ts`  
  删除重复 finalize 控制面编排，保留 STT usage 计算与结果归一化。
- Modify: `src/preload/stt/controlPlane/types.ts`  
  删除 `refreshSessionOnce` 业务透传字段，保留 provider 构造输入。
- Modify: `src/preload/api.ts`  
  在组合根创建 `ControlPlaneClient`，只在这里接入 `auth.refreshSession`。
- Modify: `src/preload/__test__/api.test.ts`  
  断言 composition root 注入控制面 client，而不是向功能模块层层传刷新函数。
- Create: `src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts`  
  断言 `refreshSessionOnce` 只出现在组合根、控制面基础设施、测试文件中。
- Modify: `src/preload/ocr/__test__/ocrAPI.test.ts`  
  加本地 OCR 不接入控制面的回归测试。

## Implementation Rules

- 每个 task 必须先写红测并运行失败，再实现最小代码转绿。
- 每个 task 独立提交，提交信息使用中文格式，例如 `feat(control-plane): 增加控制面客户端`。
- 所有命令使用非 watch 模式。
- 禁止在 provider executor 中导入 `ControlPlaneClient`。
- 禁止在新日志中记录完整 prompt、音频、OCR 图片、secret、临时 provider credential。

---

### Task 1: Add ControlPlaneClient Red Tests

**Files:**
- Create: `src/preload/controlPlane/__test__/controlPlaneClient.test.ts`

- [ ] **Step 1: Write failing tests for refresh replay**

Create `src/preload/controlPlane/__test__/controlPlaneClient.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { AppError } from 'shared/appError';
import { createControlPlaneClient } from '../client/controlPlaneClient';

const createAuthStore = () => {
  let accessToken = 'expired-token';
  return {
    getTokenState: vi.fn(() => ({ accessToken })),
    getSnapshot: vi.fn(() => ({
      status: 'authenticated',
      deviceId: 'device-1',
    })),
    setAccessToken: (next: string) => {
      accessToken = next;
    },
  };
};

describe('createControlPlaneClient', () => {
  it('injects auth headers and calls the request once when token is valid', async () => {
    const authStore = createAuthStore();
    const request = vi.fn().mockResolvedValue({ ok: true });
    const refreshSessionOnce = vi.fn();
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    const result = await client.request({
      operationName: 'usage.reserve',
      execute: request,
    });

    expect(result).toEqual({ ok: true });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith({
      headers: {
        Authorization: 'Bearer expired-token',
        'x-device-id': 'device-1',
      },
      attempt: 1,
    });
    expect(refreshSessionOnce).not.toHaveBeenCalled();
  });

  it('refreshes and replays the same control-plane request once after token_expired', async () => {
    const authStore = createAuthStore();
    const request = vi
      .fn()
      .mockRejectedValueOnce({
        code: 'fatal',
        reason: 'token_expired',
      } satisfies AppError)
      .mockResolvedValueOnce({ ok: true });
    const refreshSessionOnce = vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    });
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    const result = await client.request({
      operationName: 'egress.authorize',
      execute: request,
    });

    expect(result).toEqual({ ok: true });
    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toEqual({
      headers: {
        Authorization: 'Bearer fresh-token',
        'x-device-id': 'device-1',
      },
      attempt: 2,
    });
  });

  it('does not replay forever when the replayed request is still unauthorized', async () => {
    const authStore = createAuthStore();
    const error = { code: 'fatal', reason: 'token_expired' } satisfies AppError;
    const request = vi.fn().mockRejectedValue(error);
    const refreshSessionOnce = vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    });
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });

    await expect(
      client.request({
        operationName: 'usage.reserve',
        execute: request,
      })
    ).rejects.toEqual(error);

    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('shares one refresh promise across concurrent expired requests', async () => {
    const authStore = createAuthStore();
    const refreshSessionOnce = vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    });
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce,
    });
    const makeExpiredThenSuccess = () =>
      vi
        .fn()
        .mockRejectedValueOnce({
          code: 'fatal',
          reason: 'token_expired',
        } satisfies AppError)
        .mockResolvedValueOnce({ ok: true });

    const reserve = makeExpiredThenSuccess();
    const authorize = makeExpiredThenSuccess();

    await Promise.all([
      client.request({ operationName: 'usage.reserve', execute: reserve }),
      client.request({ operationName: 'egress.authorize', execute: authorize }),
    ]);

    expect(refreshSessionOnce).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(2);
  });

  it('does not call the request when no access token exists', async () => {
    const authStore = {
      getTokenState: vi.fn(() => null),
      getSnapshot: vi.fn(() => ({ status: 'anonymous' })),
    };
    const request = vi.fn();
    const client = createControlPlaneClient({
      authStore,
      refreshSessionOnce: vi.fn(),
    });

    await expect(
      client.request({
        operationName: 'usage.reserve',
        execute: request,
      })
    ).rejects.toEqual({
      code: 'permission_denied',
      reason: 'auth_required',
    });
    expect(request).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the new tests and confirm red**

Run:

```bash
pnpm exec vitest --run src/preload/controlPlane/__test__/controlPlaneClient.test.ts --silent --reporter=dot
```

Expected: FAIL with import error for `../client/controlPlaneClient`.

- [ ] **Step 3: Commit red tests**

```bash
git add src/preload/controlPlane/__test__/controlPlaneClient.test.ts
git commit -m "test(control-plane): 增加控制面客户端红测"
```

---

### Task 2: Implement ControlPlaneClient

**Files:**
- Create: `src/preload/controlPlane/client/controlPlaneTypes.ts`
- Create: `src/preload/controlPlane/client/controlPlaneError.ts`
- Create: `src/preload/controlPlane/client/controlPlaneClient.ts`
- Modify: `src/preload/ai/controlPlane/authenticatedControlPlaneRequest.ts`

- [ ] **Step 1: Add shared control-plane types**

Create `src/preload/controlPlane/client/controlPlaneTypes.ts`:

```ts
// Shared types for authenticated preload control-plane requests.
import type { AppError } from 'shared/appError';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';

export type RefreshSessionOnce = () => Promise<unknown>;

export type ControlPlaneHeaders = {
  Authorization: string;
  'x-device-id'?: string;
};

export type ControlPlaneAttempt = {
  headers: ControlPlaneHeaders;
  attempt: 1 | 2;
};

export type ControlPlaneRequestInput<T> = {
  operationName: string;
  execute: (attempt: ControlPlaneAttempt) => Promise<T>;
  shouldRefreshResult?: (result: T) => boolean;
};

export type ControlPlaneClient = {
  request: <T>(input: ControlPlaneRequestInput<T>) => Promise<T>;
};

export type ControlPlaneClientDeps = {
  authStore?: AuthSessionStore;
  refreshSessionOnce: RefreshSessionOnce;
};

export type AuthRequiredError = AppError & {
  reason: 'auth_required';
};
```

- [ ] **Step 2: Add refreshable error recognition**

Create `src/preload/controlPlane/client/controlPlaneError.ts`:

```ts
// Error helpers for deciding whether a control-plane request can refresh.
import type { AppError } from 'shared/appError';

const REFRESHABLE_REASONS = new Set([
  'token_expired',
  'unauthorized',
  'session_invalid',
]);

export const asAppError = (error: unknown): AppError | null => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  ) {
    return error as AppError;
  }
  return null;
};

export const isRefreshableControlPlaneError = (
  error: AppError | undefined
): boolean =>
  !!error &&
  (error.code === 'fatal' || error.code === 'permission_denied') &&
  typeof error.reason === 'string' &&
  REFRESHABLE_REASONS.has(error.reason);
```

- [ ] **Step 3: Implement the client with in-flight refresh sharing**

Create `src/preload/controlPlane/client/controlPlaneClient.ts`:

```ts
// Authenticated control-plane client with single refresh and one replay.
import {
  asAppError,
  isRefreshableControlPlaneError,
} from './controlPlaneError';
import type {
  AuthRequiredError,
  ControlPlaneAttempt,
  ControlPlaneClient,
  ControlPlaneClientDeps,
  ControlPlaneHeaders,
  ControlPlaneRequestInput,
} from './controlPlaneTypes';

const buildAuthHeaders = (
  deps: ControlPlaneClientDeps
): ControlPlaneHeaders => {
  const tokenState = deps.authStore?.getTokenState();
  const session = deps.authStore?.getSnapshot();
  if (!tokenState?.accessToken) {
    throw {
      code: 'permission_denied',
      reason: 'auth_required',
    } satisfies AuthRequiredError;
  }
  const headers: ControlPlaneHeaders = {
    Authorization: `Bearer ${tokenState.accessToken}`,
  };
  if (session?.deviceId) {
    headers['x-device-id'] = session.deviceId;
  }
  return headers;
};

export const createControlPlaneClient = (
  deps: ControlPlaneClientDeps
): ControlPlaneClient => {
  let refreshInFlight: Promise<unknown> | null = null;

  const refreshOnce = async (): Promise<void> => {
    if (!refreshInFlight) {
      refreshInFlight = deps.refreshSessionOnce().finally(() => {
        refreshInFlight = null;
      });
    }
    await refreshInFlight;
  };

  const runAttempt = async <T>(
    input: ControlPlaneRequestInput<T>,
    attempt: 1 | 2
  ): Promise<T> => {
    const requestAttempt: ControlPlaneAttempt = {
      headers: buildAuthHeaders(deps),
      attempt,
    };
    return input.execute(requestAttempt);
  };

  return {
    request: async <T>(input: ControlPlaneRequestInput<T>): Promise<T> => {
      try {
        const first = await runAttempt(input, 1);
        if (!input.shouldRefreshResult?.(first)) {
          return first;
        }
      } catch (error) {
        const appError = asAppError(error);
        if (!isRefreshableControlPlaneError(appError ?? undefined)) {
          throw error;
        }
      }

      await refreshOnce();
      return runAttempt(input, 2);
    },
  };
};
```

- [ ] **Step 4: Keep old import path as a thin compatibility wrapper**

Replace `src/preload/ai/controlPlane/authenticatedControlPlaneRequest.ts` with:

```ts
// Compatibility exports for legacy AI imports during control-plane migration.
import type { AppError } from 'shared/appError';
import {
  asAppError,
  isRefreshableControlPlaneError,
} from 'preload/controlPlane/client/controlPlaneError';
import type { RefreshSessionOnce } from 'preload/controlPlane/client/controlPlaneTypes';

export type { RefreshSessionOnce };
export { isRefreshableControlPlaneError };

export const withControlPlaneRefresh = async <T>(input: {
  refreshSessionOnce?: RefreshSessionOnce;
  attempt: () => Promise<T>;
  shouldRefreshResult?: (result: T) => boolean;
}): Promise<T> => {
  if (!input.refreshSessionOnce) {
    return input.attempt();
  }
  try {
    const first = await input.attempt();
    if (!input.shouldRefreshResult?.(first)) {
      return first;
    }
  } catch (error) {
    const appError = asAppError(error) as AppError | null;
    if (!isRefreshableControlPlaneError(appError ?? undefined)) {
      throw error;
    }
  }
  await input.refreshSessionOnce();
  return input.attempt();
};
```

- [ ] **Step 5: Run control-plane client tests and confirm green**

```bash
pnpm exec vitest --run src/preload/controlPlane/__test__/controlPlaneClient.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 6: Commit implementation**

```bash
git add \
  src/preload/controlPlane/client/controlPlaneTypes.ts \
  src/preload/controlPlane/client/controlPlaneError.ts \
  src/preload/controlPlane/client/controlPlaneClient.ts \
  src/preload/ai/controlPlane/authenticatedControlPlaneRequest.ts
git commit -m "feat(control-plane): 增加控制面客户端"
```

---

### Task 3: Add MeteredOperationLifecycle Red Tests

**Files:**
- Create: `src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts`

- [ ] **Step 1: Write failing lifecycle tests**

Create `src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { AppError } from 'shared/appError';
import { runMeteredOperation } from '../metered/meteredOperationLifecycle';
import type { MeteredOperationDescriptor } from '../metered/meteredOperationDescriptor';

const descriptor: MeteredOperationDescriptor = {
  domain: 'ai',
  providerType: 'LLM',
  providerId: 'aliyun',
  operation: 'interview_answer',
  model: 'qwen-plus',
  mode: 'direct',
  isServerManaged: true,
  reserve: {
    usageUnit: 'tokens',
    usageQuantity: 1000,
    expiresInSeconds: 60,
    idempotencyKeyPrefix: 'ai-reserve',
  },
  authorize: {
    requestDigest: 'digest-1',
    requestedTtlSeconds: 60,
  },
};

const createControlPlane = () => ({
  reserve: vi.fn().mockResolvedValue({
    usageIntentId: 'usage-1',
    traceId: 'trace-1',
  }),
  authorize: vi.fn().mockResolvedValue({
    egressTicket: 'ticket-1',
    nonce: 'nonce-1',
    expiresAt: '2026-05-20T00:00:00.000Z',
    providerAuth: { delivery: 'none' as const },
  }),
  report: vi.fn().mockResolvedValue({ ok: true }),
  settle: vi.fn().mockResolvedValue({ ok: true }),
  cancel: vi.fn().mockResolvedValue({ ok: true }),
});

describe('runMeteredOperation', () => {
  it('runs reserve authorize provider report settle in order', async () => {
    const events: string[] = [];
    const controlPlane = createControlPlane();
    controlPlane.reserve.mockImplementation(async () => {
      events.push('reserve');
      return { usageIntentId: 'usage-1', traceId: 'trace-1' };
    });
    controlPlane.authorize.mockImplementation(async () => {
      events.push('authorize');
      return {
        egressTicket: 'ticket-1',
        nonce: 'nonce-1',
        expiresAt: '2026-05-20T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      };
    });
    const executeProvider = vi.fn(async () => {
      events.push('provider');
      return {
        value: 'answer',
        providerRequestId: 'provider-1',
        usage: { inputTokens: 10, outputTokens: 20 },
      };
    });
    controlPlane.report.mockImplementation(async () => {
      events.push('report');
      return { ok: true };
    });
    controlPlane.settle.mockImplementation(async () => {
      events.push('settle');
      return { ok: true };
    });

    const result = await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(result.value).toBe('answer');
    expect(events).toEqual([
      'reserve',
      'authorize',
      'provider',
      'report',
      'settle',
    ]);
  });

  it('does not call provider when reserve fails', async () => {
    const controlPlane = createControlPlane();
    const error = { code: 'fatal', reason: 'insufficient_balance' } satisfies AppError;
    controlPlane.reserve.mockRejectedValue(error);
    const executeProvider = vi.fn();

    await expect(
      runMeteredOperation({ descriptor, controlPlane, executeProvider })
    ).rejects.toEqual(error);

    expect(executeProvider).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
  });

  it('does not call provider when authorize fails and cancels the reserved intent', async () => {
    const controlPlane = createControlPlane();
    const error = { code: 'fatal', reason: 'usage_intent_expired' } satisfies AppError;
    controlPlane.authorize.mockRejectedValue(error);
    const executeProvider = vi.fn();

    await expect(
      runMeteredOperation({ descriptor, controlPlane, executeProvider })
    ).rejects.toEqual(error);

    expect(executeProvider).not.toHaveBeenCalled();
    expect(controlPlane.cancel).toHaveBeenCalledWith(
      expect.objectContaining({ usageIntentId: 'usage-1' })
    );
  });

  it('does not replay provider when report or settle is replayed by the control-plane client', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      value: 'answer',
      providerRequestId: 'provider-1',
      usage: { inputTokens: 1, outputTokens: 1 },
    }));

    await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(executeProvider).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
  });

  it('skips server control-plane when descriptor is not server managed', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      value: 'local result',
      providerRequestId: 'local-provider',
    }));

    const result = await runMeteredOperation({
      descriptor: { ...descriptor, isServerManaged: false },
      controlPlane,
      executeProvider,
    });

    expect(result.value).toBe('local result');
    expect(controlPlane.reserve).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
    expect(controlPlane.report).not.toHaveBeenCalled();
    expect(controlPlane.settle).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run lifecycle tests and confirm red**

```bash
pnpm exec vitest --run src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts --silent --reporter=dot
```

Expected: FAIL with import error for `../metered/meteredOperationLifecycle`.

- [ ] **Step 3: Commit red tests**

```bash
git add src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts
git commit -m "test(control-plane): 增加计量生命周期红测"
```

---

### Task 4: Implement MeteredOperationLifecycle

**Files:**
- Create: `src/preload/controlPlane/metered/meteredOperationDescriptor.ts`
- Create: `src/preload/controlPlane/metered/meteredOperationLifecycle.ts`

- [ ] **Step 1: Add descriptor and control-plane port types**

Create `src/preload/controlPlane/metered/meteredOperationDescriptor.ts`:

```ts
// Descriptor types for server-metered preload operations.
import type { EgressAuthorizeContext } from 'preload/ai/egress/aiEgressAuthorize';
import type { UsageReserveContext } from 'preload/ai/usage/aiUsageReserve';

export type MeteredOperationDomain = 'ai' | 'embedding' | 'stt' | 'ocr';

export type MeteredOperationDescriptor = {
  domain: MeteredOperationDomain;
  providerType: string;
  providerId: string;
  operation: string;
  model?: string;
  mode: 'direct' | 'server' | 'local';
  isServerManaged: boolean;
  reserve: {
    usageUnit?: string;
    usageQuantity?: number;
    reservedAmount?: number;
    estimatedInputTokens?: number;
    estimatedOutputTokens?: number;
    expiresInSeconds?: number;
    idempotencyKeyPrefix: string;
  };
  authorize: {
    requestDigest: string;
    requestedTtlSeconds?: number;
  };
};

export type MeteredProviderResult<TValue> = {
  value: TValue;
  providerRequestId?: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    seconds?: number;
  };
  finishReason?: string;
};

export type MeteredControlPlane = {
  reserve: (input: MeteredOperationDescriptor) => Promise<UsageReserveContext>;
  authorize: (input: {
    descriptor: MeteredOperationDescriptor;
    usageIntentId: string;
  }) => Promise<EgressAuthorizeContext>;
  report: (input: {
    descriptor: MeteredOperationDescriptor;
    usageIntentId: string;
    authorize: EgressAuthorizeContext;
    providerRequestId?: string;
    finishReason: 'succeeded' | 'failed';
    failurePhase?: 'control_plane' | 'provider_call' | 'settlement';
  }) => Promise<{ ok: boolean }>;
  settle: (input: {
    descriptor: MeteredOperationDescriptor;
    usageIntentId: string;
    providerRequestId?: string;
    finishReason: 'succeeded' | 'failed';
  }) => Promise<{ ok: boolean }>;
  cancel: (input: {
    descriptor: MeteredOperationDescriptor;
    usageIntentId: string;
  }) => Promise<{ ok: boolean }>;
};
```

- [ ] **Step 2: Implement lifecycle**

Create `src/preload/controlPlane/metered/meteredOperationLifecycle.ts`:

```ts
// Runs the fixed reserve/authorize/provider/report/settle lifecycle.
import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
  MeteredProviderResult,
} from './meteredOperationDescriptor';

export const runMeteredOperation = async <TValue>(input: {
  descriptor: MeteredOperationDescriptor;
  controlPlane: MeteredControlPlane;
  executeProvider: (context: {
    usageIntentId?: string;
    traceId?: string;
    authorize?: Awaited<ReturnType<MeteredControlPlane['authorize']>>;
  }) => Promise<MeteredProviderResult<TValue>>;
}): Promise<MeteredProviderResult<TValue>> => {
  const { descriptor, controlPlane, executeProvider } = input;
  if (!descriptor.isServerManaged) {
    return executeProvider({});
  }

  const reserve = await controlPlane.reserve(descriptor);
  let authorize: Awaited<ReturnType<MeteredControlPlane['authorize']>>;

  try {
    authorize = await controlPlane.authorize({
      descriptor,
      usageIntentId: reserve.usageIntentId,
    });
  } catch (error) {
    const cancel = await controlPlane.cancel({
      descriptor,
      usageIntentId: reserve.usageIntentId,
    });
    if (!cancel.ok) {
      await controlPlane.settle({
        descriptor,
        usageIntentId: reserve.usageIntentId,
        finishReason: 'failed',
      });
    }
    throw error;
  }

  try {
    const providerResult = await executeProvider({
      usageIntentId: reserve.usageIntentId,
      traceId: reserve.traceId,
      authorize,
    });
    await controlPlane.report({
      descriptor,
      usageIntentId: reserve.usageIntentId,
      authorize,
      providerRequestId: providerResult.providerRequestId,
      finishReason: 'succeeded',
    });
    await controlPlane.settle({
      descriptor,
      usageIntentId: reserve.usageIntentId,
      providerRequestId: providerResult.providerRequestId,
      finishReason: 'succeeded',
    });
    return providerResult;
  } catch (error) {
    await controlPlane.report({
      descriptor,
      usageIntentId: reserve.usageIntentId,
      authorize,
      finishReason: 'failed',
      failurePhase: 'provider_call',
    });
    const cancel = await controlPlane.cancel({
      descriptor,
      usageIntentId: reserve.usageIntentId,
    });
    if (!cancel.ok) {
      await controlPlane.settle({
        descriptor,
        usageIntentId: reserve.usageIntentId,
        finishReason: 'failed',
      });
    }
    throw error;
  }
};
```

- [ ] **Step 3: Run lifecycle tests and confirm green**

```bash
pnpm exec vitest --run src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 4: Commit lifecycle implementation**

```bash
git add \
  src/preload/controlPlane/metered/meteredOperationDescriptor.ts \
  src/preload/controlPlane/metered/meteredOperationLifecycle.ts
git commit -m "feat(control-plane): 增加计量生命周期编排"
```

---

### Task 5: Wire ControlPlaneClient at Preload Composition Root

**Files:**
- Modify: `src/preload/api.ts`
- Modify: `src/preload/__test__/api.test.ts`

- [ ] **Step 1: Add failing composition-root test**

Update `src/preload/__test__/api.test.ts` with a test that asserts the AI and STT factories receive `controlPlaneClient` and no longer require direct `refreshSessionOnce` business plumbing:

```ts
it('creates one control-plane client from auth session dependencies', async () => {
  const api = await createPreloadAPI();

  expect(api.ai).toBe(aiApi);
  expect(createAiAPIMock).toHaveBeenCalledWith(
    expect.objectContaining({
      controlPlaneClient: expect.objectContaining({
        request: expect.any(Function),
      }),
    })
  );
  expect(createSttAPIMock).toHaveBeenCalledWith(
    expect.objectContaining({
      controlPlaneClient: expect.objectContaining({
        request: expect.any(Function),
      }),
    })
  );
});
```

- [ ] **Step 2: Run composition test and confirm red**

```bash
pnpm exec vitest --run src/preload/__test__/api.test.ts --silent --reporter=dot
```

Expected: FAIL because factories still receive `refreshSessionOnce`.

- [ ] **Step 3: Create one client in `src/preload/api.ts`**

Add import:

```ts
import { createControlPlaneClient } from './controlPlane/client/controlPlaneClient';
```

Create the client after auth API creation:

```ts
const controlPlaneClient = createControlPlaneClient({
  authStore,
  refreshSessionOnce: auth.refreshSession,
});
```

Pass it to AI/STT factories:

```ts
const ai = createAiAPI({
  authStore,
  controlPlaneClient,
});

const stt = createSttAPI({
  authStore,
  controlPlaneClient,
});
```

- [ ] **Step 4: Update factory option types without changing behavior**

In `src/preload/ai/aiAPI.ts` and `src/preload/stt/api/sttApi.ts`, add `controlPlaneClient` to options while keeping `refreshSessionOnce` until feature migrations finish:

```ts
import type { ControlPlaneClient } from 'preload/controlPlane/client/controlPlaneTypes';

type CreateAiAPIOptions = {
  authStore?: AuthSessionStore;
  controlPlaneClient?: ControlPlaneClient;
  refreshSessionOnce?: RefreshSessionOnce;
};
```

Use the same shape in STT. Existing code can still pass `refreshSessionOnce` in this task; the structure guard added later will remove it.

- [ ] **Step 5: Run composition test and existing targeted preload tests**

```bash
pnpm exec vitest --run src/preload/__test__/api.test.ts src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 6: Commit composition root wiring**

```bash
git add src/preload/api.ts src/preload/__test__/api.test.ts src/preload/ai/aiAPI.ts src/preload/stt/api/sttApi.ts
git commit -m "refactor(control-plane): 在组合根注入控制面客户端"
```

---

### Task 6: Migrate AI Answer Control Plane

**Files:**
- Modify: `src/preload/ai/request/aiGenerateAnswerControlPlane.ts`
- Modify: `src/preload/ai/request/aiGenerateAnswerFinalize.ts`
- Modify: `src/preload/ai/request/aiGenerateAnswerExecution.ts`
- Modify: `src/preload/ai/request/aiGenerateAnswerExecutionCore.ts`
- Modify: `src/preload/ai/request/aiRequestLifecycle.ts`
- Test: existing AI tests under `src/preload/ai/__test__/` and `src/preload/ai/request/__test__/`

- [ ] **Step 1: Add failing AI provider-not-replayed regression**

Add to the closest existing AI control-plane test file:

```ts
it('does not replay provider execution when settle refreshes after token expiry', async () => {
  const providerExecute = vi.fn().mockResolvedValue({
    answer: 'ok',
    providerRequestId: 'provider-1',
    usage: { inputTokens: 1, outputTokens: 1 },
  });
  const controlPlaneClient = createControlPlaneClient({
    authStore,
    refreshSessionOnce: vi.fn(async () => {
      authStore.setAccessToken('fresh-token');
    }),
  });
  const settleFetch = vi
    .fn()
    .mockResolvedValueOnce(tokenExpiredResponse())
    .mockResolvedValueOnce(okResponse({ ok: true }));

  await runAiAnswerRequestWithInjectedProvider({
    controlPlaneClient,
    providerExecute,
    settleFetch,
  });

  expect(providerExecute).toHaveBeenCalledTimes(1);
  expect(settleFetch).toHaveBeenCalledTimes(2);
});
```

Use existing test helpers for mocked fetch responses. If the helper name differs, add local helpers in the test file:

```ts
const okResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const tokenExpiredResponse = () =>
  new Response(JSON.stringify({ error: { code: 'token_expired' } }), {
    status: 401,
    headers: { 'content-type': 'application/json' },
  });
```

- [ ] **Step 2: Run AI targeted tests and confirm red**

```bash
pnpm exec vitest --run src/preload/ai/__test__/aiUsageReserve.test.ts src/preload/ai/__test__/aiEgressAuthorize.test.ts src/preload/ai/__test__/aiEgressReport.test.ts src/preload/ai/__test__/aiAPI.test.ts src/preload/ai/__test__/aiAPI.stream.test.ts --silent --reporter=dot
```

Expected: FAIL until AI uses the shared lifecycle and injected control-plane client.

- [ ] **Step 3: Build AI answer descriptor at prepare boundary**

In `src/preload/ai/request/aiGenerateAnswerControlPlane.ts`, create a descriptor from the existing reserve and authorize inputs:

```ts
const descriptor: MeteredOperationDescriptor = {
  domain: 'ai',
  providerType: input.providerType ?? 'LLM',
  providerId: input.providerId,
  operation: input.operation,
  model: input.model,
  mode: 'direct',
  isServerManaged: input.source === 'server',
  reserve: {
    reservedAmount: input.reservedAmount,
    usageUnit: input.usageUnit,
    usageQuantity: input.usageQuantity,
    estimatedInputTokens: input.estimatedInputTokens,
    estimatedOutputTokens: input.estimatedOutputTokens,
    expiresInSeconds: input.expiresInSeconds,
    idempotencyKeyPrefix: input.idempotencyKeyPrefix ?? 'ai-reserve',
  },
  authorize: {
    requestDigest,
    requestedTtlSeconds: input.requestedTtlSeconds,
  },
};
```

- [ ] **Step 4: Replace duplicated AI lifecycle calls with `runMeteredOperation`**

In the AI execution path, wrap only the provider call:

```ts
const meteredResult = await runMeteredOperation({
  descriptor,
  controlPlane: aiControlPlaneAdapter,
  executeProvider: async ({ usageIntentId, traceId, authorize }) => {
    const providerResult = await executeProvider({
      ...providerInput,
      usageIntentId,
      traceId,
      egress: authorize,
    });
    return {
      value: providerResult,
      providerRequestId: providerResult.providerRequestId,
      usage: providerResult.usage,
      finishReason: providerResult.finishReason,
    };
  },
});

return meteredResult.value;
```

- [ ] **Step 5: Keep AI error mapping unchanged**

Where old code mapped reserve/authorize/provider/settle errors to `AppError`, keep the existing mapping functions and call them from the adapter. Do not introduce new user-visible reason strings.

- [ ] **Step 6: Run AI targeted tests and confirm green**

```bash
pnpm exec vitest --run src/preload/ai/__test__/aiUsageReserve.test.ts src/preload/ai/__test__/aiEgressAuthorize.test.ts src/preload/ai/__test__/aiEgressReport.test.ts src/preload/ai/__test__/aiAPI.test.ts src/preload/ai/__test__/aiAPI.stream.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 7: Commit AI migration**

```bash
git add \
  src/preload/ai/request/aiGenerateAnswerControlPlane.ts \
  src/preload/ai/request/aiGenerateAnswerFinalize.ts \
  src/preload/ai/request/aiGenerateAnswerExecution.ts \
  src/preload/ai/request/aiGenerateAnswerExecutionCore.ts \
  src/preload/ai/request/aiRequestLifecycle.ts \
  src/preload/ai/__test__ \
  src/preload/ai/request/__test__
git commit -m "refactor(control-plane): 迁移问答控制面生命周期"
```

---

### Task 7: Migrate Embedding Lifecycle

**Files:**
- Modify: `src/preload/ai/request/aiGenerateEmbedding.ts`
- Test: `src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts`

- [ ] **Step 1: Add failing embedding lifecycle regression**

Add tests to `src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts`:

```ts
it('uses unified lifecycle for server-managed embedding and calls provider once', async () => {
  const provider = vi.fn().mockResolvedValue({
    embedding: [0.1, 0.2],
    providerRequestId: 'embedding-provider-1',
    usage: { inputTokens: 3, outputTokens: 0 },
  });
  const controlPlane = createControlPlaneTestDouble();

  const result = await generateEmbeddingWithInjectedProvider({
    source: 'server',
    provider,
    controlPlane,
  });

  expect(result.embedding).toEqual([0.1, 0.2]);
  expect(controlPlane.reserve).toHaveBeenCalledTimes(1);
  expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
  expect(controlPlane.report).toHaveBeenCalledTimes(1);
  expect(controlPlane.settle).toHaveBeenCalledTimes(1);
  expect(provider).toHaveBeenCalledTimes(1);
});

it('does not force BYOK embedding through server control-plane', async () => {
  const provider = vi.fn().mockResolvedValue({ embedding: [0.1] });
  const controlPlane = createControlPlaneTestDouble();

  await generateEmbeddingWithInjectedProvider({
    source: 'byok',
    provider,
    controlPlane,
  });

  expect(provider).toHaveBeenCalledTimes(1);
  expect(controlPlane.reserve).not.toHaveBeenCalled();
  expect(controlPlane.authorize).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run embedding test and confirm red**

```bash
pnpm exec vitest --run src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts --silent --reporter=dot
```

Expected: FAIL until embedding uses `runMeteredOperation`.

- [ ] **Step 3: Replace hand-written embedding control-plane sequence**

In `src/preload/ai/request/aiGenerateEmbedding.ts`, convert existing reserve/authorize/report/settle sequence into:

```ts
const descriptor: MeteredOperationDescriptor = {
  domain: 'embedding',
  providerType: 'EMBEDDING',
  providerId,
  operation: 'embedding',
  model,
  mode: source === 'server' ? 'direct' : 'local',
  isServerManaged: source === 'server',
  reserve: {
    usageUnit: 'tokens',
    usageQuantity: estimatedInputTokens,
    estimatedInputTokens,
    expiresInSeconds: reserveExpiresInSeconds,
    idempotencyKeyPrefix: 'embedding-reserve',
  },
  authorize: {
    requestDigest,
    requestedTtlSeconds,
  },
};

const result = await runMeteredOperation({
  descriptor,
  controlPlane: embeddingControlPlaneAdapter,
  executeProvider: async ({ authorize }) => {
    const providerResult = await callEmbeddingProvider({
      ...providerInput,
      egress: authorize,
    });
    return {
      value: providerResult,
      providerRequestId: providerResult.providerRequestId,
      usage: providerResult.usage,
    };
  },
});

return result.value;
```

- [ ] **Step 4: Delete embedding-local refreshSessionOnce plumbing**

Remove `refreshSessionOnce` from embedding-specific option types and calls after tests are green. Keep `controlPlaneClient` or `MeteredControlPlane` as the only control-plane dependency.

- [ ] **Step 5: Run embedding and AI smoke tests**

```bash
pnpm exec vitest --run src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts src/preload/ai/__test__/aiAPI.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 6: Commit embedding migration**

```bash
git add src/preload/ai/request/aiGenerateEmbedding.ts src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts src/preload/ai/aiAPI.ts
git commit -m "refactor(control-plane): 迁移 embedding 生命周期"
```

---

### Task 8: Migrate STT Server Lifecycle

**Files:**
- Modify: `src/preload/stt/controlPlane/prepare.ts`
- Modify: `src/preload/stt/controlPlane/finalize.ts`
- Modify: `src/preload/stt/controlPlane/types.ts`
- Modify: `src/preload/stt/orchestration/batch/controller/batchController.ts`
- Modify: `src/preload/stt/orchestration/batch/infra/client.ts`
- Modify: `src/preload/stt/orchestration/batch/infra/clientFactory.ts`
- Test: `src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts`

- [ ] **Step 1: Add failing STT no-audio-cache regression**

Add to `src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts`:

```ts
it('uses shared lifecycle for server STT without storing audio in refresh replay layer', async () => {
  const audio = new Uint8Array([82, 73, 70, 70]).buffer;
  const providerTranscribe = vi.fn().mockResolvedValue({
    text: 'hello',
    providerRequestId: 'stt-provider-1',
    usageSeconds: 1,
  });
  const controlPlane = createControlPlaneTestDouble();

  const result = await transcribeWithServerLifecycle({
    audio,
    controlPlane,
    providerTranscribe,
  });

  expect(result.text).toBe('hello');
  expect(providerTranscribe).toHaveBeenCalledTimes(1);
  expect(controlPlane.reserve).toHaveBeenCalledTimes(1);
  expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(controlPlane.reserve.mock.calls)).not.toContain(
    '82,73,70,70'
  );
});
```

- [ ] **Step 2: Run STT targeted test and confirm red**

```bash
pnpm exec vitest --run src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts --silent --reporter=dot
```

Expected: FAIL until STT uses the shared lifecycle and removes direct refresh plumbing.

- [ ] **Step 3: Convert STT prepare/finalize to descriptor + provider executor**

In `src/preload/stt/controlPlane/prepare.ts`, replace direct reserve/authorize calls with descriptor construction:

```ts
const descriptor: MeteredOperationDescriptor = {
  domain: 'stt',
  providerType: 'STT',
  providerId: TENCENT_PROVIDER_ID,
  operation,
  model: 'SentenceRecognition',
  mode: 'direct',
  isServerManaged: true,
  reserve: {
    usageUnit: reserveUsage.unit,
    usageQuantity: reserveUsage.quantity,
    expiresInSeconds: config.reserveExpiresInSeconds,
    idempotencyKeyPrefix: 'stt-reserve',
  },
  authorize: {
    requestDigest,
  },
};
```

Use `runMeteredOperation` around `provider.transcribe(input)`. Pass only `audio_bytes:${input.audio.byteLength}` into request digest and logs. Do not pass raw audio into descriptor or control-plane calls.

- [ ] **Step 4: Remove `refreshSessionOnce` from STT business types**

In `src/preload/stt/controlPlane/types.ts`, remove:

```ts
refreshSessionOnce?: RefreshSessionOnce;
```

Then update batch controller/client/clientFactory option passing so STT receives `controlPlaneClient` or `MeteredControlPlane`, not `refreshSessionOnce`.

- [ ] **Step 5: Run STT and preload API tests**

```bash
pnpm exec vitest --run src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts src/preload/__test__/api.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 6: Commit STT migration**

```bash
git add \
  src/preload/stt/controlPlane/prepare.ts \
  src/preload/stt/controlPlane/finalize.ts \
  src/preload/stt/controlPlane/types.ts \
  src/preload/stt/orchestration/batch/controller/batchController.ts \
  src/preload/stt/orchestration/batch/infra/client.ts \
  src/preload/stt/orchestration/batch/infra/clientFactory.ts \
  src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts
git commit -m "refactor(control-plane): 迁移 STT 服务端生命周期"
```

---

### Task 9: Add OCR Contract Guard and Structure Cleanup

**Files:**
- Create: `src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts`
- Modify: `src/preload/ocr/__test__/ocrAPI.test.ts`
- Modify/Delete: legacy refresh wrappers after all callers are migrated

- [ ] **Step 1: Add OCR local behavior regression**

Add to `src/preload/ocr/__test__/ocrAPI.test.ts`:

```ts
it('keeps local OCR capture independent from server control-plane', async () => {
  const authorization = {
    requestScreenCaptureAccess: vi.fn().mockResolvedValue({ granted: true }),
  };
  const api = createOcrAPI(authorization);

  expect(api).toEqual(
    expect.objectContaining({
      captureScreenshot: expect.any(Function),
    })
  );
  expect(authorization.requestScreenCaptureAccess).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Add structure guard test**

Create `src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { globSync } from 'glob';

const repoRoot = join(__dirname, '../../../..');

const allowedRefreshSessionOnceFiles = new Set([
  'src/preload/api.ts',
  'src/preload/controlPlane/client/controlPlaneTypes.ts',
  'src/preload/controlPlane/client/controlPlaneClient.ts',
  'src/preload/controlPlane/__test__/controlPlaneClient.test.ts',
  'src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts',
]);

describe('control-plane structure guard', () => {
  it('keeps refreshSessionOnce out of feature modules', () => {
    const offenders = globSync('src/preload/**/*.ts', {
      cwd: repoRoot,
      absolute: true,
      ignore: ['src/preload/**/*.test.ts', 'src/preload/**/__test__/**'],
    })
      .filter((file) => {
        const normalized = relative(repoRoot, file);
        if (allowedRefreshSessionOnceFiles.has(normalized)) {
          return false;
        }
        return readFileSync(file, 'utf8').includes('refreshSessionOnce');
      })
      .map((file) => relative(repoRoot, file));

    expect(offenders).toEqual([]);
  });

  it('keeps provider executors independent from ControlPlaneClient', () => {
    const offenders = globSync('src/preload/**/*.{ts,tsx}', {
      cwd: repoRoot,
      absolute: true,
      ignore: ['src/preload/controlPlane/**', 'src/preload/**/__test__/**'],
    })
      .filter((file) =>
        readFileSync(file, 'utf8').includes('ControlPlaneClient')
      )
      .map((file) => relative(repoRoot, file));

    expect(offenders).toEqual([]);
  });
});
```

- [ ] **Step 3: Run guard tests and confirm red**

```bash
pnpm exec vitest --run src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts src/preload/ocr/__test__/ocrAPI.test.ts --silent --reporter=dot
```

Expected: FAIL until feature modules stop containing `refreshSessionOnce`.

- [ ] **Step 4: Delete legacy refresh plumbing**

After AI, embedding, and STT pass through the new lifecycle, remove:

- `refreshSessionOnce` from feature factory option types.
- `refreshSessionOnce` from request execution option types.
- imports from `preload/ai/controlPlane/authenticatedControlPlaneRequest`.
- production use of `withControlPlaneRefresh`.

If no production imports remain, delete `src/preload/ai/controlPlane/authenticatedControlPlaneRequest.ts`. If a temporary compatibility export is still needed by tests, move test helpers into the test file and delete the production wrapper.

- [ ] **Step 5: Run guard tests and confirm green**

```bash
pnpm exec vitest --run src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts src/preload/ocr/__test__/ocrAPI.test.ts --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 6: Commit cleanup**

```bash
git add \
  src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts \
  src/preload/ocr/__test__/ocrAPI.test.ts \
  src/preload
git commit -m "refactor(control-plane): 清理旧刷新透传路径"
```

---

### Task 10: Final Verification

**Files:**
- No planned source edits.

- [ ] **Step 1: Run full targeted control-plane suite**

```bash
pnpm exec vitest --run \
  src/preload/controlPlane/__test__/controlPlaneClient.test.ts \
  src/preload/controlPlane/__test__/meteredOperationLifecycle.test.ts \
  src/preload/controlPlane/__test__/controlPlaneStructureGuard.test.ts \
  src/preload/__test__/api.test.ts \
  src/preload/ai/__test__/aiUsageReserve.test.ts \
  src/preload/ai/__test__/aiEgressAuthorize.test.ts \
  src/preload/ai/__test__/aiEgressReport.test.ts \
  src/preload/ai/__test__/aiAPI.test.ts \
  src/preload/ai/__test__/aiAPI.stream.test.ts \
  src/preload/ai/request/__test__/aiGenerateEmbedding.test.ts \
  src/preload/stt/orchestration/batch/__test__/infra/sttBatchClient.test.ts \
  src/preload/ocr/__test__/ocrAPI.test.ts \
  --silent --reporter=dot
```

Expected: PASS.

- [ ] **Step 2: Run typecheck**

```bash
pnpm run typecheck
```

Expected: PASS.

- [ ] **Step 3: Run focused lint for changed files**

```bash
pnpm exec biome check \
  src/preload/controlPlane \
  src/preload/api.ts \
  src/preload/ai \
  src/preload/stt \
  src/preload/ocr/__test__/ocrAPI.test.ts
```

Expected: PASS.

- [ ] **Step 4: Verify no forbidden refresh plumbing remains**

```bash
rg -n "refreshSessionOnce|withControlPlaneRefresh" src/preload \
  -g '*.ts' \
  -g '!src/preload/controlPlane/**' \
  -g '!src/preload/**/__test__/**' \
  -g '!src/preload/**/*.test.ts'
```

Expected: no output.

- [ ] **Step 5: Verify git state**

```bash
git status --short
```

Expected: no unstaged implementation changes after the final commit.

## Spec Coverage Review

- Unified `ControlPlaneClient`: Tasks 1, 2, 5.
- Unified `MeteredOperationLifecycle`: Tasks 3, 4.
- AI answer migration: Task 6.
- embedding migration: Task 7.
- STT server migration: Task 8.
- OCR future extensibility without current behavior change: Task 9.
- Old code cleanup and structure guard: Task 9, Task 10 Step 4.
- Strict TDD evidence: every implementation task starts with red tests and has exact red/green commands.
- No provider replay: Tasks 3, 6, 10.
- BYOK/local semantic preservation: Tasks 7, 9.

