// 模拟面试轮次的纯状态转换；持久化及音频副作用由调用方负责。
/** 模拟会话当前的交互阶段与异步请求身份。 */
export interface MockInterviewState {
  /** 当前阶段。 */ phase: 'preparing' | 'generating' | 'answering' | 'saving';
  /** 在途出题请求标识。 */ requestId?: string;
  /** 当前题卡标识。 */ questionId?: string;
}
/** 用户动作或异步操作完成事件。 */
export type MockInterviewEvent =
  | { /** 开始面试。 */ type: 'start'; /** 首题请求标识。 */ requestId: string }
  | { /** 问题生成完成。 */ type: 'questionReady'; /** 对应请求标识。 */ requestId: string; /** 已保存题卡标识。 */ questionId: string }
  | { /** 用户提交回答。 */ type: 'submitAnswer' }
  | { /** 回答已保存，可以请求下一题。 */ type: 'answerSaved'; /** 下一题请求标识。 */ requestId: string };
/** 尚未启动的会话。 */
export const initialMockInterviewState: MockInterviewState = { phase: 'preparing' };
/** 仅接受当前阶段合法事件，过期请求结果不会覆盖新状态。 */
export function transitionMockInterview(
  /** 当前会话状态。 */ state: MockInterviewState,
  /** 本次状态事件。 */ event: MockInterviewEvent
): MockInterviewState {
  if (event.type === 'start' && state.phase === 'preparing') return { phase: 'generating', requestId: event.requestId };
  if (event.type === 'questionReady' && state.phase === 'generating' && state.requestId === event.requestId) return { phase: 'answering', questionId: event.questionId };
  if (event.type === 'submitAnswer' && state.phase === 'answering') return { ...state, phase: 'saving' };
  if (event.type === 'answerSaved' && state.phase === 'saving') return { ...state, phase: 'generating', requestId: event.requestId };
  return state;
}
