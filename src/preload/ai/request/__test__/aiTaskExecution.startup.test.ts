// 中文：验证真实请求执行入口不等待历史补报，且保留当前请求的计费链。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGenerateAiTaskInternal } from '../aiTaskExecution';
import type { AiTaskSelection } from '../aiTaskSelection';
import { resetUsageLedgerStore } from '../../usage/UsageLedgerStore';

const io = vi.hoisted(() => ({
  flushEgress: vi.fn(),
  flushCancel: vi.fn(),
  flushSettle: vi.fn(),
  provider: vi.fn(),
  reserve: vi.fn(),
  authorize: vi.fn(),
  report: vi.fn(),
  settle: vi.fn(),
  cancel: vi.fn(),
}));

vi.mock('../../egress/aiEgressReportScheduler', () => ({
  flushPendingEgressReports: io.flushEgress,
}));
vi.mock('../../usage/aiUsageCancel', () => ({
  flushPendingCancelReports: io.flushCancel,
  cancelUsageIntent: io.cancel,
}));
vi.mock('../../usage/aiUsageSettle', () => ({
  flushPendingSettleReports: io.flushSettle,
  reportUsageSettle: io.settle,
}));
vi.mock('../../usage/aiUsageReserve', () => ({ reserveUsageIntent: io.reserve }));
vi.mock('../../egress/aiEgressAuthorize', () => ({ authorizeEgressCall: io.authorize }));
vi.mock('../../egress/aiEgressReport', () => ({ reportEgressOutcome: io.report }));
vi.mock('../aiTaskProviderCall', () => ({ executeAiTaskProviderCall: io.provider }));

/** 中文：创建精确来源的冻结路由，不替换真实请求执行与公共计费模块。 */
const selection = (
  /** 中文：本次用户选择的来源。 */
  source: 'byok' | 'server'
): AiTaskSelection => ({
  availableProviders: ['openai'],
  route: {
    domain: 'ai', providerId: 'openai', source, model: 'test-model',
    runtimeProvider: 'openai',
    runtimeProviderConfig: { apiKey: 'test-key', baseUrl: 'https://example.com', model: 'test-model' },
    requestUrl: 'https://example.com/chat/completions', requestModel: 'test-model',
    fallbackReason: null, selectionKey: `ai:openai:${source}:test-model`,
    serverDualChannelPricingProviders: [], serverReserveEstimates: {},
    serverReservePolicies: {}, reasoningConfig: {},
  },
  binding: {
    createRuntimeProvider: vi.fn(), streamFallbackPolicy: vi.fn(),
    mapProviderError: vi.fn(), supportsServerBindingEndpoint: false,
    resolveRequestTarget: vi.fn(),
  },
});

describe('AI 请求与历史补报隔离', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetUsageLedgerStore();
    io.flushEgress.mockResolvedValue(undefined);
    io.flushCancel.mockResolvedValue(undefined);
    io.flushSettle.mockResolvedValue(undefined);
    io.provider.mockResolvedValue({
      rawText: '有效回答', provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'test-model', providerRequestId: 'provider-current',
      usage: { unit: 'token', inputQuantity: 2, outputQuantity: 3 },
    });
    io.reserve.mockResolvedValue({ usageIntentId: 'usage-current', traceId: 'trace-current' });
    io.authorize.mockResolvedValue({
      egressTicket: 'ticket', nonce: 'nonce', expiresAt: '2099-01-01T00:00:00.000Z',
      binding: { provider: 'openai', method: 'POST', path: '/chat/completions', hash: 'hash' },
      providerAuth: { delivery: 'none' },
    });
    io.report.mockResolvedValue({ ok: true });
    io.settle.mockResolvedValue({ ok: true, deferred: false });
  });
  afterEach(() => resetUsageLedgerStore());

  it.each((['byok', 'server'] as const).flatMap(source =>
    (['flushEgress', 'flushCancel', 'flushSettle'] as const).map(lane => ({ source, lane }))
  ))(
    '$source 请求不等待 $lane 历史报告，当前请求计费保持正确',
    async ({ source, lane }) => {
      let release = () => {};
      const oldReport = new Promise<void>(resolve => { release = resolve; });
      io[lane].mockReturnValue(oldReport);
      const run = createGenerateAiTaskInternal({ requestState: { requestsByScope: {} } });
      const request = run({ question: '测试' }, { mode: 'wait', selection: selection(source) });
      try {
        const result = await Promise.race([
          request,
          new Promise<null>(resolve => setTimeout(() => resolve(null), 100)),
        ]);
        expect(result?.rawText).toBe('有效回答');
        expect(io.flushEgress).not.toHaveBeenCalled();
        expect(io.flushCancel).not.toHaveBeenCalled();
        expect(io.flushSettle).not.toHaveBeenCalled();
        if (source === 'server') {
          await vi.waitFor(() => expect(io.settle).toHaveBeenCalledOnce());
          expect(io.reserve).toHaveBeenCalledOnce();
          expect(io.authorize).toHaveBeenCalledOnce();
          expect(io.report).toHaveBeenCalledOnce();
        } else {
          expect(io.reserve).not.toHaveBeenCalled();
          expect(io.authorize).not.toHaveBeenCalled();
          expect(io.report).not.toHaveBeenCalled();
          expect(io.settle).not.toHaveBeenCalled();
        }
      } finally {
        release();
        await request;
      }
    }
  );

  it('历史报告存储失败不能使新 BYOK 请求失败', async () => {
    io.flushEgress.mockRejectedValue(new Error('历史报告存储不可用'));
    const run = createGenerateAiTaskInternal({ requestState: { requestsByScope: {} } });
    await expect(run({ question: '测试' }, {
      mode: 'wait', selection: selection('byok'),
    })).resolves.toMatchObject({ rawText: '有效回答' });
  });
});
