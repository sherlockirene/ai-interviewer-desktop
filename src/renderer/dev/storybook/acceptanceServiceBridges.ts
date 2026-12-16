import type {
  AiProviderTransportResult,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { PreloadAPI } from 'preload/api';
// 中文：授权、语音、OCR 与 AI 的确定性外部接口结果。
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import type {
  OcrImageInput,
  OcrRecognitionRequest,
  OcrResult,
} from 'shared/ocr/types';
import type {
  AuthorizationCenterResult,
  AuthorizationLane,
} from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';
import type { SttEventContext } from 'shared/stt/types';
import { ACCEPTANCE_EXTERNAL_INPUTS } from './acceptanceEnvironment';
import type { AcceptanceGroupContract } from './acceptanceMethodPolicy';
import { ACCEPTANCE_DOCUMENT_OCR_TEXT } from './fixtures/acceptanceDocumentImage';
import type { FullApplicationAcceptanceScenario } from './fullApplicationAcceptanceScenarios';
const FIXTURE_NOW = ACCEPTANCE_EXTERNAL_INPUTS.now;
/** 中文：构造不访问宿主权限中心的确定性授权结果。 */
const createAuthorizationResult = (
  /** 中文：本次验收权限请求的目标车道。 */
  lane: AuthorizationLane,
  /** 中文：结果阶段，保持与正式权限 API 契约一致。 */
  phase: 'detect_result' | 'authorize_result',
  /** 中文：是否展示用户拒绝授权后的可恢复异常。 */
  denied: boolean
): AuthorizationCenterResult => {
  const status: PermissionStatus = denied ? 'denied' : 'granted';
  const action = denied ? 'open_settings' : 'none';
  const observation = {
    rawStatus: status,
    effectiveStatus: denied ? 'needs_user_action' : 'available',
    evidence: 'system_status',
    action,
    checkedAt: FIXTURE_NOW,
  } as const;
  const shared: Pick<
    AuthorizationCenterResult,
    | 'requestId'
    | 'lane'
    | 'phase'
    | 'resultCode'
    | 'ok'
    | 'observedAt'
    | 'actionPath'
    | 'recoveryActions'
  > = {
    requestId: `storybook-${lane}`,
    lane,
    phase,
    resultCode: denied ? 'needs_attention' : 'ok',
    ok: !denied,
    observedAt: FIXTURE_NOW,
    actionPath: [],
    recoveryActions: denied ? ['open_settings'] : ['none'],
  };

  if (lane === 'global_mic') {
    return {
      ...shared,
      globalMic: {
        observation: { ...observation, permissionId: 'microphone' },
        status,
        needsAttention: denied,
        recommendedAction: denied ? 'open_settings' : 'none',
      },
    };
  }

  return {
    ...shared,
    screenCapture: {
      observation: { ...observation, permissionId: 'screen' },
      permissionGranted: !denied,
      capabilityAvailable: !denied,
      source: 'system_audio',
      status,
      needsAttention: denied,
      recommendedAction: denied ? 'open_settings' : 'none',
      requiresManualSetup: denied,
    },
  };
};

/** 中文：授权桥仅返回 Story 内的固定状态，绝不弹出系统权限对话框。 */
export const createAcceptanceAuthorizationBridge = (
  /** 中文：决定 Story 显示正常权限还是拒绝权限场景。 */
  scenario: FullApplicationAcceptanceScenario
) => {
  const denied = scenario === 'stt-permission-denied';
  return {
    detect: async (input: { lane: AuthorizationLane }) =>
      createAuthorizationResult(input.lane, 'detect_result', denied),
    authorize: async (input: { lane: AuthorizationLane }) =>
      createAuthorizationResult(input.lane, 'authorize_result', denied),
  };
};

/** 中文：STT 事件只在验收内存中回放，不读取设备或连接原生服务。 */
export const createAcceptanceSttBridge = (
  /** 中文：只在权限异常场景拒绝；两个使用态回放确定性示例事件。 */
  scenario: FullApplicationAcceptanceScenario,
  language: 'zh-CN' | 'en' = 'zh-CN'
): {
  api: AcceptanceGroupContract<'stt'>;
  dispose: () => void;
} => {
  const permissionDenied = scenario === 'stt-permission-denied';
  type PartialListener = Parameters<PreloadAPI['stt']['onPartial']>[0];
  type FinalListener = Parameters<PreloadAPI['stt']['onFinal']>[0];
  type LevelListener = Parameters<PreloadAPI['stt']['onLevel']>[0];
  type LevelPayload = Parameters<LevelListener>[0];
  const partialListeners = new Set<PartialListener>();
  const finalListeners = new Set<FinalListener>();
  const levelListeners = new Set<LevelListener>();
  const timers: ReturnType<typeof setTimeout>[] = [];
  let disposed = false;
  let activeEventContext: SttEventContext | undefined;

  const clearTimers = () => {
    while (timers.length > 0) {
      const timer = timers.pop();
      if (timer !== undefined) clearTimeout(timer);
    }
  };
  const emitPartial = (
    text: string,
    textMode: 'append' | 'replace',
    context?: SttEventContext
  ) => {
    for (const listener of partialListeners) {
      listener(text, context, undefined, undefined, textMode);
    }
  };
  const emitFinal = (text: string, context?: SttEventContext) => {
    for (const listener of finalListeners) listener(text, context);
  };
  const emitLevel = (bufferedSeconds: number, level: number, seed: number) => {
    let randomState = (seed * 0x9e3779b1) >>> 0 || 1;
    const random = () => {
      randomState ^= randomState << 13;
      randomState ^= randomState >>> 17;
      randomState ^= randomState << 5;
      return (randomState >>> 0) / 0x1_0000_0000;
    };
    let syllableBinsRemaining = 0;
    let syllableBinsTotal = 0;
    let syllableIntensity = 0;
    const waveformBins = Array.from({ length: 48 }, (_, index) => {
      if (syllableBinsRemaining <= 0) {
        syllableBinsTotal = 2 + Math.floor(random() * 5);
        syllableBinsRemaining = syllableBinsTotal;
        syllableIntensity =
          random() < 0.18 ? 0.025 + random() * 0.055 : 0.28 + random() * 0.72;
      }
      const syllablePosition = syllableBinsTotal - syllableBinsRemaining;
      syllableBinsRemaining -= 1;
      const envelope =
        syllablePosition === 0
          ? 0.62
          : syllablePosition === syllableBinsTotal - 1
            ? 0.72
            : 0.9;
      const levelScale = 0.76 + Math.min(0.3, level) * 0.5;
      const variation = 0.2 + random() * 1.3;
      return (
        Math.round(
          Math.min(
            0.98,
            0.018 + syllableIntensity * envelope * variation * levelScale
          ) * 100
        ) / 100
      );
    });
    const payload: LevelPayload = {
      level,
      bufferedSeconds,
      stableBufferedSeconds: bufferedSeconds,
      waveformBins,
      speechActive: true,
    };
    for (const listener of levelListeners) listener(payload);
  };
  const onPartial: PreloadAPI['stt']['onPartial'] = listener => {
    partialListeners.add(listener);
    return () => {
      partialListeners.delete(listener);
    };
  };
  const onFinal: PreloadAPI['stt']['onFinal'] = listener => {
    finalListeners.add(listener);
    return () => {
      finalListeners.delete(listener);
    };
  };
  const onLevel: PreloadAPI['stt']['onLevel'] = listener => {
    levelListeners.add(listener);
    return () => {
      levelListeners.delete(listener);
    };
  };
  const dispose = () => {
    disposed = true;
    clearTimers();
    partialListeners.clear();
    finalListeners.clear();
    levelListeners.clear();
  };

  const api: AcceptanceGroupContract<'stt'> = {
    startListeningWithRoute: async (
      /** 中文：正式设置冻结的 Provider/Service；Story 不重写用户选择。 */
      input: Parameters<PreloadAPI['stt']['startListeningWithRoute']>[0]
    ): Promise<void> => {
      if (permissionDenied) {
        throw Object.assign(new Error('storybook_screen_permission_denied'), {
          code: 'permission_denied',
          reason: 'screen_permission_denied',
        });
      }
      if (disposed) return;
      clearTimers();
      const eventContext =
        input.sessionGeneration !== undefined &&
        input.sessionId &&
        input.scopeKey
          ? {
              sessionGeneration: input.sessionGeneration,
              sessionId: input.sessionId,
              scopeKey: input.scopeKey,
            }
          : undefined;
      activeEventContext = eventContext;
      const sentenceMode = scenario === 'stt-sentence-capture';
      const events = sentenceMode
        ? [
            {
              delay: 480,
              text:
                language === 'en'
                  ? 'A production API suddenly starts timing out. How would you determine whether the bottleneck is the database, cache, or network?'
                  : '线上接口出现突发超时，你会怎样确认瓶颈来自数据库、缓存还是网络？',
              bufferedSeconds: 11,
              level: 0.42,
            },
          ]
        : scenario === 'stt-long-running'
          ? [
              {
                delay: 160,
                text:
                  language === 'en'
                    ? 'First, define the business impact and recovery targets, including RTO and RPO.'
                    : '先把目标拆成业务影响和恢复指标，明确 RTO 与 RPO。',
                bufferedSeconds: 142,
                level: 0.29,
              },
              {
                delay: 480,
                text:
                  language === 'en'
                    ? 'Then plan the migration around data replication, traffic routing, failover, and dependency mapping.'
                    : '再从数据复制、流量调度、故障切换和依赖梳理推进迁移。',
                bufferedSeconds: 176,
                level: 0.38,
              },
              {
                delay: 800,
                text:
                  language === 'en'
                    ? 'Expand traffic gradually at each stage, and validate stability with latency, error rates, and failback drills.'
                    : '每阶段逐步扩大灰度，并用延迟、错误率和回切演练验证稳定性。',
                bufferedSeconds: 214,
                level: 0.33,
              },
            ]
          : [];

      events.forEach((event, index) => {
        timers.push(
          setTimeout(() => {
            if (disposed) return;
            emitPartial(
              event.text,
              index === 0 ? 'replace' : 'append',
              eventContext
            );
            // 中文：一句话场景选用有清晰停顿的确定性人声轮廓，避免波形像匀速测试信号。
            const waveformSeed =
              scenario === 'stt-sentence-capture' ? index + 10 : index + 3;
            emitLevel(event.bufferedSeconds, event.level, waveformSeed);
          }, event.delay)
        );
      });
    },
    stopListening: async () => {
      clearTimers();
      if (!disposed && scenario === 'stt-long-running') {
        emitFinal(
          language === 'en'
            ? 'We will start by defining the recovery time and data loss the business can tolerate.'
            : '我们先明确业务可接受的恢复时间和数据丢失范围。',
          activeEventContext
        );
      }
      activeEventContext = undefined;
      return null;
    },
    /** 中文：Story 中的句子窗口只存在于内存；清空前置窗口正常成功，不触碰真实音频。 */
    clearWindowNow: async () => undefined,
    onPartial,
    onFinal,
    onLevel,
  };

  return { api, dispose };
};

/** 中文：OCR 输入与结果只存在于内存；各场景经过正式 Renderer OCR 流程。 */
export const createAcceptanceOcrBridge = (
  /** 中文：选择本次验收要复现的 OCR 终态。 */
  scenario: FullApplicationAcceptanceScenario
) => {
  const image: OcrImageInput = {
    image: new Uint8Array([137, 80, 78, 71]),
    format: 'image/png',
    width: 1,
    height: 1,
    source: 'region',
  };

  return {
    captureScreenshot: async () => structuredClone(image),
    recognizeScreenshot: async (
      /** 中文：生产 OCR 运行时冻结后的路由与内存截图输入。 */
      request: OcrRecognitionRequest
    ): Promise<OcrResult> => {
      if (scenario === 'ocr-failure') {
        throw Object.assign(new Error('storybook_ocr_unavailable'), {
          code: 'provider_unavailable',
        });
      }
      return {
        text:
          scenario === 'context-document-import' ||
          (scenario === 'knowledge-import-awaiting-confirmation' &&
            request.input?.source === 'document')
            ? ACCEPTANCE_DOCUMENT_OCR_TEXT
            : '',
        blocks: [],
        createdAt: FIXTURE_NOW,
        source: request.input?.source ?? 'region',
      };
    },
    /** 中文：验收 OCR 不启动任务；取消不存在的请求并明确返回 false。 */
    cancelRecognition: async () => false,
  };
};

/** 中文：模拟配置正确但当前 AI Provider 不可用，不发起任何真实请求。 */
export const createUnavailableAiBridge = (): AcceptanceGroupContract<'ai'> => {
  const rejectUnavailable: NonNullable<
    AiServiceFacade['executeAiTask']
  > = async () => {
    throw Object.assign(new Error('storybook_ai_provider_unavailable'), {
      code: 'provider_not_configured',
    });
  };
  const streamUnavailable: NonNullable<AiServiceFacade['streamAiTask']> = (
    /** 中文：保持真实统一文本任务输入签名，但验收桥不会读取或发送它。 */
    _input,
    /** 中文：通过正式流事件边界报告 Provider 异常。 */
    onEvent
  ) => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      onEvent({
        type: 'error',
        error: {
          code: 'provider_not_configured',
          message: '验收场景：AI Provider 当前不可用。',
          retryable: false,
        },
      });
    });
    return {
      cancelMode: 'hard',
      cancel: () => {
        active = false;
      },
      unsubscribe: () => {
        active = false;
      },
    };
  };
  const rejectEmbedding: NonNullable<
    PreloadAPI['ai']['generateEmbedding']
  > = async (
    /** 中文：验收请求输入仅用于匹配正式接口，不读取或发送文本。 */
    _input
  ) => {
    throw Object.assign(new Error('storybook_embedding_unavailable'), {
      code: 'provider_not_configured',
    });
  };
  const rejectEmbeddings: NonNullable<
    PreloadAPI['ai']['generateEmbeddings']
  > = async (
    /** 中文：批量验收请求输入仅用于匹配正式接口，不读取或发送文本。 */
    _input
  ) => {
    throw Object.assign(new Error('storybook_embedding_unavailable'), {
      code: 'provider_not_configured',
    });
  };
  return {
    executeAiTask: rejectUnavailable,
    generateEmbedding: rejectEmbedding,
    generateEmbeddings: rejectEmbeddings,
    streamAiTask: streamUnavailable,
    cancelAiTask: () => undefined,
    /** 中文：验收不启动 Embedding 请求，因此没有活动任务可取消。 */
    cancelEmbedding: async (
      /** 中文：生产取消接口使用的请求键；验收桥没有对应任务。 */
      _requestKey: string
    ) => false,
  };
};

