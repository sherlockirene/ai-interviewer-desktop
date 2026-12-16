// Coordinator public API helpers.
import type {
  InterviewProductStatus,
  InterviewViewState,
} from '../../../types/InterviewApplicationTypes';
import type { AiSessionController } from '../../../controllers/AiSessionController';
import type { SttSessionController } from '../../../controllers/SttSessionController';
import type {
  AiAnswerState,
  PartialAnswer,
} from '../../../../domain/ai/contracts';
import type { InterviewPendingQuestionManager } from
  '../handlers/interviewPendingQuestion';
import { buildViewState } from '../../../mapping/viewStateMapper';

/**
 * 中文：主屏在流式阶段只需要生命周期和请求身份，不应携带逐增量正文。
 * 该值由投影函数按次创建，避免下游意外修改共享对象。
 */
const createEmptyMainScreenPartialAnswer = (): PartialAnswer => ({
  summary: '',
  keyPoints: [],
  explanation: '',
  fieldStatus: {
    summary: 'pending',
    keyPoints: 'pending',
    explanation: 'pending',
  },
});

/**
 * 中文：把完整 AI 状态投影为 MainScreen 所需的低频状态。
 * 终态答案必须保留；只有 streaming 的增量正文和计数被截断。
 *
 * @param state 协调器当前完整 AI 状态。
 */
export const projectAiStateForMainScreen = (
  state: AiAnswerState
): AiAnswerState => {
  if (state.status !== 'streaming') {
    return state;
  }

  const emptyPartialAnswer = createEmptyMainScreenPartialAnswer();
  return {
    ...state,
    partialAnswer: emptyPartialAnswer,
    stream: {
      ...state.stream,
      partialAnswer: emptyPartialAnswer,
      deltaCount: 0,
      firstDeltaAt: undefined,
      lastDeltaAt: undefined,
    },
  };
};

/**
 * 中文：把完整 ViewState 投影为主屏低频输入；高频 AI 正文不进入主屏边界。
 *
 * @param state 当前应用层完整视图状态。
 */
export const projectViewStateForMainScreen = (
  state: InterviewViewState
): InterviewViewState => ({
  ...state,
  ai: projectAiStateForMainScreen(state.ai),
});

/** 中文：包含请求身份的 AI 状态；主屏缓存不比较流式正文。 */
type AiStateWithRequestIdentity = Exclude<AiAnswerState, { status: 'idle' }>;

/**
 * 中文：比较主屏需要的 AI 请求身份，避免正文和流计数击穿低频边界。
 *
 * @param left 上一次交给主屏的 AI 状态。
 * @param right 当前准备交给主屏的 AI 状态。
 */
const areAiRequestIdentityFieldsEqual = (
  left: Pick<
    AiStateWithRequestIdentity,
    'generation' | 'question' | 'cardId' | 'inputImages'
  >,
  right: Pick<
    AiStateWithRequestIdentity,
    'generation' | 'question' | 'cardId' | 'inputImages'
  >
): boolean =>
  left.generation === right.generation &&
  left.question === right.question &&
  Object.is(left.cardId, right.cardId) &&
  Object.is(left.inputImages, right.inputImages);

/**
 * 中文：比较已投影的 AI 状态；流式正文只由作用域叶子订阅，不参与主屏身份比较。
 *
 * @param left 上一次已投影的 AI 状态。
 * @param right 当前已投影的 AI 状态。
 */
