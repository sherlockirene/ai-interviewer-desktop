// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import type {
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import { DEMO_DATA_SEEDED_KEY } from 'renderer/features/demoData';
import { DEMO_SESSIONS } from 'renderer/features/demoData/sessions';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import { resolveEmbeddingProvider } from 'renderer/application/runtime/factories/createEmbeddingProvider';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import {
  FULL_APPLICATION_ACCEPTANCE_SCENARIOS,
  resolveFullApplicationAcceptanceScenario,
} from '../fullApplicationAcceptanceScenarios';
import { installFullApplicationAcceptanceRuntime } from '../fullApplicationAcceptanceRuntime';

/** 中文：使用生产设置页冻结出的 macOS 系统音频路由验证 STT 桥接签名。 */
const acceptanceSttRoute: SttCapabilityRoute = {
  /** 中文：该能力路由属于实时语音识别。 */
  domain: 'stt',
  /** 中文：验收夹具使用系统内置 macOS Provider。 */
  providerId: 'macos',
  /** 中文：验收夹具固定到原生 macOS 识别服务。 */
  serviceId: 'macos-native',
  /** 中文：原生识别以本地会话形式持续采集。 */
  executionKind: 'local_session',
  /** 中文：按钮启动的是系统音频输入。 */
  audioSource: 'system_audio',
  /** 中文：系统内置识别不使用 BYOK 或服务端凭据。 */
  source: 'local',
  /** 中文：验收夹具以连续流模式启动识别。 */
  mode: 'continuous_stream',
  /** 中文：本地 macOS 服务不绑定远端模型。 */
  model: null,
  /** 中文：路由身份由能力、Provider、来源、服务和音频源组成。 */
  selectionKey: 'stt:macos:local::macos-native:system_audio',
  /** 中文：测试路由没有设置层降级或修正。 */
  fallbackReason: null,
};

