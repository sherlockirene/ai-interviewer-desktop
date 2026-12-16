// Runs the final request cleanup for one generate-answer execution.
import type { createAiRequestManager } from './aiRequestManager';
import type { AiRequestRecord } from './aiRequestManager';
import { logPipelinePhase } from './aiTaskSelection';

/**
 * Clears scoped request state and logs the final cleanup phase.
 */
export const runAiTaskExecutionCleanup = (input: {
  /** 进程内共享的请求取消管理器。 */
  requestManager: ReturnType<typeof createAiRequestManager>;
  /** 本次调用专属的请求记录；旧请求不能清理新请求。 */
  requestRecord?: AiRequestRecord | null;
}) => {
  input.requestManager.clearRequestContext(input.requestRecord);
  input.requestManager.releaseRequest(input.requestRecord);
  logPipelinePhase('request_cleanup', {
    requestActive: false,
  });
};
