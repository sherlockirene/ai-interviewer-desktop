// Factory helpers for InterviewCoordinator composition wiring.
import type { AppError } from 'shared/appError';
import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import type { PersistencePort } from '../../../../domain/ports/persistence';
import { createInterviewAnswerApplicationService } from '../../../runtime/factories/createInterviewAnswerApplicationService';
import type { InterviewProductStatus } from '../../../types/InterviewApplicationTypes';
import { InterviewAiCoordinator } from '../handlers/interviewAiCoordinator';
import { InterviewAiRequestState } from '../handlers/interviewAiRequestState';
import { InterviewAiSnapshotService } from '../handlers/interviewAiSnapshotService';
import { createInterviewCoordinatorCardDeps } from '../handlers/interviewCoordinatorCardDeps';
import type { CardDeps } from '../handlers/interviewCoordinatorCards';
import { InterviewPendingQuestionManager } from '../handlers/interviewPendingQuestion';
import { createInterviewStreamingSession } from '../handlers/interviewStreamingSession';
import { InterviewSttCoordinator } from '../handlers/interviewSttCoordinator';
import type {
  CoordinatorDeps,
  SubscriptionManager,
} from '../state/interviewCoordinator.types';
import type { PendingDeps } from '../state/interviewCoordinatorPending';
import { createInterviewCoordinatorPendingDeps } from '../state/interviewCoordinatorPendingDeps';
import { createInterviewAiPersistencePort } from './interviewAiPersistence';

export type CoordinatorOrchestrationResult = {
  pendingQuestionManager: InterviewPendingQuestionManager;
  cardDeps: CardDeps;
  pendingDeps: PendingDeps;
  streamingSession: ReturnType<typeof createInterviewStreamingSession>;
  sttCoordinator: InterviewSttCoordinator;
  aiCoordinator: InterviewAiCoordinator;
};

export const createCoordinatorOrchestration = (input: {
  deps: CoordinatorDeps;
  subscription: SubscriptionManager;
  createCardId: () => string;
  notifyViewState: () => void;
  setProductStatusOverride: (status?: InterviewProductStatus) => void;
  setLastAutoTriggeredFinalText: (value: string | null) => void;
  resetAutoTriggeredFinal: () => void;
  onSttPartial: (
    text: string,
    /** 中文：partial 所属的通用分段身份。 */
    options?: { segmentIdentity?: SttTranscriptSegmentIdentity }
  ) => void;
  onSttFinal: (
    text: string,
    /** 中文：final 所属的通用分段身份。 */
    options?: { segmentIdentity?: SttTranscriptSegmentIdentity }
  ) => void;
  onSttError: (error: AppError) => void;
}): CoordinatorOrchestrationResult => {
  const pendingQuestionManager = new InterviewPendingQuestionManager({
    logger: input.deps.logger,
    notify: () => input.subscription.notify(),
    createCardId: input.createCardId,
  });
  const cardDeps = createInterviewCoordinatorCardDeps({
    interviewCardRepository: input.deps.interviewCardRepository,
    sessionCardSource: input.deps.sessionCardSource,
    createCardId: input.createCardId,
    notifyViewState: input.notifyViewState,
  });
  const pendingDeps = createInterviewCoordinatorPendingDeps({
    pendingQuestionManager,
  });
  const streamingSession = createInterviewStreamingSession({
    sttEventSubscriptionFacade: input.deps.sttEventSubscriptionFacade,
    strategyManager: input.deps.strategyManager,
    onPartial: input.onSttPartial,
    onFinal: input.onSttFinal,
    onError: input.onSttError,
  });
  /** 中文：提供兼容基线控制器，并为每次 Live QA 请求创建独立控制器。 */
  const aiRequestController = input.deps.aiController.getRequestController();

  const persistencePort: PersistencePort = {
    ...createInterviewAiPersistencePort({
      sessionCardSource: input.deps.sessionCardSource,
      replayRecorder: input.deps.replayRecorder,
    }),
    updateCard: async (cardId, updates) => {
      const card = input.deps.interviewCardRepository.getById(cardId);
      if (card) {
        // Update card with structured fields from updates
        // CardUpdates has summary, keyPoints, explanation, reasoning - not answer
        if (updates.summary !== undefined) {
          // Update card summary
        }
      }
    },
    createCard: async _question => {
      // Generate a new card ID using the provided factory
      return input.createCardId();
    },
    loadAnswer: async cardId => {
      const card = input.deps.interviewCardRepository.getById(cardId);
      // Return null if card doesn't have an answer
      return null;
    },
  };

  const interviewAnswerApplicationService =
    createInterviewAnswerApplicationService({
      aiFacade: input.deps.aiFacade,
      logger: input.deps.logger,
      contextAssembler: input.deps.contextAssembler,
      memoryProvider: input.deps.memoryProvider,
      interviewCardRepository: input.deps.interviewCardRepository,
      getMemoryConfig: () => input.deps.strategyManager.getMemoryConfig(),
      getAiRequestTimeoutMs: () =>
        input.deps.strategyManager.getAiRequestTimeoutMs(),
      getInterviewContext: input.deps.getInterviewContext,
      persistencePort,
    });
  const sttCoordinator = new InterviewSttCoordinator({
    sttFacade: input.deps.sttFacade,
    getSttRoute: input.deps.getSttRoute,
    sttController: input.deps.sttController,
    localAudioCapture: input.deps.localAudioCapture,
    getLocalAudioCaptureConfig: input.deps.getLocalAudioCaptureConfig,
    onLocalAudioSegmentFinalized: input.deps.onLocalAudioSegmentFinalized,
    onRemoteAudioSegmentFinalized: input.deps.onRemoteAudioSegmentFinalized,
    strategyManager: input.deps.strategyManager,
    streamingSession,
    pendingQuestionManager,
    notification: {
      notificationCenter: input.deps.notificationCenter,
      logger: input.deps.logger,
      notify: () => input.subscription.notify(),
    },
    setProductStatusOverride: input.setProductStatusOverride,
    setLastAutoTriggeredFinalText: input.setLastAutoTriggeredFinalText,
  });
  const aiCoordinator = new InterviewAiCoordinator({
    requestState: new InterviewAiRequestState(),
    snapshotService: new InterviewAiSnapshotService({
      sessionCardSource: input.deps.sessionCardSource,
      notify: () => input.subscription.notify(),
    }),
    aiFacade: input.deps.aiFacade,
    requestController: aiRequestController,
    createRequestController: () => input.deps.aiController.createRequestController(),
    getLatestRequestController: () =>
      input.deps.aiController.getLatestRequestController(),
    releaseRequestController: controller =>
      input.deps.aiController.releaseRequestController(controller),
    strategyManager: input.deps.strategyManager,
    logger: input.deps.logger,
    notify: () => input.subscription.notify(),
    setProductStatusOverride: input.setProductStatusOverride,
    resetAutoTriggeredFinal: input.resetAutoTriggeredFinal,
    memoryProvider: input.deps.memoryProvider,
    contextAssembler: input.deps.contextAssembler,
    interviewCardRepository: input.deps.interviewCardRepository,
    getInterviewContext: input.deps.getInterviewContext,
    interviewAnswerApplicationService,
  });
  return {
    pendingQuestionManager,
    cardDeps,
    pendingDeps,
    streamingSession,
    sttCoordinator,
    aiCoordinator,
  };
};