describe('完整应用验收场景', () => {
  const cleanups: Array<() => void> = [];

  it('体验账号场景通过内存接口提供正式账户资料', async () => {
    const scenario = resolveFullApplicationAcceptanceScenario('account-trial');
    expect(scenario).toBe('account-trial');
    cleanups.push(await installFullApplicationAcceptanceRuntime(window, { scenario }));
    expect((await window.App.auth.getSessionSnapshot()).status).toBe('authenticated');
    expect((await window.App.auth.getProfile()).trialAllowance).toMatchObject({ remainingPoints: 1200, status: 'active' });
    expect((await window.App.auth.getProviderCatalog()).aiProviders).toContain('aliyun');
  });

  it('到期体验账号保留独立引导奖励并展示已到期状态', async () => {
    const scenario = resolveFullApplicationAcceptanceScenario('account-trial-expired');
    expect(scenario).toBe('account-trial-expired');
    cleanups.push(await installFullApplicationAcceptanceRuntime(window, { scenario }));
    const profile = await window.App.auth.getProfile();
    expect(profile.balance).toBe(100);
    expect(profile.trialAllowance).toMatchObject({ remainingPoints: 0, status: 'expired' });
  });

  afterEach(() => {
    cleanups.splice(0).forEach(cleanup => cleanup());
  });

  it('提供正常态与首批代表性异常态，并将未知工具栏值回退到正常态', () => {
    expect(Object.keys(FULL_APPLICATION_ACCEPTANCE_SCENARIOS)).toEqual([
      'normal',
      'mock-interview',
      'account-trial',
      'account-trial-expired',
      'software-trial-expired',
      'account-subscription',
      'account-subscription-sandbox-pending',
      'local-models-first-run',
      'tts-review',
      'tts-exam',
      'replay-empty',
      'replay-load-failed',
      'ai-unavailable',
      'stt-permission-denied',
      'stt-long-running',
      'stt-sentence-capture',
      'ocr-failure',
      'ocr-empty-result',
      'knowledge-import-awaiting-confirmation',
      'knowledge-import-failed-partial',
      'knowledge-import-paused',
      'knowledge-source-ready',
      'context-document-import',
      'memory-search-degraded',
    ]);
    expect(resolveFullApplicationAcceptanceScenario('not-a-scenario')).toBe(
      'normal'
    );
  });

  // 中文：此验收只使用内存桥模拟订阅 UI；资质取得前自动续费暂不投入正式业务。
  it('订阅账户场景使用隔离内存订阅桥展示方案并验证取消续费状态', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: resolveFullApplicationAcceptanceScenario('account-subscription'),
    });
    cleanups.push(cleanup);

    const [plans, snapshot] = await Promise.all([
      window.App.alipaySubscription.listPlans(),
      window.App.alipaySubscription.getMine(),
    ]);
    expect(plans.map(plan => plan.planId)).toEqual(['free', 'pro', 'max']);
    expect(snapshot.subscription).toMatchObject({
      id: 'story-subscription-pro',
      planId: 'pro',
      cancelAtPeriodEnd: false,
    });
    await expect(
      window.App.alipaySubscription.cancelAtPeriodEnd('story-subscription-pro')
    ).resolves.toMatchObject({
      subscriptionId: 'story-subscription-pro',
      cancelAtPeriodEnd: true,
    });
    await expect(window.App.alipaySubscription.getMine()).resolves.toMatchObject({
      subscription: { cancelAtPeriodEnd: true },
    });
  });

  it('沙箱待签约场景在正式账户页展示仅供工作台导入的签约内容', async () => {
    const scenario = resolveFullApplicationAcceptanceScenario(
      'account-subscription-sandbox-pending'
    );
    expect(scenario).toBe('account-subscription-sandbox-pending');
    cleanups.push(await installFullApplicationAcceptanceRuntime(window, { scenario }));
    await expect(window.App.alipaySubscription.getMine()).resolves.toMatchObject({
      subscription: null,
      pendingCheckout: {
        planId: 'pro',
        sandboxImportSchema: 'alipays://storybook.invalid/sandbox-import',
      },
    });
  });

  it('首启本地模型场景通过内存资源桥提供未处理且未部署的模型', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: resolveFullApplicationAcceptanceScenario(
        'local-models-first-run'
      ),
    });
    cleanups.push(cleanup);

    const state = await window.App.localModels.getState();
    expect(state.prompted).toBe(false);
    expect(state.models.length).toBeGreaterThan(0);
    expect(state.models.every(model => model.phase === 'missing')).toBe(true);
  });

  it('退出首启验收场景后清理通知中心，避免消息泄漏到其他故事', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'local-models-first-run',
    });
    const firstCenter = getNotificationRuntime().center;
    firstCenter.notify({
      code: 'local_models_first_run',
      level: 'info',
      message: 'first-run fixture',
    });
    cleanup();

    const nextCenter = getNotificationRuntime().center;
    expect(nextCenter).not.toBe(firstCenter);
    expect(nextCenter.getState().messages).toHaveLength(0);
  });

  it('提供长时连续转写与一句话音频捕获两个可直达的正常使用态', () => {
    expect(resolveFullApplicationAcceptanceScenario('stt-long-running')).toBe(
      'stt-long-running'
    );
    expect(
      resolveFullApplicationAcceptanceScenario('stt-sentence-capture')
    ).toBe('stt-sentence-capture');
  });

  it.each([
    { scenario: 'normal' as const, expectedCount: DEMO_SESSIONS.length },
    { scenario: 'replay-empty' as const, expectedCount: 0 },
  ])('$scenario 使用对应的隔离会话数据', async ({ scenario, expectedCount }) => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario,
    });
    cleanups.push(cleanup);

    await expect(window.App.interviewReplay.countSessions()).resolves.toBe(
      expectedCount
    );
  });

  it('回放读取异常场景首次失败后可通过同一桥接重试恢复会话列表', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'replay-load-failed',
    });
    cleanups.push(cleanup);

    await expect(window.App.interviewReplay.listSessions()).rejects.toThrow(
      'storybook_replay_read_failed'
    );
    await expect(window.App.interviewReplay.countSessions()).resolves.toBe(
      DEMO_SESSIONS.length
    );
    await expect(window.App.interviewReplay.listSessions()).resolves.toEqual(
      expect.arrayContaining(
        DEMO_SESSIONS.map(({ session }) =>
          expect.objectContaining({ id: session.id })
        )
      )
    );
  });

  it('计划为空不影响面试会话，计划读取失败重试后恢复', async () => {
    cleanups.push(await installFullApplicationAcceptanceRuntime(window, { reviewPlanState: 'empty' }));
    await expect(window.App.reviewPlan.listPlans()).resolves.toEqual([]);
    await expect(window.App.interviewReplay.countSessions()).resolves.toBe(DEMO_SESSIONS.length);
    cleanups.push(await installFullApplicationAcceptanceRuntime(window, { reviewPlanState: 'load-failed' }));
    await expect(window.App.reviewPlan.listPlans()).rejects.toThrow('storybook_review_plan_read_failed');
    expect((await window.App.reviewPlan.listPlans()).length).toBeGreaterThan(0);
  });

  it('旧场景清理不会覆盖新场景桥接，最后恢复故事开始前的窗口状态', async () => {
    const target = window;
    const originalApp = target.App;
    const originalSeedMarker = target.localStorage.getItem(DEMO_DATA_SEEDED_KEY);
    const cleanupNormal = await installFullApplicationAcceptanceRuntime(target, {
      scenario: 'normal',
    });
    const cleanupEmpty = await installFullApplicationAcceptanceRuntime(target, {
      scenario: 'replay-empty',
    });

    cleanupNormal();
    await expect(target.App.interviewReplay.countSessions()).resolves.toBe(0);
    cleanupEmpty();

    expect(target.App).toBe(originalApp);
    expect(target.localStorage.getItem(DEMO_DATA_SEEDED_KEY)).toBe(
      originalSeedMarker
    );
  });

  it('只在 AI 不可用场景通过内存桥接返回 Provider 错误', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'ai-unavailable',
    });
    cleanups.push(cleanup);
    const executeAiTask = window.App.ai?.executeAiTask;

    expect(executeAiTask).toBeTypeOf('function');
    await expect(executeAiTask?.({ question: '验收请求' })).rejects.toMatchObject(
      { code: 'provider_not_configured' }
    );

    const streamAiTask = window.App.ai?.streamAiTask;
    expect(streamAiTask).toBeTypeOf('function');
    let session: AiTaskStreamSession | undefined;
    let emittedEvent: AiTaskStreamEvent | undefined;
    const eventReceived = new Promise<void>(resolve => {
      session = streamAiTask?.({} as never, event => {
        emittedEvent = event;
        resolve();
      });
    });

    await eventReceived;
    expect(session).toMatchObject({ cancelMode: 'hard' });
    expect(emittedEvent).toMatchObject({
      type: 'error',
      error: { code: 'provider_not_configured' },
    });
  });

  it('长期检索降级场景启用长期记忆、注入 Embedding 失败且 AI 可正常完成', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'memory-search-degraded',
    });
    cleanups.push(cleanup);

    expect(useSettingsStore.getState().longTermMemoryEnabled).toBe(true);
    const ai = window.App.ai;
    expect(ai?.generateEmbedding).toBeTypeOf('function');
    expect(ai?.generateEmbeddings).toBeTypeOf('function');
    const embeddingResolution = resolveEmbeddingProvider();
    expect(embeddingResolution.status).toBe('available');
    if (embeddingResolution.status !== 'available') {
      throw embeddingResolution.error;
    }
    await expect(
      embeddingResolution.provider.embed('检索降级 Story 的验收问题')
    ).rejects.toThrow(
      'storybook_memory_embedding_failed'
    );

    let emittedEvent: AiTaskStreamEvent | undefined;
    const eventReceived = new Promise<void>(resolve => {
      ai?.streamAiTask?.({} as never, event => {
        emittedEvent = event;
        resolve();
      });
    });
    await eventReceived;

    expect(emittedEvent).toMatchObject({
      type: 'done',
      result: {
        rawText: expect.stringContaining(
          '长期记忆检索失败时，仍可使用当前问题生成回答。'
        ),
      },
    });
  });

  it('只在 STT 异常场景返回被拒绝的系统音频与麦克风权限', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'stt-permission-denied',
    });
    cleanups.push(cleanup);
    const detect = window.App.authorization?.detect;

    expect(detect).toBeTypeOf('function');
    await expect(detect?.({ lane: 'global_mic' })).resolves.toMatchObject({
      globalMic: { status: 'denied', needsAttention: true },
    });
    await expect(detect?.({ lane: 'screen_capture' })).resolves.toMatchObject({
      screenCapture: { status: 'denied', needsAttention: true },
    });
  });

  it('正常场景的 STT 启动桥接成功，停止桥接可恢复空闲态', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'normal',
    });
    cleanups.push(cleanup);
    const stt = window.App.stt;

    expect(stt?.startListeningWithRoute).toBeTypeOf('function');
    expect(stt?.stopListening).toBeTypeOf('function');
    await expect(
      stt?.startListeningWithRoute?.({ route: acceptanceSttRoute })
    ).resolves.toBeUndefined();
    await expect(stt?.stopListening?.()).resolves.toBeNull();
  });

  it('长时连续识别场景通过正式事件订阅交付完整的实时示例文本和音量', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: resolveFullApplicationAcceptanceScenario('stt-long-running'),
    });
    cleanups.push(cleanup);
    expect(await window.App.audioDevices.listInputDevices()).toEqual([
      { deviceId: 'storybook-mic', label: '模拟麦克风', kind: 'audioinput' },
    ]);
    const partials: string[] = [];
    const levels: number[] = [];
    const stopPartial = window.App.stt?.onPartial(text => partials.push(text));
    const stopLevel = window.App.stt?.onLevel(payload =>
      levels.push(payload.bufferedSeconds)
    );
    await window.App.stt?.startListeningWithRoute?.({
      route: acceptanceSttRoute,
    });

    await waitFor(() => {
      expect(partials.length).toBeGreaterThanOrEqual(3);
      expect(levels.length).toBeGreaterThanOrEqual(3);
    });
    expect(partials.at(-1)).toContain('回切演练');
    expect(levels.at(-1)).toBeGreaterThan(60);
    stopPartial?.();
    stopLevel?.();
  });

  it('复习语音通过生产运行时、会话身份过滤与验收设备桥交付草稿和最终结果', async () => {
    cleanups.push(await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'stt-long-running',
    }));
    const service = getReviewPlanRuntime().createPracticeSpeechService();
    const received: Array<{ kind: string; text: string }> = [];
    const unsubscribe = service.subscribeTranscript(event => received.push(event));
    expect(await service.detect()).toMatchObject({
      mode: 'continuous_session', availability: 'available',
    });
    await service.start();
    await waitFor(() => expect(received.some(event => event.kind === 'partial')).toBe(true));
    await service.stop();
    expect(received.some(event => event.kind === 'final' && event.text.includes('恢复时间'))).toBe(true);
    unsubscribe();
  });

  it('一句话识别场景选择真实的句窗能力并显示捕获音频窗口', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: resolveFullApplicationAcceptanceScenario(
        'stt-sentence-capture'
      ),
    });
    cleanups.push(cleanup);
    const selected = useSettingsStore.getState().capabilitySelectionByDomain.stt;
    const binding = selected?.bindingId
      ? useSettingsStore.getState().capabilityBindingsById[selected.bindingId]
      : undefined;

    expect(binding).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'storybook-tencent-asr',
      validation: 'valid',
    });
    await expect(
      window.App.byokSecrets.revealCredentialField(
        'tencent-asr',
        'storybook-tencent-asr',
        'secretId',
        'default'
      )
    ).resolves.toEqual({ value: 'storybook-secret-id' });
    expect(window.App.capabilities.getSnapshot().sttServiceKeys).toContain(
      'tencent-asr:tencent-sentence'
    );
    const bufferedSeconds: number[] = [];
    const stopLevel = window.App.stt?.onLevel(payload =>
      bufferedSeconds.push(payload.bufferedSeconds)
    );
    await window.App.stt?.startListeningWithRoute?.({
      route: {
        ...acceptanceSttRoute,
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        executionKind: 'unary',
        source: 'byok',
        mode: 'sentence_window_commit',
        selectionKey:
          'stt:tencent-asr:byok::tencent-sentence:system_audio',
      },
    });
    await waitFor(() => expect(bufferedSeconds.length).toBeGreaterThan(0));
    expect(bufferedSeconds.at(-1)).toBeGreaterThan(0);
    stopLevel?.();
  });

  it('STT 权限异常场景通过启动按钮对应的桥接返回屏幕录制拒绝', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'stt-permission-denied',
    });
    cleanups.push(cleanup);
    const startListening = window.App.stt?.startListeningWithRoute;

    expect(startListening).toBeTypeOf('function');
    await expect(
      startListening?.({ route: acceptanceSttRoute })
    ).rejects.toMatchObject({
      code: 'permission_denied',
      reason: 'screen_permission_denied',
    });
  });

  it('为 OCR 场景提供真实路由要求的本地 Provider 能力快照', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'ocr-failure',
    });
    cleanups.push(cleanup);

    expect(window.App.capabilities.getSnapshot().providersByDomain.ocr).toEqual([
      'local-tesseract',
      'local-ppocr',
    ]);
  });

  it('让 OCR 失败和空结果经过真实 OCR 桥接分别返回失败与无文字状态', async () => {
    const failedCleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'ocr-failure',
    });
    cleanups.push(failedCleanup);
    const failedRecognition = window.App.ocr?.recognizeScreenshot;

    expect(failedRecognition).toBeTypeOf('function');
    await expect(failedRecognition?.({} as never)).rejects.toThrow(
      'storybook_ocr_unavailable'
    );

    failedCleanup();
    cleanups.pop();
    const emptyCleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'ocr-empty-result',
    });
    cleanups.push(emptyCleanup);
    const emptyResult = await window.App.ocr?.recognizeScreenshot?.({} as never);

    expect(emptyResult).toMatchObject({ text: '', blocks: [] });
  });

  it('为面试文档导入返回确定性的文件 OCR 文本', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'context-document-import',
    });
    cleanups.push(cleanup);
    const recognize = window.App.ocr?.recognizeScreenshot;

    expect(recognize).toBeTypeOf('function');
    await expect(
      recognize?.({
        input: { source: 'document' },
      } as never)
    ).resolves.toMatchObject({
      text: 'Storybook 本地 OCR 示例文本',
      source: 'document',
    });
  });

  it('知识文档导入的验收桥为文档页返回 OCR 文本，同时保留截图的空结果', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'knowledge-import-awaiting-confirmation',
    });
    cleanups.push(cleanup);
    const recognize = window.App.ocr?.recognizeScreenshot;
    expect(recognize).toBeTypeOf('function');
    await expect(recognize?.({ input: { source: 'document' } } as never))
      .resolves.toMatchObject({ text: 'Storybook 本地 OCR 示例文本', source: 'document' });
    await expect(recognize?.({ input: { source: 'region' } } as never))
      .resolves.toMatchObject({ text: '', source: 'region' });
  });
});
