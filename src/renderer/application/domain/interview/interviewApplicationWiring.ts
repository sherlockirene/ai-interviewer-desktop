// InterviewApplicationService constructor wiring helper.
import type { Logger } from 'lib/logger/Logger';
import type {
  AiServiceFacade,
  SttServiceFacade,
} from 'renderer/facade/domain/InterviewFacade';
import type { AiSessionController } from '../../controllers/AiSessionController';
import type { SttSessionController } from '../../controllers/SttSessionController';
import type { InterviewApplicationServiceOptions } from '../../state/interviewState';
import { InterviewCoordinator } from '../coordinator/core/interviewCoordinator';
import {
  type StrategyDeps,
  createStrategyDeps,
} from '../strategy/interviewStrategyApi';
import { InterviewStrategyManager } from '../strategy/interviewStrategyManager';
import type { createInterviewSubscriptionManager } from '../subscription/interviewSubscriptionManager';
import { createInterviewApplicationResources } from './interviewApplicationDeps';

type SubscriptionManager = ReturnType<
  typeof createInterviewSubscriptionManager
>;

export type InterviewApplicationWiring = {
  strategyManager: InterviewStrategyManager;
  coordinator: InterviewCoordinator;
  strategyDeps: StrategyDeps;
};

export const createInterviewApplicationWiring = (input: {
  options: InterviewApplicationServiceOptions;
  logger: Logger;
  sttFacade: SttServiceFacade;
  aiFacade: AiServiceFacade;
  sttController: SttSessionController;
  aiController: AiSessionController;
  subscription: SubscriptionManager;
  startStreamingSession: () => void;
  stopStreamingSession: () => Promise<void>;
}): InterviewApplicationWiring => {
  const resources = createInterviewApplicationResources(
    input.options,
    input.logger
  );
  const strategyManager = new InterviewStrategyManager(input.options, {
    sttController: input.sttController,
    startStreaming: input.startStreamingSession,
    stopStreaming: input.stopStreamingSession,
  });
  const coordinator = new InterviewCoordinator({
    sttFacade: input.sttFacade,
    // 中文：缺少设置路由时必须失败闭合，绝不在业务层隐式选择 Provider。
    getSttRoute: input.options.getSttRoute ?? (() => null),
    aiFacade: input.aiFacade,
    sttController: input.sttController,
    aiController: input.aiController,
    logger: input.logger,
    sttEventSubscriptionFacade: input.options.sttEventSubscriptionFacade,
    localAudioCapture: input.options.localAudioCapture,
    getLocalAudioCaptureConfig: input.options.getLocalAudioCaptureConfig,
    onLocalAudioSegmentFinalized: input.options.onLocalAudioSegmentFinalized,
    onRemoteAudioSegmentFinalized: input.options.onRemoteAudioSegmentFinalized,
    subscription: input.subscription,
    strategyManager,
    memoryProvider: resources.memoryProvider,
    contextAssembler: resources.contextAssembler,
    interviewCardRepository: resources.interviewCardRepository,
    sessionCardSource: resources.sessionCardSource,
    replayRecorder: input.options.replayRecorder,
    notificationCenter: input.options.notificationCenter,
    getInterviewContext: input.options.getInterviewContext,
    ensureSession: input.options.ensureSession,
  });
  const strategyDeps = createStrategyDeps(
    strategyManager,
    coordinator,
    input.logger
  );
  return {
    strategyManager,
    coordinator,
    strategyDeps,
  };
};