const areMainScreenAiStatesEqual = (
  left: AiAnswerState,
  right: AiAnswerState
): boolean => {
  if (left === right) {
    return true;
  }
  if (left.status !== right.status) {
    return false;
  }

  switch (left.status) {
    case 'idle':
      return true;
    case 'requesting':
      return (
        right.status === 'requesting' &&
        areAiRequestIdentityFieldsEqual(left, right)
      );
    case 'streaming':
      return (
        right.status === 'streaming' &&
        areAiRequestIdentityFieldsEqual(left, right)
      );
    case 'completed':
      return (
        right.status === 'completed' &&
        areAiRequestIdentityFieldsEqual(left, right) &&
        Object.is(left.answer, right.answer) &&
        Object.is(left.performance, right.performance)
      );
    case 'stopped':
      return (
        right.status === 'stopped' &&
        areAiRequestIdentityFieldsEqual(left, right) &&
        Object.is(left.answer, right.answer) &&
        Object.is(left.stream, right.stream) &&
        Object.is(left.performance, right.performance)
      );
    case 'failed':
      return (
        right.status === 'failed' &&
        areAiRequestIdentityFieldsEqual(left, right) &&
        Object.is(left.error, right.error) &&
        Object.is(left.stream, right.stream)
      );
  }
};

/**
 * 中文：比较主屏低频 ViewState；业务结构引用变化或生命周期终态变化才视为变化。
 *
 * @param left 上一次交给主屏的低频视图。
 * @param right 当前准备交给主屏的低频视图。
 */
const areMainScreenViewStatesEqual = (
  left: InterviewViewState,
  right: InterviewViewState
): boolean => {
  if (left === right) {
    return true;
  }

  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (key === 'ai' || key === 'taskStateByCardId') {
      continue;
    }
    const typedKey = key as keyof InterviewViewState;
    if (!Object.is(left[typedKey], right[typedKey])) {
      return false;
    }
  }

  const leftAiStates = left.taskStateByCardId;
  const rightAiStates = right.taskStateByCardId;
  const leftSize = leftAiStates?.size ?? 0;
  const rightSize = rightAiStates?.size ?? 0;
  if (leftSize !== rightSize) {
    return false;
  }
  if (leftSize > 0 && leftAiStates && rightAiStates) {
    for (const [cardId, leftState] of leftAiStates) {
      const rightState = rightAiStates.get(cardId);
      if (!rightState || !areMainScreenAiStatesEqual(leftState, rightState)) {
        return false;
      }
    }
  }

  return areMainScreenAiStatesEqual(left.ai, right.ai);
};

/**
 * 中文：创建主屏低频快照缓存；流式正文变化复用上一次投影对象。
 *
 * @returns 接收应用层主屏投影并返回稳定引用的函数。
 */
export const createStableMainScreenViewState = () => {
  let previous: InterviewViewState | undefined;
  return (next: InterviewViewState): InterviewViewState => {
    const projected = projectViewStateForMainScreen(next);
    if (previous && areMainScreenViewStatesEqual(previous, projected)) {
      return previous;
    }
    previous = projected;
    return projected;
  };
};

export const buildCoordinatorViewState = (input: {
  sttController: SttSessionController;
  aiController: AiSessionController;
  productStatusOverride?: InterviewProductStatus;
  pendingQuestionManager: InterviewPendingQuestionManager;
}): InterviewViewState => {
  return buildViewState({
    stt: input.sttController.getState(),
    ai: input.aiController.getState(),
    productStatusOverride: input.productStatusOverride,
    pendingQuestion: input.pendingQuestionManager.getPendingQuestion(),
    acceptedPendingQuestion: input.pendingQuestionManager.getAcceptedPendingQuestion(),
  });
};

/**
 * 中文：构建 MainScreen 专用的低频视图；完整领域 ViewState 仍由
 * buildCoordinatorViewState 保留给动作规则、扩展和业务内部调用。
 *
 * @param input 构建协调器视图所需的控制器和待提交问题管理器。
 */
export const buildCoordinatorMainScreenViewState = (input: {
  /** 中文：提供 STT 当前状态的会话控制器。 */
  sttController: SttSessionController;
  /** 中文：提供 AI 生命周期状态的会话控制器。 */
  aiController: AiSessionController;
  /** 中文：可选的产品级状态覆盖。 */
  productStatusOverride?: InterviewProductStatus;
  /** 中文：提供待提交问题和已接受问题的管理器。 */
  pendingQuestionManager: InterviewPendingQuestionManager;
}): InterviewViewState => {
  const viewState = buildCoordinatorViewState(input);
  return projectViewStateForMainScreen(viewState);
};
