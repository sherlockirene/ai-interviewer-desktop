import i18next from 'i18next';
import { getStreamThrottleSettings } from 'lib/ai/stream/streamThrottleStore';
import type { InterviewCardRepository } from 'renderer/application/cards/InterviewCardRepository';
import type { InterviewCardSnapshot } from 'renderer/application/cards/InterviewCardSnapshot';
import { UnifiedAiRequestOrchestrator } from 'renderer/application/flows/ai/aiRequestExecution';
import type { AiRequestDeps } from 'renderer/application/flows/ai/aiRequestFlowTypes';
import {
  type AiTaskBusinessAdapter,
  createAiTaskBusinessAdapter,
} from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import { AiTaskDeliveryExecutor } from 'renderer/application/flows/ai/aiTaskDeliveryExecutor';
import {
  type AiTaskPresentationRegistry,
  getAiTaskPresentationRegistry,
} from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { getAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';

/** 创建 AI 运行时所需的公共依赖；不包含请求身份和任务业务字段。 */
export type AiTaskRuntimeFactoryInput = Omit<
  AiRequestDeps,
  'requestId' | 'cardId' | 'groupId' | 'interviewCardRepository'
> & {
  /** 中文：已有的卡片读取仓库；未提供会话读取器时直接复用。 */
  interviewCardRepository?: InterviewCardRepository;
  /** 中文：按会话读取只读卡片快照，缺省时使用空仓库。 */
  getCards?: (sessionId?: string) => InterviewCardSnapshot[];
  /** 中文：生成一个新的请求序号；缺省时由工厂在进程内递增。 */
  nextRequestId?: () => number;
};

/** 中文：一次任务创建时需要绑定的会话、遥测分组和卡片作用域。 */
export type AiTaskRuntimeScope = {
  /** 中文：请求所属的遥测/计费分组。 */
  groupId?: string;
  /** 中文：请求所属的面试会话，用于隔离卡片读取。 */
  sessionId?: string;
  /** 中文：请求关联的目标卡片。 */
  cardId?: string;
  /** 中文：页面快照使用的任务目标，例如 resume、job、card 或 session。 */
  target?: string;
};

/** 中文：统一创建任务编排器和结果交付执行器的工厂接口。 */
export type AiTaskRuntimeFactory = {
  /** 中文：创建一个按请求复用公共策略、Debug、Token 和交付接线的业务适配器。 */
  createBusinessAdapter: (scope?: AiTaskRuntimeScope) => AiTaskBusinessAdapter;
  /** 中文：窗口内共享的按请求作用域页面快照注册表。 */
  readonly presentationRegistry: AiTaskPresentationRegistry;
  /** 中文：更新后续请求使用的上下文依赖；不影响已创建请求的依赖快照。 */
  updateMemoryDeps: (
    /** 中文：后续请求使用的新记忆 Provider。 */
    memoryProvider: AiRequestDeps['memoryProvider'],
    /** 中文：后续请求使用的新上下文组装器。 */
    contextAssembler: AiRequestDeps['contextAssembler']
  ) => void;
};

/** 创建只读卡片仓库，避免各业务服务重复实现相同的快照查询逻辑。 */
const createSnapshotCardRepository = (
  /** 中文：读取当前作用域卡片快照的函数。 */
  getCards: () => InterviewCardSnapshot[]
): InterviewCardRepository => ({
  getAll: () => getCards(),
  getById: cardId => getCards().find(card => card.cardId === cardId),
  getBefore: (cardId, limit) => {
    if (limit <= 0) {
      return [];
    }
    const cards = getCards();
    const index = cards.findIndex(card => card.cardId === cardId);
    return index <= 0 ? [] : cards.slice(Math.max(0, index - limit), index);
  },
  getActiveCardId: () => null,
  setActiveCardId: () => undefined,
  removeCard: () => undefined,
});

/** 创建一次业务域复用的统一 AI 运行时工厂。 */
export const createAiTaskRuntimeFactory = (
  /** 中文：窗口级公共依赖和会话卡片读取策略。 */
  input: AiTaskRuntimeFactoryInput
): AiTaskRuntimeFactory => {
  const {
    interviewCardRepository: providedRepository,
    getCards,
    nextRequestId: configuredNextRequestId,
    ...sharedDeps
  } = input;
  const presentationRegistry =
    input.presentationRegistry ?? getAiTaskPresentationRegistry();
  const userFacingStateRegistry =
    input.userFacingStateRegistry ?? getAiTaskUserFacingStateRegistry();
  let requestId = 0;
  const nextRequestId =
    configuredNextRequestId ??
    (() => {
      requestId += 1;
      return requestId;
    });
  const defaultRepository =
    providedRepository ?? createSnapshotCardRepository(() => []);
  const getAiStreamPresentationPolicy =
    sharedDeps.getAiStreamPresentationPolicy ??
    (() => {
      const settings = getStreamThrottleSettings();
      return {
        enabled: settings.enabled,
        contentBaseIntervalMs: settings.contentBaseInterval,
        reasoningBaseIntervalMs: settings.reasoningBaseInterval,
      };
    });

  const createOrchestrator = (
    /** 中文：当前请求的会话、分组和卡片作用域。 */
    scope: AiTaskRuntimeScope = {}
  ): UnifiedAiRequestOrchestrator => {
    const sessionId = scope.sessionId;
    return new UnifiedAiRequestOrchestrator({
      ...sharedDeps,
      presentationRegistry,
      userFacingStateRegistry,
      ...(scope.sessionId !== undefined ? { sessionId: scope.sessionId } : {}),
      ...(scope.target !== undefined
        ? { presentationTarget: scope.target }
        : {}),
      getAiStreamPresentationPolicy,
      interviewCardRepository: getCards
        ? createSnapshotCardRepository(() => getCards(sessionId))
        : defaultRepository,
      requestId: nextRequestId(),
      cardId: scope.cardId,
      groupId: scope.groupId,
    });
  };

  return {
    presentationRegistry,
    createBusinessAdapter: (
      /** 中文：业务适配器默认绑定的会话、分组和卡片作用域。 */
      scope: AiTaskRuntimeScope = {}
    ): AiTaskBusinessAdapter =>
      createAiTaskBusinessAdapter({
        prepareTaskInput: (
          /** 中文：当前请求合并后的会话、卡片和遥测作用域。 */
          requestScope,
          /** 中文：当前任务的输入准备回调及请求身份。 */
          request
        ) => createOrchestrator(requestScope).prepareTaskInput(request),
        scope,
        createDeliveryExecutor: executorScope =>
          new AiTaskDeliveryExecutor(
            createOrchestrator(executorScope),
            userFacingStateRegistry
          ),
        resolveTaskExecutionPolicy: policy =>
          resolveAiTaskExecutionPolicyFromSettings({
            ...policy,
            onFallback: (preferred, actual) => {
              const params = {
                preferred: preferred.providerId,
                actual: actual.providerId,
              };
              getNotificationRuntime().center.notify({
                level: 'info',
                code: 'capability_fallback',
                message: i18next.t('ai.capabilityFallbackSwitched', {
                  ns: 'notification',
                  ...params,
                }),
                messageTranslation: {
                  key: 'ai.capabilityFallbackSwitched',
                  params,
                },
                dedupeKey: `capability-fallback:ai:${preferred.providerId}:${actual.providerId}`,
              });
            },
          }),
      }),
    updateMemoryDeps: (
      /** 中文：后续请求使用的新记忆 Provider。 */
      memoryProvider: AiRequestDeps['memoryProvider'],
      /** 中文：后续请求使用的新上下文组装器。 */
      contextAssembler: AiRequestDeps['contextAssembler']
    ): void => {
      sharedDeps.memoryProvider = memoryProvider;
      sharedDeps.contextAssembler = contextAssembler;
    },
  };
};
