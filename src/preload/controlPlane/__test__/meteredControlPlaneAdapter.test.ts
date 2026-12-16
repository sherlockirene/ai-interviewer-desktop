import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from '../../auth/session/authSessionStore';
import type { MeteredOperationDescriptor } from '../metered/meteredOperationDescriptor';
import { createMeteredControlPlaneAdapter } from '../metered/meteredControlPlaneAdapter';

const reserveUsageIntent = vi.fn();
const authorizeEgressCall = vi.fn();
const reportEgressOutcome = vi.fn();
const reportUsageSettle = vi.fn();
const cancelUsageIntent = vi.fn();
const enqueueEgressReport = vi.fn();
const createQueuedEgressReport = vi.fn((payload: unknown) => ({
  ownerUserId: null,
  payload,
  attempts: 0,
  status: 'pending' as const,
  firstQueuedAt: Date.now(),
}));
const markEgressReportReconcilePending = vi.fn();
const waitForEgressReportPersistence = vi.fn(async () => undefined);

vi.mock('../../ai/usage/aiUsageReserve', () => ({
  reserveUsageIntent: (...args: unknown[]) => reserveUsageIntent(...args),
}));

vi.mock('../../ai/egress/aiEgressAuthorize', () => ({
  authorizeEgressCall: (...args: unknown[]) => authorizeEgressCall(...args),
}));

vi.mock('../../ai/egress/aiEgressReport', () => ({
  reportEgressOutcome: (...args: unknown[]) => reportEgressOutcome(...args),
}));

vi.mock('../../ai/egress/aiEgressReportOutbox', () => ({
  enqueueEgressReport: (...args: unknown[]) => enqueueEgressReport(...args),
  createQueuedEgressReport: (payload: unknown) =>
    createQueuedEgressReport(payload),
  markEgressReportReconcilePending: (...args: unknown[]) =>
    markEgressReportReconcilePending(...args),
  waitForEgressReportPersistence: () => waitForEgressReportPersistence(),
}));

vi.mock('../../ai/usage/aiUsageSettle', () => ({
  reportUsageSettle: (...args: unknown[]) => reportUsageSettle(...args),
}));

vi.mock('../../ai/usage/aiUsageCancel', () => ({
  cancelUsageIntent: (...args: unknown[]) => cancelUsageIntent(...args),
}));

const descriptor: MeteredOperationDescriptor = {
  domain: 'embedding',
  providerType: 'EMBEDDING',
  providerId: 'aliyun',
  operation: 'generate_embedding',
  model: 'text-embedding-v4',
  mode: 'direct',
  isServerManaged: true,
  reserve: {
    estimatedInputTokens: 10,
    estimatedOutputTokens: 0,
    expiresInSeconds: 300,
    idempotencyKeyPrefix: 'embedding-reserve',
  },
  authorize: {
    requestDigest: 'pending',
  },
};

