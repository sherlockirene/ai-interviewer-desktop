// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewSession } from 'shared/interview-replay/types';
import type {
  CardMemoryState,
  CardReviewLog,
  CommitPracticeReviewInput,
  PracticeAttempt,
  ReviewPracticeSession,
  ReviewPlanVersionBundle,
  ReviewPlanProposal,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import { calculateReviewPlanCompleteness } from 'shared/review-plan/types';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { evaluateReviewPlanDeterministically } from 'renderer/application/domain/reviewPlan/ReviewPlanEvaluationService';
import { generateDailyReviewQueue } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import { DEMO_SESSIONS } from 'renderer/features/demoData/sessions';
import { resolveReviewPlanCompletenessMode } from 'renderer/features/reviewPlan/model/reviewPlanCompletenessMode';
import { getKnowledgeDocumentImportRuntime } from 'renderer/application/runtime/bootstrap/knowledgeDocumentImportRuntime';
import { installFullApplicationAcceptanceRuntime } from '../fullApplicationAcceptanceRuntime';
import { createFullApplicationAcceptanceReviewPlanBridge } from '../fullApplicationAcceptanceReviewPlan';
import {
  createFullApplicationAcceptanceScenarioSettingsPatch,
  createFullApplicationAcceptanceSettingsPatch,
} from '../fullApplicationAcceptanceSettings';
import { ACCEPTANCE_EXTERNAL_INPUTS } from '../acceptanceEnvironment';
import { createAcceptanceSttBridge } from '../acceptanceServiceBridges';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { resolveFullApplicationAcceptanceScenario } from '../fullApplicationAcceptanceScenarios';

describe('完整应用验收 Story 运行时', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    cleanups.splice(0).forEach(cleanup => cleanup());
  });

  it('模拟面试音频证据使用隔离内存，支持保存播放和删除', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, { scenario: 'mock-interview' });
    cleanups.push(cleanup);
    const api = window.App!.audioRecording;
    const saved = await api.saveGeneratedPlaybackAudio({ assetId: 'a', audio: new ArrayBuffer(48) });
    expect((await api.readPlaybackAudio({ path: saved.path })).audio.byteLength).toBe(48);
    await api.deletePlaybackAudio({ path: saved.path });
    await expect(api.readPlaybackAudio({ path: saved.path })).rejects.toThrow();
  });

  it('入库完成验收场景使用内存存档提供真实统计并排除待处理队列', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, { scenario: 'knowledge-source-ready' });
    cleanups.push(cleanup);
    const runtime = getKnowledgeDocumentImportRuntime();
    await runtime.restore();
    expect(runtime.getState().jobs).toEqual(expect.arrayContaining([expect.objectContaining({ knowledgeBaseId: 'story-ready', status: 'ready', metrics: expect.objectContaining({ chunkCount: 1, embeddingDurationMs: 460 }) })]));
    expect(runtime.getState().items ?? []).toHaveLength(0);
    expect(useSettingsStore.getState().knowledgeBases).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'story-ready', fileSource: true })]));
  });

  it('在验收场景删除资料只操作内存，不访问本机或云端网络', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, { scenario: 'knowledge-source-ready' });
    cleanups.push(cleanup);
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected network'));
    try {
      const runtime = getKnowledgeDocumentImportRuntime();
      await runtime.restore();
      await runtime.removeKnowledgeBase('story-ready');
      expect(request).not.toHaveBeenCalled();
      expect((await window.App.knowledgeImports.list()).find(job => job.knowledgeBaseId === 'story-ready')).toBeUndefined();
    } finally { request.mockRestore(); }
  });

  it('验收场景确认入库仅使用内存写入器，不请求网络', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, { scenario: 'knowledge-import-awaiting-confirmation' });
    cleanups.push(cleanup);
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected network'));
    try {
      const runtime = getKnowledgeDocumentImportRuntime();
      await runtime.restore();
      await runtime.confirm('b8a3b630-68e1-4ccb-9a53-e6fd200a5101');
      expect(runtime.getState().jobs[0].status).toBe('ready');
      expect(request).not.toHaveBeenCalled();
    } finally { request.mockRestore(); }
  });

  it.each([
    {
      scenario: 'knowledge-import-awaiting-confirmation',
      jobId: 'b8a3b630-68e1-4ccb-9a53-e6fd200a5101',
      knowledgeBaseId: 'f8cae670-e460-4b47-9de7-ef796bc692af',
      status: 'awaiting_confirmation',
      name: 'Storybook 待确认导入',
    },
    {
      scenario: 'knowledge-import-failed-partial',
      jobId: 'a7d9e42a-2c61-48ba-88c1-bc8365b57ff0',
      knowledgeBaseId: 'a14847ad-6b0a-4dc4-b953-86efea32cf98',
      status: 'failed',
      name: 'Storybook 部分确认失败导入',
    },
    {
      scenario: 'knowledge-import-paused',
      jobId: '1548a357-bb91-4f92-81a6-9fb2c42c44b8',
      knowledgeBaseId: '49fa7b22-e80b-43e2-ae36-541aac0d8681',
      status: 'paused',
      name: 'Storybook 已暂停索引',
    },
  ])('$scenario 通过内存 IO 恢复真实导入运行时且不请求 Embedding', async ({
    scenario,
    jobId,
    knowledgeBaseId,
    status,
    name,
  }) => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: resolveFullApplicationAcceptanceScenario(scenario),
    });
    cleanups.push(cleanup);

    const storedJobs = await window.App.knowledgeImports.list();
    expect(storedJobs).toHaveLength(1);
    expect(storedJobs[0]).toMatchObject({
      id: jobId,
      knowledgeBaseId,
      status,
      embedding: {
        route: {
          domain: 'embedding',
          providerId: 'aliyun',
          source: 'byok',
          model: 'text-embedding-v3',
          secretsProfileId: 'default',
          credentialId: 'storybook-dashscope',
        },
      },
    });

    const generateEmbedding = vi.fn(async () => ({ embedding: [0] }));
    const generateEmbeddings = vi.fn(async () => ({ embeddings: [[0]] }));
    Reflect.set(window.App.ai, 'generateEmbedding', generateEmbedding);
    Reflect.set(window.App.ai, 'generateEmbeddings', generateEmbeddings);
    const saveJob = vi.spyOn(window.App.knowledgeImports, 'save');

    const runtime = getKnowledgeDocumentImportRuntime();
    await runtime.restore();

    const restored = runtime.getState();
    expect(restored.jobs).toHaveLength(1);
    expect(restored.jobs[0]).toMatchObject({ id: jobId, status });
    const knowledgeBase = useSettingsStore
      .getState()
      .knowledgeBases.find(base => base.id === knowledgeBaseId);
    expect(knowledgeBase).toMatchObject({
      id: knowledgeBaseId,
      name,
      source: 'file',
      searchEnabled: false,
      indexingStatus: status,
      embeddingProviderId: 'aliyun',
      embeddingModel: 'text-embedding-v3',
    });

    if (scenario === 'knowledge-import-awaiting-confirmation') {
      expect(restored.preview).toMatchObject({
        name,
        text: '验收专用的合成缓存说明。',
        source: 'byok',
        model: 'text-embedding-v3',
      });
    } else {
      expect(restored.preview).toBeUndefined();
      expect(restored.jobs[0]?.chunks).toHaveLength(2);
      expect(
        restored.jobs[0]?.chunks.filter(
          chunk => chunk.status === 'acknowledged'
        )
      ).toHaveLength(1);
    }

    expect(generateEmbedding).not.toHaveBeenCalled();
    expect(generateEmbeddings).not.toHaveBeenCalled();
    expect(saveJob).not.toHaveBeenCalled();
  });

  it('为一句话捕获输出有停顿与音量起伏的非周期语音波形', async () => {
    vi.useFakeTimers();
    const bridge = createAcceptanceSttBridge('stt-sentence-capture');
    cleanups.push(() => {
      bridge.dispose();
      vi.useRealTimers();
    });
    let waveformBins: number[] = [];
    let transcript = '';
    bridge.api.onLevel(event => {
      waveformBins = event.waveformBins ?? [];
    });
    bridge.api.onPartial((text, _context, _provider, _segment, textMode) => {
      transcript = textMode === 'append' ? `${transcript}${text}` : text;
    });

    await bridge.api.startListeningWithRoute({
      route: {
        domain: 'stt',
        providerId: 'tencent-asr',
      } as Parameters<typeof bridge.api.startListeningWithRoute>[0]['route'],
    });
    await vi.advanceTimersByTimeAsync(600);

    expect(transcript).toBe(
      '线上接口出现突发超时，你会怎样确认瓶颈来自数据库、缓存还是网络？'
    );
    expect(waveformBins).toHaveLength(48);
    expect(new Set(waveformBins).size).toBeGreaterThan(28);
    expect(Math.min(...waveformBins)).toBeLessThan(0.14);
    expect(Math.max(...waveformBins)).toBeGreaterThan(0.65);
    expect(waveformBins.filter(value => value < 0.14).length).toBeGreaterThanOrEqual(8);
    const speechPauseTransitions = waveformBins
      .slice(1)
      .filter((value, index) => (value < 0.14) !== (waveformBins[index]! < 0.14));
    expect(speechPauseTransitions.length).toBeGreaterThanOrEqual(8);
    const nearPeriodDelta = waveformBins
      .slice(0, 37)
      .reduce(
        (sum, value, index) => sum + Math.abs(value - waveformBins[index + 11]!),
        0
      ) / 37;
    expect(nearPeriodDelta).toBeGreaterThan(0.12);
  });

  it('一句话识别场景可在内存中正常清空句子窗口', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'stt-sentence-capture',
    });
    cleanups.push(cleanup);

    expect(window.App.stt?.clearWindowNow).toBeTypeOf('function');
    await expect(window.App.stt?.clearWindowNow?.()).resolves.toBeUndefined();
  });

  it('将正式演示会话映射到可变的内存桥接，并在卸载后恢复窗口状态', async () => {
    const target = window;
    const originalApp = target.App;
    const originalSeedMarker = target.localStorage.getItem('demoData.seeded');
    const cleanup = await installFullApplicationAcceptanceRuntime(target);
    cleanups.push(cleanup);

    const sessions = await target.App.interviewReplay.listSessions({
      limit: 10,
      order: 'desc',
    });

    expect(sessions).toHaveLength(DEMO_SESSIONS.length);
    expect(sessions[0]?.title).toBe(DEMO_SESSIONS[0]?.session.title);
    expect(await target.App.interviewReplay.countSessions()).toBe(
      DEMO_SESSIONS.length
    );
    expect(target.localStorage.getItem('demoData.seeded')).toBe('8');

    cleanup();
    expect(target.App).toBe(originalApp);
    expect(target.localStorage.getItem('demoData.seeded')).toBe(
      originalSeedMarker
    );
  });

  it('英文完整应用安装英文演示会话与复盘资料', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      initialSettings: { language: 'en' },
    });
    cleanups.push(cleanup);

    const sessions = await window.App.interviewReplay.listSessions({
      limit: 10,
      order: 'desc',
    });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.title).toBe('[Full Demo] Platform B · Backend Engineer');

    const cards = await window.App.interviewReplay.listCards(
      sessions[0]!.id
    );
    expect(cards).toHaveLength(5);
    expect(cards[0]?.questionText).toContain('100× traffic');
    expect(cards[0]?.metadata?.candidateAnswerText).toContain(
      'I would estimate peak QPS first'
    );
    expect(cards[0]?.metadata?.review).toMatchObject({
      intent: expect.stringContaining('Assesses how the candidate'),
    });
  });

  it('在内存中支持新增会话而不会写入持久化接口', async () => {
    const target = window;
    const cleanup = await installFullApplicationAcceptanceRuntime(target);
    cleanups.push(cleanup);
    const created = await target.App.interviewReplay.upsertSession({
      id: 'storybook-session',
      title: 'Storybook 临时会话',
      startedAt: 1_791_590_400_000,
    });

    expect(created.title).toBe('Storybook 临时会话');
    expect(
      (await target.App.interviewReplay.listSessions()).some(
        (session: InterviewSession) => session.id === 'storybook-session'
      )
    ).toBe(true);
  });

  it('为真实主界面提供无副作用的导航订阅接口', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);

    expect(() => window.App.onNavigate(() => undefined)).not.toThrow();
  });

  it('在局域网 Story 缺少 randomUUID 时提供兼容并在卸载后恢复', async () => {
    const target = window;
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      target.crypto,
      'randomUUID'
    );
    let cleanup: (() => void) | undefined;

    try {
      Object.defineProperty(target.crypto, 'randomUUID', {
        configurable: true,
        value: undefined,
      });
      cleanup = await installFullApplicationAcceptanceRuntime(target);
      cleanups.push(cleanup);

      expect(typeof target.crypto.randomUUID).toBe('function');
      expect(target.crypto.randomUUID()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );

      cleanup();
      expect(
        Object.getOwnPropertyDescriptor(target.crypto, 'randomUUID')
      ).toEqual({
        configurable: true,
        enumerable: false,
        value: undefined,
        writable: false,
      });
    } finally {
      cleanup?.();
      if (originalDescriptor) {
        Object.defineProperty(target.crypto, 'randomUUID', originalDescriptor);
      } else {
        Reflect.deleteProperty(target.crypto, 'randomUUID');
      }
    }
  });

  it('将整轮复盘方向建议保存在 Story 内存中', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    const proposal: StudyDirectionProposal = {
      id: 'storybook-direction',
      source: {
        kind: 'session_review',
        sessionId: 'demo-session',
        reviewFingerprint: 'storybook-fingerprint',
      },
      suggestion: {
        id: 'storybook-suggestion',
        title: '补齐容灾边界',
        reason: '缺少回切验证',
        expectedOutcome: '能覆盖失败与恢复路径',
        relatedEvidenceIds: [],
        focusDimensions: ['可靠性'],
        priority: 'high',
      },
      relatedCardIds: [],
      inputFingerprint: 'storybook-fingerprint',
      status: 'available',
      createdAt: Date.UTC(2026, 9, 10, 12, 0, 0),
    };

    await window.App.reviewPlan.saveStudyDirectionProposal(proposal);

    expect(
      await window.App.reviewPlan.getStudyDirectionProposal(proposal.id)
    ).toEqual(proposal);
  });

  it('在隔离内存中保存、读取并结束复习练习会话', async () => {
    const bridge = createFullApplicationAcceptanceReviewPlanBridge();
    const session: ReviewPracticeSession = {
      sessionId: 'storybook-practice-session',
      planId: 'plan-backend',
      planVersionId: 'version-backend-v1',
      practiceMode: 'scheduled',
      queueItems: [
        {
          id: 'scheduled:card-1',
          cardId: 'card-1',
          practiceMode: 'scheduled',
        },
      ],
      currentIndex: 0,
      status: 'active',
      startedAt: 1_791_640_800_000,
      updatedAt: 1_791_640_800_000,
    };

    await bridge.savePracticeSession(session);
    const loaded = await bridge.getPracticeSession(session.sessionId);
    expect(loaded).toEqual(session);
    expect(await bridge.getActivePracticeSession(session.planId)).toEqual(
      session
    );

    loaded!.queueItems[0]!.cardId = 'mutated-outside-bridge';
    expect(await bridge.getPracticeSession(session.sessionId)).toEqual(session);

    await bridge.savePracticeSession({
      ...session,
      status: 'completed',
      completedAt: session.updatedAt + 1,
      updatedAt: session.updatedAt + 1,
    });
    expect(await bridge.getActivePracticeSession(session.planId)).toBeNull();
  });

  it('提供脱敏的示例 BYOK 状态供 AI 服务卡片验收', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);

    const snapshots = await window.App.byokSecrets.listProfileProviderSnapshots(
      'default'
    );
    expect(snapshots).toEqual([
      expect.objectContaining({
        providerId: 'aliyun',
        lastUsedCredentialId: 'storybook-dashscope',
        credentialSummaries: [
          expect.objectContaining({
            credentialId: 'storybook-dashscope',
            label: '验收用 DashScope',
            displayMask: '•••• Storybook',
          }),
        ],
      }),
      expect.objectContaining({
        providerId: 'tencent-asr',
        lastUsedCredentialId: 'storybook-tencent-asr',
        credentialSummaries: [
          expect.objectContaining({
            credentialId: 'storybook-tencent-asr',
            label: '验收用 Tencent ASR',
            displayMask: '•••• Storybook',
          }),
        ],
      }),
    ]);
    expect(JSON.stringify(snapshots)).not.toMatch(/apiKey|secret/i);
  });

  it('只为一句话识别场景在内存中恢复 Storybook 假凭据', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window, {
      scenario: 'stt-sentence-capture',
    });
    cleanups.push(cleanup);

    await expect(
      window.App.byokSecrets.revealCredentialField(
        'tencent-asr',
        'storybook-tencent-asr',
        'secretKey',
        'default'
      )
    ).resolves.toEqual({ value: 'storybook-secret-key' });
    await expect(
      window.App.byokSecrets.revealCredentialField(
        'aliyun',
        'storybook-dashscope',
        'secretKey',
        'default'
      )
    ).rejects.toThrow('storybook_secret_unavailable');
  });

  it('为正式设置页准备完整且按凭据隔离的 AI/Embedding 示例路由', () => {
    const settings = createFullApplicationAcceptanceSettingsPatch(
      DEFAULT_SETTINGS
    );
    const credential = {
      secretsProfileId: 'default',
      credentialId: 'storybook-dashscope',
    };
    const credentialKey = createCapabilityCredentialKey(credential);

    expect(settings.availableProvidersByDomain).toMatchObject({
      ai: ['aliyun'],
      embedding: ['aliyun'],
      ocr: ['local-tesseract','local-ppocr'],
    });
    expect(settings.capabilitySelectionByDomain?.ai).toMatchObject({
      domain: 'ai',
      modelId: 'qwen-plus',
    });
    expect(settings.capabilitySelectionByDomain?.embedding).toMatchObject({
      domain: 'embedding',
      modelId: 'text-embedding-v3',
    });
    expect(settings.capabilitySelectionByDomain?.ocr).toMatchObject({
      domain: 'ocr',
      bindingId: expect.stringContaining('local-tesseract'),
    });
    expect(
      settings.capabilityModelCatalogs?.ai?.aliyun?.byok?.[credentialKey]
    ).toContain('qwen-plus');
    expect(
      settings.capabilityModelCatalogs?.embedding?.aliyun?.byok?.[
        credentialKey
      ]
    ).toContain('text-embedding-v3');
  });

  it('为一句话识别准备符合正式路由的内存 Tencent BYOK 绑定', () => {
    const settings = createFullApplicationAcceptanceScenarioSettingsPatch(
      DEFAULT_SETTINGS,
      'stt-sentence-capture'
    );
    const selected = settings.capabilitySelectionByDomain?.stt;
    const binding = selected?.bindingId
      ? settings.capabilityBindingsById?.[selected.bindingId]
      : undefined;

    expect(settings.availableProvidersByDomain?.stt).toContain('tencent-asr');
    expect(binding).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'storybook-tencent-asr',
      validation: 'valid',
    });
  });

  it('为正式知识库列表提供可检索的本地示例库', () => {
    const settings = createFullApplicationAcceptanceSettingsPatch(
      DEFAULT_SETTINGS
    );

    expect(settings.knowledgeBases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'storybook-kb-system-design',
          name: '系统设计复习笔记',
          source: 'file',
          searchEnabled: true,
          embeddingProviderId: 'aliyun',
          embeddingModel: 'text-embedding-v3',
        }),
        expect.objectContaining({
          id: 'storybook-kb-backend-cases',
          name: '后端项目案例库',
          source: 'file',
          searchEnabled: true,
          embeddingProviderId: 'aliyun',
          embeddingModel: 'text-embedding-v3',
        }),
      ])
    );
  });

  it('向正式复习计划页面提供可浏览的计划与版本数据', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);

    const plans = await window.App.reviewPlan.listPlans({
      includeArchived: true,
    });
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({
      id: 'plan-backend',
      status: 'active',
    });

    const bundle = (await window.App.reviewPlan.getCurrentPlanBundle(
      plans[0]!.id
    )) as ReviewPlanVersionBundle | null;
    expect(bundle).toMatchObject({
      plan: { id: 'plan-backend', status: 'active' },
      version: { title: '后端面试冲刺' },
      stages: [
        { title: '结论先行' },
        { title: '证据与边界' },
        { title: '整轮串联' },
      ],
    });
    expect(bundle?.cards.length).toBeGreaterThan(0);

    const cardIds = bundle!.cards.map(
      (card: ReviewPlanVersionBundle['cards'][number]) => card.cardId
    );
    const attempts = await Promise.all(
      cardIds.map(cardId =>
        window.App.reviewPlan.listPracticeAttempts(cardId)
      )
    );
    expect(attempts.flat().length).toBeGreaterThan(0);
    expect(
      await window.App.reviewPlan.listCardMemoryStates(cardIds)
    ).not.toHaveLength(0);
    expect(
      await window.App.reviewPlan.getPracticeCard(cardIds[0]!)
    ).toMatchObject({ cardId: cardIds[0] });
  });

  it('为当前版本提供完整提案产物，避免正式总览误报结构缺失', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);

    const plans = await window.App.reviewPlan.listPlans();
    const bundle = (await window.App.reviewPlan.getCurrentPlanBundle(
      plans[0]!.id
    )) as ReviewPlanVersionBundle;
    const artifactId = bundle.version.proposalArtifactId;
    expect(artifactId).toBeTruthy();

    const artifact = await window.App.reviewPlan.getArtifact(artifactId!);
    expect(artifact?.kind).toBe('plan_proposal');
    const proposal = artifact?.payload as ReviewPlanProposal;
    const expectedEvidenceIds = proposal.cardAssignments.map(
      assignment => assignment.evidenceId
    );
    expect(
      calculateReviewPlanCompleteness(proposal, expectedEvidenceIds, {
        mode: resolveReviewPlanCompletenessMode(bundle),
      })
    ).toEqual({
      percentage: 100,
      level: 'complete',
      missingLabels: [],
      hasCriticalMissing: false,
    });
  });

  it('在隔离 Story 中展示确定性评估而不误报 AI 请求失败', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);

    const plans = await window.App.reviewPlan.listPlans();
    const evaluation = await window.App.reviewPlan.getLatestEvaluation(
      plans[0]!.id
    );
    expect(evaluation).toMatchObject({
      aiStatus: 'not_requested',
      triggerReasons: [],
      diagnoses: expect.arrayContaining([
        expect.objectContaining({ source: 'aggregate' }),
      ]),
    });
    expect(evaluation?.aiArtifactId).toBeUndefined();
  });

  it('复习计划验收数据在正式规则重算后不触发依赖真实 AI 的自动诊断', async () => {
    const bridge = createFullApplicationAcceptanceReviewPlanBridge();
    const [plan] = await bridge.listPlans();
    expect(plan).toBeDefined();
    const bundle = (await bridge.getCurrentPlanBundle(
      plan!.id
    )) as ReviewPlanVersionBundle;
    const cardIds = bundle.cards.map(card => card.cardId);
    const attempts: PracticeAttempt[] = (
      await Promise.all(cardIds.map(cardId => bridge.listPracticeAttempts(cardId)))
    ).flat();
    const reviewsByAttemptId: Record<string, CardReviewMetadata> = {};
    for (const attempt of attempts) {
      if (!attempt.aiReviewArtifactId) continue;
      const artifact = await bridge.getArtifact(attempt.aiReviewArtifactId);
      if (artifact?.kind === 'attempt_review') {
        reviewsByAttemptId[attempt.id] = artifact.payload as CardReviewMetadata;
      }
    }
    const memoryStates = await bridge.listCardMemoryStates(cardIds);
    const reviewLogs = await bridge.listCardReviewLogs(cardIds);
    const now = ACCEPTANCE_EXTERNAL_INPUTS.now;
    const dayStartsAt = new Date(now);
    dayStartsAt.setHours(0, 0, 0, 0);
    const queue = generateDailyReviewQueue({
      queueDate: `${dayStartsAt.getFullYear()}-${String(dayStartsAt.getMonth() + 1).padStart(2, '0')}-${String(dayStartsAt.getDate()).padStart(2, '0')}`,
      dayStartsAt: dayStartsAt.getTime(),
      dayEndsAt: dayStartsAt.getTime() + 86_400_000 - 1,
      generatedAt: now,
      bundles: [bundle],
      memoryStates,
      attempts,
      reviewsByAttemptId,
      reviewLogs,
    });
    const evaluation = evaluateReviewPlanDeterministically({
      bundle,
      attempts,
      reviewsByAttemptId,
      memoryStates,
      reviewLogs,
      queue,
      now,
    });

    expect(
      evaluation.triggerReasons.filter(
        trigger =>
          trigger.code !== 'progress_checkpoint' && trigger.tone !== 'stable'
      )
    ).toEqual([]);
  });

  it('在完整应用 Story 内存桥中保存练习草稿并可回读', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    const [plan] = await window.App.reviewPlan.listPlans();
    const bundle = await window.App.reviewPlan.getCurrentPlanBundle(plan!.id);
    const cardId = bundle!.cards[0]!.cardId;
    const card = await window.App.reviewPlan.getPracticeCard(cardId);
    const draft: PracticeAttempt = {
      id: 'storybook-practice-draft',
      cardId,
      planId: plan!.id,
      practiceMode: 'scheduled',
      planVersionId: bundle!.version.id,
      answerText: '',
      audioBindings: [],
      cardSnapshot: {
        cardId,
        contentVersion: card!.contentVersion,
        questionText: card!.questionText,
        summary: card!.summary,
        keyPoints: card!.keyPoints,
        explanation: card!.explanation,
        capturedAt: Date.UTC(2026, 9, 10, 12, 0, 0),
      },
      status: 'draft',
      startedAt: Date.UTC(2026, 9, 10, 12, 0, 0),
    };

    expect(await window.App.reviewPlan.savePracticeAttempt(draft)).toEqual(
      draft
    );
    expect(await window.App.reviewPlan.listPracticeAttempts(cardId)).toContainEqual(
      draft
    );
  });

  it('为完整应用验收计划中的每张题卡提供完整参考内容', async () => {
    const bridge = createFullApplicationAcceptanceReviewPlanBridge();
    const [plan] = await bridge.listPlans();
    const bundle = await bridge.getCurrentPlanBundle(plan!.id);
    const cards = await Promise.all(
      bundle!.cards.map(({ cardId }) => bridge.getPracticeCard(cardId))
    );

    expect(cards.every(card =>
      Boolean(card?.summary?.trim()) &&
      Boolean(card?.keyPoints?.length) &&
      Boolean(card?.explanation?.trim())
    )).toBe(true);
  });

  it('在完整应用 Story 内存桥中原子提交自评、记忆状态和复习日志', async () => {
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    const [plan] = await window.App.reviewPlan.listPlans();
    const bundle = await window.App.reviewPlan.getCurrentPlanBundle(plan!.id);
    const cardId = bundle!.cards[0]!.cardId;
    const card = await window.App.reviewPlan.getPracticeCard(cardId);
    const [storedState] = await window.App.reviewPlan.listCardMemoryStates([
      cardId,
    ]);
    const stateBefore: CardMemoryState = storedState ?? {
      cardId,
      state: 'new',
      dueAt: Date.UTC(2026, 9, 10, 12, 0, 0),
      stability: 0,
      difficulty: 0,
      elapsedDays: 0,
      scheduledDays: 0,
      learningSteps: 0,
      repetitions: 0,
      lapses: 0,
      schedulerVersion: 'fsrs-v1',
      version: 0,
    };
    const completedAt = Date.UTC(2026, 9, 10, 12, 5, 0);
    const attempt: PracticeAttempt = {
      id: 'storybook-practice-completed',
      cardId,
      planId: plan!.id,
      practiceMode: 'scheduled',
      answerText: '先确认执行计划，再验证索引调整的收益。',
      audioBindings: [],
      cardSnapshot: {
        cardId,
        contentVersion: card!.contentVersion,
        questionText: card!.questionText,
        capturedAt: completedAt - 60_000,
      },
      status: 'completed',
      selfRating: 'good',
      startedAt: completedAt - 60_000,
      completedAt,
    };
    const stateAfter: CardMemoryState = {
      ...stateBefore,
      state: 'learning',
      dueAt: completedAt + 60_000,
      stability: 1,
      difficulty: 5,
      learningSteps: 1,
      repetitions: stateBefore.repetitions + 1,
      lastReviewedAt: completedAt,
      version: stateBefore.version + 1,
    };
    const reviewLog: CardReviewLog = {
      id: `review-log:${attempt.id}`,
      cardId,
      attemptId: attempt.id,
      rating: 'good',
      reviewedAt: completedAt,
      stateBefore,
      stateAfter,
      schedulerVersion: 'fsrs-v1',
    };
    const input: CommitPracticeReviewInput = {
      attempt,
      memoryState: stateAfter,
      reviewLog,
      expectedMemoryVersion: stateBefore.version,
    };

    expect(await window.App.reviewPlan.commitPracticeReview(input)).toEqual(
      attempt
    );
    expect(await window.App.reviewPlan.listPracticeAttempts(cardId)).toContainEqual(
      attempt
    );
    expect(await window.App.reviewPlan.listCardMemoryStates([cardId])).toContainEqual(
      stateAfter
    );
    expect(await window.App.reviewPlan.listCardReviewLogs([cardId])).toContainEqual(
      reviewLog
    );
    await window.App.reviewPlan.commitPracticeReview(input);
    expect(await window.App.reviewPlan.listCardReviewLogs([cardId])).toEqual([
      reviewLog,
    ]);
  });

  it('浏览器没有 Web Crypto 时也能安装完整演示数据', async () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', undefined);
    try {
      const cleanup = await installFullApplicationAcceptanceRuntime(window);
      cleanups.push(cleanup);
      expect(await window.App.interviewReplay.countSessions()).toBe(
        DEMO_SESSIONS.length
      );
      const session = await window.App.interviewReplay.getSession(
        DEMO_SESSIONS[0]!.session.id
      );
      const cards = await window.App.interviewReplay.listCards(
        DEMO_SESSIONS[0]!.session.id
      );
      expect(session?.metadata?.review).toMatchObject({ status: 'ready' });
      expect(cards[0]?.metadata?.review).toMatchObject({ status: 'ready' });
    } finally {
      vi.stubGlobal('crypto', originalCrypto);
    }
  });
});
