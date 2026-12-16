import { ReplayReviewApplicationService } from 'renderer/application/domain/replay/review/ReplayReviewApplicationService';
import { PracticeAttemptService } from 'renderer/application/domain/reviewPlan/PracticeAttemptService';
import { PracticeSpeechService } from 'renderer/application/domain/reviewPlan/PracticeSpeechService';
import { ReviewPlanAdjustmentService } from 'renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService';
import { ReviewPlanAiDiagnosisService } from 'renderer/application/domain/reviewPlan/ReviewPlanAiDiagnosisService';
import { ReviewPlanApplicationService } from 'renderer/application/domain/reviewPlan/ReviewPlanApplicationService';
import { ReviewPlanService } from 'renderer/application/domain/reviewPlan/ReviewPlanService';
import { ReviewPracticeSessionService } from 'renderer/application/domain/reviewPlan/ReviewPracticeSessionService';
import { resolveHighestActiveReviewIntensity } from 'renderer/application/domain/reviewPlan/reviewPlanRetentionPolicy';
import { cancelUnifiedAiRequest } from 'renderer/application/flows/ai/cancelUnifiedAiRequest';
import { bindSttLevelTelemetrySource } from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryBridge';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getCardQuestionSpeechService } from '../factories/createReviewQuestionSpeechRuntime';
import {
  createRuntimeInterviewFacade,
  getSelectedSttRouteSnapshot,
  getWindowLogger,
} from '../factories/runtimeHelpers';
import { getInterviewReplayRuntime } from './interviewReplayRuntime';
// 复习计划 Renderer 运行时的唯一组合入口。
import { reviewPlanFacade } from './reviewPlanFacade';

const facade = reviewPlanFacade;

const fallbackLogger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

/** 创建复习计划与 Attempt 复用的单卡 AI 执行器。 */
const createReviewExecutor = () => {
  const replay = getInterviewReplayRuntime();
  return new ReplayReviewApplicationService({
    runtime: replay.ai,
    logger: getWindowLogger() ?? fallbackLogger,
    getCards: () => replay.service.getViewState().cards,
  });
};

/** 创建计划级后台 AI 执行器，和单卡复盘共享 Provider 与统一请求基础设施。 */
const createPlanAiExecutor = () => {
  const replay = getInterviewReplayRuntime();
  return new ReviewPlanApplicationService({
    runtime: replay.ai,
    logger: getWindowLogger() ?? fallbackLogger,
    getCards: () => replay.service.getViewState().cards,
  });
};

let reviewPlanService: ReviewPlanService | undefined;

/** 创建进程内共享的计划服务，避免恢复任务与当前页面重复发起生成请求。 */
const createReviewPlanService = () => {
  if (reviewPlanService) return reviewPlanService;
  const replay = getInterviewReplayRuntime();
  const executor = createReviewExecutor();
  reviewPlanService = new ReviewPlanService({
    facade,
    generateProposal: input => executor.executeReviewPlanGeneration(input),
    reportFailure: input => executor.reportFailure(input),
    cancelGenerationAiRequest: planId =>
      cancelUnifiedAiRequest({
        aiFacade: replay.ai.aiFacade,
        reason: 'user_interrupt',
        scopeKey: `review-plan-generation:plan:${planId}`,
      }),
    prepareQuestionSpeech: ids =>
      useSettingsStore.getState().ttsAutoReadEnabled !== false
        ? getCardQuestionSpeechService().prefetch(ids)
        : Promise.resolve(),
    now: () => Date.now(),
  });
  return reviewPlanService;
};

