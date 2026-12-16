import type { ViewStateListener } from '../../state/interviewState';
import {
  createViewStateSubscription,
  type ViewStateSnapshotListener,
} from '../../state/interviewSubscriptions';
// interviewSubscriptionManager manages view state subscriptions.
import type { InterviewViewState } from '../../types/InterviewApplicationTypes';

export const createInterviewSubscriptionManager = (
  getViewState: () => InterviewViewState
) => {
  const subscription = createViewStateSubscription(getViewState);

  return {
    subscribe: (listener: ViewStateListener): (() => void) =>
      subscription.subscribe(listener),
    subscribeSnapshot: <TSnapshot>(
      /** 中文：当前订阅者选择的低频派生快照。 */
      getSnapshot: () => TSnapshot,
      /** 中文：只接收派生快照发生变化的通知。 */
      listener: ViewStateSnapshotListener<TSnapshot>,
      /** 中文：派生快照的相等判断；默认按稳定引用判断。 */
      isEqual?: (previous: TSnapshot, next: TSnapshot) => boolean
    ): (() => void) =>
      subscription.subscribeSnapshot(getSnapshot, listener, isEqual),
    notify: () => subscription.notify(),
  };
};
