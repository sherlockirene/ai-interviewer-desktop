import type { SttState } from 'renderer/application/types/InterviewApplicationTypes';

/** 判断 STT 是否正在运行或处于启停边界。 */
export const isInterviewModeLocked = (
  /** 当前 STT 状态；operation 优先覆盖稳定 status。 */
  stt: Pick<SttState, 'status' | 'operation'>
): boolean =>
  stt.status === 'listening' ||
  stt.operation === 'starting' ||
  stt.operation === 'stopping';