describe('createMeteredControlPlaneAdapter', () => {
  beforeEach(() => {
    reserveUsageIntent.mockReset();
    authorizeEgressCall.mockReset();
    reportEgressOutcome.mockReset();
    reportUsageSettle.mockReset();
    cancelUsageIntent.mockReset();
    enqueueEgressReport.mockReset();
    createQueuedEgressReport.mockClear();
    markEgressReportReconcilePending.mockReset();
    waitForEgressReportPersistence.mockClear();
  });

  it('preserves a native receipt captured before a later provider delivery failure', async () => {
    reportEgressOutcome.mockResolvedValue({ ok: true });
    reportUsageSettle.mockResolvedValue({ ok: true, deferred: false });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'delivery-failed',
      createRequestDigest: () => 'digest-delivery-failed',
      getUsage: () => ({ unit: 'char', quantity: 7 }),
      getOutcomeMetadata: () => ({
        providerRequestId: 'native-before-download',
        providerRequestIdSource: 'provider_native',
        usageSource: 'provider_response',
      }),
    });
    const speechDescriptor: MeteredOperationDescriptor = {
      ...descriptor,
      domain: 'tts',
      providerType: 'TTS',
      operation: 'synthesize_speech',
      model: 'qwen3-tts-flash',
      mode: 'server',
    };
    await adapter.report({
      descriptor: speechDescriptor,
      usageIntentId: 'intent-failed',
      authorize: {
        egressTicket: 'ticket',
        nonce: 'nonce',
        expiresAt: '2026-10-23',
        providerAuth: { delivery: 'none' },
      },
      finishReason: 'failed',
    });
    await adapter.settle({
      descriptor: speechDescriptor,
      usageIntentId: 'intent-failed',
      finishReason: 'failed',
    });
    for (const report of [reportEgressOutcome, reportUsageSettle])
      expect(report).toHaveBeenCalledWith(
        expect.objectContaining({
          providerRequestId: 'native-before-download',
          usage: { unit: 'char', quantity: 7 },
          providerRequestIdSource: 'provider_native',
          usageSource: 'provider_response',
        })
      );
  });

  it('maps descriptor lifecycle calls to shared control-plane request helpers', async () => {
    const authStore = createAuthSessionStore();
    authStore.setAuthenticated({
      userId: 'user-1',
      sessionId: 'session-1',
      deviceId: 'device-1',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      lastAuthAt: Date.now(),
    });
    const controlPlaneClient = { request: vi.fn() };
    reserveUsageIntent.mockResolvedValue({
      usageIntentId: 'intent-1',
      traceId: 'trace-1',
    });
    authorizeEgressCall.mockResolvedValue({
      egressTicket: 'ticket-1',
      nonce: 'nonce-1',
      expiresAt: '2026-05-20T00:00:00.000Z',
      binding: {
        provider: 'aliyun',
        method: 'POST',
        path: '/embeddings',
        endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        hash: 'binding-hash',
        providerType: 'EMBEDDING',
        providerId: 'aliyun',
        operation: 'generate_embedding',
        requestDigest: 'digest-1',
      },
      providerAuth: {
        delivery: 'headers',
        headers: { Authorization: 'Bearer p' },
      },
    });
    reportEgressOutcome.mockResolvedValue({ ok: true });
    reportUsageSettle.mockResolvedValue({ ok: true, deferred: false });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      authStore,
      controlPlaneClient,
      clientTraceId: 'client-1',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
      getUsage: () => ({
        unit: 'token',
        inputQuantity: 8,
        outputQuantity: 0,
      }),
      cancelPolicy: 'settle-fallback-only',
    });

    const reserve = await adapter.reserve(descriptor);
    const authorize = await adapter.authorize({
      descriptor,
      usageIntentId: reserve.usageIntentId,
    });
    await adapter.report({
      descriptor,
      usageIntentId: reserve.usageIntentId,
      authorize,
      providerRequestId: 'provider-1',
      finishReason: 'succeeded',
    });
    await adapter.settle({
      descriptor,
      usageIntentId: reserve.usageIntentId,
      providerRequestId: 'provider-1',
      finishReason: 'succeeded',
    });
    const cancel = await adapter.cancel({
      descriptor,
      usageIntentId: reserve.usageIntentId,
    });

    expect(reserveUsageIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 3000,
        authStore,
        controlPlaneClient,
        providerType: 'EMBEDDING',
        providerId: 'aliyun',
        operation: 'generate_embedding',
        model: 'text-embedding-v4',
        estimatedInputTokens: 10,
        estimatedOutputTokens: 0,
        idempotencyKeyPrefix: 'embedding-reserve',
      })
    );
    expect(authorizeEgressCall).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'intent-1',
        model: 'text-embedding-v4',
        requestDigest: 'digest:intent-1',
      })
    );
    expect(reportEgressOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'intent-1',
        egressTicket: 'ticket-1',
        requestDigest: 'digest:intent-1',
        providerRequestId: 'provider-1',
        finishReason: 'success',
        evidenceLevel: 'strong',
      })
    );
    expect(reportUsageSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'intent-1',
        provider: 'aliyun',
        mode: 'direct',
        providerRequestId: 'provider-1',
        finishReason: 'success',
        evidenceLevel: 'strong',
      })
    );
    expect(cancel).toEqual({ ok: false });
  });

  it('passes OCR image estimates to reserve without raw image payloads', async () => {
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'client-ocr',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
    });
    const ocrDescriptor: MeteredOperationDescriptor = {
      domain: 'ocr',
      providerType: 'OCR',
      providerId: 'server-ocr',
      operation: 'recognize_text',
      model: 'ocr-v1',
      mode: 'direct',
      isServerManaged: true,
      reserve: {
        estimatedImageInputTokens: 120,
        estimatedOutputTokens: 0,
        expiresInSeconds: 300,
        idempotencyKeyPrefix: 'ocr-reserve',
      },
      authorize: { requestDigest: 'pending' },
    };
    reserveUsageIntent.mockResolvedValue({
      usageIntentId: 'intent-ocr',
      traceId: 'trace-ocr',
    });

    await adapter.reserve(ocrDescriptor);

    expect(reserveUsageIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        providerType: 'OCR',
        providerId: 'server-ocr',
        operation: 'recognize_text',
        estimatedImageInputTokens: 120,
        estimatedOutputTokens: 0,
      })
    );
    expect(JSON.stringify(reserveUsageIntent.mock.calls[0]?.[0])).not.toContain(
      'imageBytes'
    );
    expect(JSON.stringify(reserveUsageIntent.mock.calls[0]?.[0])).not.toContain(
      'screenshot'
    );
  });

  it('maps failed report and settle with failure phase', async () => {
    reportEgressOutcome.mockResolvedValue({ ok: true });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'client-failed',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
      getUsage: () => ({
        unit: 'token',
        inputQuantity: 8,
        outputQuantity: 0,
      }),
    });
    const authorize = {
      egressTicket: 'ticket-failed',
      nonce: 'nonce-failed',
      expiresAt: '2026-05-20T00:00:00.000Z',
      providerAuth: { delivery: 'none' as const },
    };

    await adapter.authorize({ descriptor, usageIntentId: 'intent-failed' });
    await adapter.report({
      descriptor,
      usageIntentId: 'intent-failed',
      authorize,
      providerRequestId: 'provider-failed',
      finishReason: 'failed',
      failurePhase: 'provider_call',
    });
    await adapter.settle({
      descriptor,
      usageIntentId: 'intent-failed',
      providerRequestId: 'provider-failed',
      finishReason: 'failed',
      failurePhase: 'provider_call',
    });

    expect(reportEgressOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
        evidenceLevel: 'weak',
      })
    );
    expect(reportUsageSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
        evidenceLevel: 'weak',
      })
    );
  });

  it('persists retryable egress report failures at the shared adapter boundary', async () => {
    reportEgressOutcome.mockResolvedValue({
      ok: false,
      error: { code: 'retryable', reason: 'egress_report_failed' },
    });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'client-egress-retry',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
    });
    const authorize = {
      egressTicket: 'ticket-retry',
      nonce: 'nonce-retry',
      expiresAt: '2026-05-20T00:00:00.000Z',
      providerAuth: { delivery: 'none' as const },
    };
    await adapter.authorize({
      descriptor,
      usageIntentId: 'intent-retry',
    });

    const result = await adapter.report({
      descriptor,
      usageIntentId: 'intent-retry',
      authorize,
      providerRequestId: 'provider-retry',
      finishReason: 'succeeded',
    });

    expect(result).toMatchObject({
      ok: false,
      deferred: true,
      error: { code: 'retryable' },
    });
    expect(enqueueEgressReport).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'intent-retry',
        egressTicket: 'ticket-retry',
        requestDigest: 'digest:intent-retry',
        providerRequestId: 'provider-retry',
        finishReason: 'success',
      })
    );
    expect(markEgressReportReconcilePending).not.toHaveBeenCalled();
    expect(waitForEgressReportPersistence).toHaveBeenCalledOnce();
  });

  it('persists non-retryable egress report failures for reconciliation', async () => {
    reportEgressOutcome.mockResolvedValue({
      ok: false,
      error: { code: 'fatal', reason: 'ticket_invalid' },
    });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'client-egress-reconcile',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
    });

    const result = await adapter.report({
      descriptor,
      usageIntentId: 'intent-reconcile',
      authorize: {
        egressTicket: 'ticket-reconcile',
        nonce: 'nonce-reconcile',
        expiresAt: '2026-05-20T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      },
      finishReason: 'failed',
      failurePhase: 'provider_call',
    });

    expect(result).toMatchObject({
      ok: false,
      deferred: false,
      error: { code: 'fatal', reason: 'ticket_invalid' },
    });
    expect(enqueueEgressReport).not.toHaveBeenCalled();
    expect(markEgressReportReconcilePending).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          usageIntentId: 'intent-reconcile',
          finishReason: 'failed',
        }),
      }),
      'ticket_invalid'
    );
    expect(waitForEgressReportPersistence).toHaveBeenCalledOnce();
  });

  it('passes usage and request-id provenance through the shared closeout adapter', async () => {
    reportEgressOutcome.mockResolvedValue({ ok: true });
    reportUsageSettle.mockResolvedValue({ ok: true, deferred: false });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'client-metadata',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
      getOutcomeMetadata: () => ({
        providerRequestIdSource: 'provider_native',
        usageSource: 'provider_response',
      }),
    });
    const authorize = {
      egressTicket: 'ticket-metadata',
      nonce: 'nonce-metadata',
      expiresAt: '2026-05-20T00:00:00.000Z',
      providerAuth: { delivery: 'none' as const },
    };

    await adapter.authorize({
      descriptor,
      usageIntentId: 'intent-metadata',
    });
    await adapter.report({
      descriptor,
      usageIntentId: 'intent-metadata',
      authorize,
      providerRequestId: 'provider-metadata',
      finishReason: 'succeeded',
    });
    await adapter.settle({
      descriptor,
      usageIntentId: 'intent-metadata',
      providerRequestId: 'provider-metadata',
      finishReason: 'succeeded',
    });

    expect(reportEgressOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        providerRequestIdSource: 'provider_native',
        usageSource: 'provider_response',
      })
    );
    expect(reportUsageSettle).toHaveBeenCalledWith(
      expect.objectContaining({
        providerRequestIdSource: 'provider_native',
        usageSource: 'provider_response',
      })
    );
  });

  it('uses backend cancel when cancel policy requires it', async () => {
    cancelUsageIntent.mockResolvedValue({ ok: true, replayed: false });
    const adapter = createMeteredControlPlaneAdapter({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 3000,
      clientTraceId: 'client-cancel',
      createRequestDigest: ({ usageIntentId }) => `digest:${usageIntentId}`,
      cancelPolicy: 'backend-cancel',
    });

    const result = await adapter.cancel({
      descriptor,
      usageIntentId: 'intent-cancel',
    });

    expect(result).toEqual({ ok: true, replayed: false });
    expect(cancelUsageIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 3000,
        usageIntentId: 'intent-cancel',
      })
    );
  });
});
