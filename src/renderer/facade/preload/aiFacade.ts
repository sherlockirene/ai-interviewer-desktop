// AI facade backed by preload bridge APIs.
import type {
  AiCancelOptions,
  AiCancelReason,
  AiProviderTransportResult,
  AiTaskStreamError,
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTextTaskInput,
} from 'lib/ai/types';
import { decodeAiSelectionBridgeError } from 'shared/ai/aiSelectionBridgeError';
import { recordAiRequestHealth } from 'renderer/application/domain/providers/aiRequestHealth';

import type {
  AiServiceFacade,
  AiTaskRequestOptions,
} from '../domain/InterviewFacade';
import {
  createProviderNotConfiguredError,
  getAppAiApi,
} from './calls/preloadInterviewFacade.calls';

export class PreloadAiFacade implements AiServiceFacade {
  public async executeAiTask(
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ): Promise<AiProviderTransportResult> {
    const aiApi = getAppAiApi();
    if (!aiApi?.executeAiTask) {
      throw createProviderNotConfiguredError();
    }
    try {
      const result = options
        ? await aiApi.executeAiTask(input, options)
        : await aiApi.executeAiTask(input);
      recordAiRequestHealth(input, null);
      return result;
    } catch (error) {
      const decoded = decodeAiSelectionBridgeError(error);
      recordAiRequestHealth(input, decoded);
      throw decoded;
    }
  }

  public cancelAiTask(
    reason?: AiCancelReason,
    options?: AiCancelOptions
  ): void {
    const aiApi = getAppAiApi();
    aiApi?.cancelAiTask?.(reason, options);
  }

  public streamAiTask(
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 接收原始文本增量和生命周期事件。 */
    onEvent: (event: AiTaskStreamEvent) => void,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ): AiTaskStreamSession {
    const aiApi = getAppAiApi();
    if (!aiApi?.streamAiTask) {
      throw createProviderNotConfiguredError();
    }
    const handleEvent = (
      /** 中文：Preload 传回的统一流式事件；这里只恢复桥接错误来源。 */
      event: AiTaskStreamEvent
    ): void => {
      if (event.type !== 'error') {
        if (event.type === 'done') recordAiRequestHealth(input, null);
        onEvent(event);
        return;
      }
      const decoded = decodeAiSelectionBridgeError(event.error) as AiTaskStreamError;
      recordAiRequestHealth(input, decoded);
      onEvent({
        ...event,
        /** 中文：流式桥接错误必须在进入任务公共层前恢复为原始错误码。 */
        error: decoded,
      });
    };
    const session = options
      ? aiApi.streamAiTask(input, handleEvent, options)
      : aiApi.streamAiTask(input, handleEvent);
    return {
      cancelMode: session.cancelMode ?? 'hard',
      cancel: () => session.cancel(),
      unsubscribe: () => session.unsubscribe(),
    };
  }
}