/** 读取跨页面复用的计划真相源与统一 AI 应用服务工厂。 */
export const getReviewPlanRuntime = () => ({
  facade,
  /** 每次用户明确确认创建时生成独立幂等标识，不能由方向语义代替。 */
  createConfirmationRequestId: () =>
    `review-plan-confirm:${crypto.randomUUID()}`,
  /** 每次确认使用独立服务实例，幂等性由稳定业务标识和数据库保证。 */
  createService: createReviewPlanService,
  /** 应用重新进入复习计划域时恢复尚未收敛的生成任务。 */
  resumePendingGenerationJobs: () =>
    createReviewPlanService().resumePendingGenerationJobs(),
  /** 创建计划诊断服务；任务快照由调用方按当前计划事实提供。 */
  createAiDiagnosisService: () => {
    const executor = createPlanAiExecutor();
    return new ReviewPlanAiDiagnosisService({
      executeDiagnosis: (input, handler) =>
        executor.executeDiagnosis(input, handler),
      saveArtifact: value => facade.saveArtifact(value),
      saveEvaluation: value => facade.saveEvaluation(value),
      now: () => Date.now(),
    });
  },
  /** 创建计划调整服务；AI 只生成候选，版本事务由客户端提交。 */
  createAdjustmentService: () => {
    const executor = createPlanAiExecutor();
    return new ReviewPlanAdjustmentService({
      executeAdjustment: (input, handler) =>
        executor.executeAdjustment(input, handler),
      saveArtifact: value => facade.saveArtifact(value),
      savePendingPatch: value => facade.savePendingPatch(value),
      getPendingPatch: id => facade.getPendingPatch(id),
      getPendingPatchByInputFingerprint: (
        planId,
        baseVersionId,
        inputFingerprint
      ) =>
        facade.getPendingPatchByInputFingerprint?.(
          planId,
          baseVersionId,
          inputFingerprint
        ) ?? Promise.resolve(null),
      getCurrentPlanBundle: planId => facade.getCurrentPlanBundle(planId),
      commitPlanVersion: value => facade.commitPlanVersion(value),
      now: () => Date.now(),
      createId: scope => `${scope}:${crypto.randomUUID()}`,
    });
  },
  /** 为专注复习创建独立 Attempt 应用服务。 */
  createPracticeAttemptService: () => {
    const replay = getInterviewReplayRuntime();
    const executor = createReviewExecutor();
    return new PracticeAttemptService({
      listPracticeAttempts: cardId => facade.listPracticeAttempts(cardId),
      savePracticeAttempt: value => facade.savePracticeAttempt(value),
      saveArtifact: value => facade.saveArtifact(value),
      executeCardReview: (input, handler) =>
        executor.executeCardReview(input, handler),
      cancelAiRequest: scopeKey => {
        cancelUnifiedAiRequest({
          aiFacade: replay.ai.aiFacade,
          reason: 'user_interrupt',
          scopeKey,
        });
      },
      resolveCardReviewIntensity: async cardId => {
        const plans = await facade.listPlans();
        const bundles = [];
        for (const plan of plans) {
          if (plan.status !== 'active') continue;
          const bundle = await facade.getCurrentPlanBundle(plan.id);
          if (bundle) bundles.push(bundle);
        }
        return resolveHighestActiveReviewIntensity(cardId, bundles);
      },
      listCardMemoryStates: cardIds => facade.listCardMemoryStates(cardIds),
      commitPracticeReview: value => facade.commitPracticeReview(value),
      now: () => Date.now(),
      createId: prefix => `${prefix}:${crypto.randomUUID()}`,
    });
  },
  /** 为独立专注页创建可跨关闭恢复的会话应用服务。 */
  createPracticeSessionService: () =>
    new ReviewPracticeSessionService({
      prepareQuestionSpeech: ids =>
        useSettingsStore.getState().ttsAutoReadEnabled !== false
          ? getCardQuestionSpeechService().prefetch(ids)
          : Promise.resolve(),
      savePracticeSession: value => facade.savePracticeSession(value),
      getActivePracticeSession: planId =>
        facade.getActivePracticeSession(planId),
      getPracticeSession: sessionId => facade.getPracticeSession(sessionId),
      now: () => Date.now(),
      createId: () => `review-practice:${crypto.randomUUID()}`,
    }),
  /** 按设置页已选能力创建复习专用语音服务。 */
  createPracticeSpeechService: () => {
    const interview = createRuntimeInterviewFacade();
    return new PracticeSpeechService({
      getSttRoute: getSelectedSttRouteSnapshot,
      getSelectedDeviceId: () =>
        useSettingsStore.getState().selectedAudioDeviceId,
      setSelectedDeviceId: deviceId =>
        useSettingsStore.getState().setSelectedAudioDeviceId(deviceId),
      listAudioDevices: async () =>
        (await window.App?.audioDevices?.listInputDevices?.()) ?? [],
      startListening: (route, config) => {
        if (!interview.sttFacade.startListeningWithRoute) {
          return Promise.reject({
            code: 'provider_not_configured',
            reason: 'stt_route_start_unsupported',
          });
        }
        return interview.sttFacade.startListeningWithRoute(route, config);
      },
      stopListening: async () =>
        (await interview.sttFacade.stopListening()) ?? undefined,
      onEvent: listener => interview.sttEvents.onEvent(listener),
      subscribeTelemetry: () =>
        bindSttLevelTelemetrySource({
          subscribe: window.App?.stt?.onLevel,
        }) ?? (() => undefined),
      transcribeAudio: async input => {
        const requestId = `practice-stt:${crypto.randomUUID()}`;
        const session = interview.sttFacade.transcribeBoundAudio({
          requestId,
          storageRef: input.storageRef,
          route: input.route,
        });
        return (await session.result).text;
      },
      clearWindowNow: () => interview.sttFacade.clearWindowNow(),
      previewWindowAudio: input =>
        interview.sttFacade.previewWindowAudio(input),
      now: () => Date.now(),
    });
  },
});