/** 中文：长期记忆场景让正式检索路径遇到 Embedding 故障，同时返回确定性 QA 答案。 */
export const createMemorySearchDegradedAiBridge =
  (): AcceptanceGroupContract<'ai'> => {
    /** 中文：Story 正式问答流程使用的固定结果，不访问真实 Provider。 */
    const answer: AiProviderTransportResult = {
      rawText: JSON.stringify({
        summary: '长期记忆检索失败时，仍可使用当前问题生成回答。',
        keyPoints: ['保留当前问题和短期上下文', '不等待长期检索恢复'],
        explanation:
          '这条回答由完整应用的正式问答流程生成；Story 中的 Embedding 请求会失败，因此不会使用长期记忆。',
      }),
      model: 'qwen-plus',
      provider: { id: 'aliyun', displayName: '阿里云' },
    };
    const embeddingFailure = () =>
      Object.assign(new Error('storybook_memory_embedding_failed'), {
        code: 'provider_error',
      });
    const generateEmbedding: NonNullable<
      PreloadAPI['ai']['generateEmbedding']
    > = async (
      /** 中文：生产检索器传入的文本与冻结路由；故障夹具不读取其正文。 */
      _input
    ) => {
      throw embeddingFailure();
    };
    const generateEmbeddings: NonNullable<
      PreloadAPI['ai']['generateEmbeddings']
    > = async (
      /** 中文：生产批量检索器传入的文本与冻结路由；故障夹具不读取其正文。 */
      _input
    ) => {
      throw embeddingFailure();
    };
    const executeAiTask: NonNullable<AiServiceFacade['executeAiTask']> = async (
      /** 中文：正式问答服务组装的请求；此夹具只返回稳定答案。 */
      _input
    ) => answer;
    const streamAiTask: NonNullable<AiServiceFacade['streamAiTask']> = (
      /** 中文：正式问答服务组装的流式请求；此夹具不读取或发送请求内容。 */
      _input,
      /** 中文：通过正式流事件返回稳定的完整 QA transport 结果。 */
      onEvent
    ): AiTaskStreamSession => {
      let active = true;
      queueMicrotask(() => {
        if (!active) return;
        const event: AiTaskStreamEvent = { type: 'done', result: answer };
        onEvent(event);
      });
      return {
        cancelMode: 'hard',
        cancel: () => {
          active = false;
        },
        unsubscribe: () => {
          active = false;
        },
      };
    };

    return {
      ...createUnavailableAiBridge(),
      executeAiTask,
      generateEmbedding,
      generateEmbeddings,
      streamAiTask,
    };
  };

