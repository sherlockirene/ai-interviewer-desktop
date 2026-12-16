// Shared cancellation gateway for unified AI requests across app flows.
import type { AiCancelReason } from 'lib/ai/types';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { cancelAiTaskStreamsForScope } from './aiTaskCancellationRegistry';

type CancelUnifiedAiRequestInput = {
  /** 中文：统一 AI transport 的窗口 facade。 */
  aiFacade: AiServiceFacade;
  /** 中文：本次取消的公共原因，用于区分用户停止、超时和旧请求替代。 */
  reason: AiCancelReason;
  /** 中文：本次请求的取消作用域；缺省时使用 facade 的默认作用域。 */
  scopeKey?: string;
};

export const cancelUnifiedAiRequest = (
  input: CancelUnifiedAiRequestInput
): boolean => {
  const { aiFacade, reason, scopeKey } = input;

  // 中文：用户停止先结束 Renderer 本地交付，不能只依赖底层异步回调。
  const localCancelled =
    reason === 'user_interrupt' &&
    scopeKey &&
    cancelAiTaskStreamsForScope(scopeKey);

  // 中文：本地终态和 transport 中止分别负责 UI 收口与真正停止网络请求。
  if (aiFacade.cancelAiTask) {
    if (scopeKey) {
      aiFacade.cancelAiTask(reason, { scopeKey });
    } else {
      aiFacade.cancelAiTask(reason);
    }
    return true;
  }
  return Boolean(localCancelled);
};