/** 中文：模拟面试出题只在验收环境提供确定性结果，不访问真实 AI。 */
export const createMockInterviewAiBridge = (): AcceptanceGroupContract<'ai'> => {
  const answer = (question: string, taskType?: string): AiProviderTransportResult => {
    if (taskType === 'replay-card-review') {
      return { rawText: JSON.stringify({ intent: '核实方案边界', expectedCapabilities: ['故障处理'], dimensions: { coverage: { score: 60, evidence: '回答说明了基本方案', detail: { strength: '说明了处理思路', gap: '需要核实失败后的保障', improvementAction: '补充失败处理', rewriteExample: '加入可靠补偿机制' } } }, overall: { summary: '已说明基本思路，仍需核实失败保障', fullRewriteExample: '说明方案、失败保障与验证方式。' }, reviewFocus: '失败保障', priority: 'high' }), model: 'storybook', provider: { id: 'storybook', displayName: '验收模拟' } };
    }
    if (taskType === 'interview-context-resume' || taskType === 'interview-context-job') {
      const extractedInfo = taskType === 'interview-context-resume'
        ? { name: '示例候选人', currentPosition: '后端工程师', coreSkills: ['Java', 'Redis', 'Kafka'] }
        : { title: '后端开发工程师', coreSkills: ['缓存', '消息队列'] };
      return { rawText: JSON.stringify({ extractedInfo, generatedTitle: '模拟面试示例', compactSummary: '验收用示例资料' }), model: 'storybook', provider: { id: 'storybook', displayName: '验收模拟' } };
    }
    let previous = '';
    try { const input = JSON.parse(question); previous = input.previousQuestion ?? input['当前题'] ?? input.questionText ?? ''; } catch { /* 验收输入不是 JSON 时使用首题。 */ }
    const topics = ['请介绍一次你负责的缓存设计。', '如果缓存删除失败，你会如何保证最终一致性？', '如何验证重试机制不会造成重复处理？', '系统流量突增时，你会如何定位瓶颈？', '消息积压时你如何定位消费瓶颈？', '你会如何设计消息消费的幂等机制？', '发生线上故障时你如何组织止损和恢复？', '你会如何验证服务扩容后的稳定性？'];
    const index = topics.indexOf(previous);
    return { rawText: JSON.stringify({ questionText: topics[(index + 1) % topics.length], referenceAnswer: { summary: '结合实际经历说明方案。', keyPoints: ['说明设计', '分析取舍', '验证结果'], explanation: '结合岗位场景解释设计与验证。' }, evaluationFocus: ['设计能力'], difficulty: 'intermediate', rationale: '结合岗位经历' }), model: 'storybook', provider: { id: 'storybook', displayName: '验收模拟' } };
  };
  const executeAiTask: NonNullable<AiServiceFacade['executeAiTask']> = async input => answer(typeof input === 'string' ? input : input.question, typeof input === 'string' ? undefined : input.requestMeta?.taskType);
  const streamAiTask: NonNullable<AiServiceFacade['streamAiTask']> = (input, onEvent) => {
    let active = true;
    queueMicrotask(() => { if (active) onEvent({ type: 'done', result: answer(typeof input === 'string' ? input : input.question, typeof input === 'string' ? undefined : input.requestMeta?.taskType) }); });
    return { cancelMode: 'hard', cancel: () => { active = false; }, unsubscribe: () => { active = false; } };
  };
  return { ...createUnavailableAiBridge(), executeAiTask, streamAiTask };
};
