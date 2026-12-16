import type { ViewStateListener } from '../state/interviewState';
// interviewSubscriptions centralizes view state subscriptions.
import type { InterviewViewState } from '../types/InterviewApplicationTypes';

/** 中文：派生视图快照监听器；只有选中的低频投影真正变化时才会收到通知。 */
export type ViewStateSnapshotListener<TSnapshot> = (
  snapshot: TSnapshot
) => void;

type SnapshotSubscription<TSnapshot> = {
  /** 中文：从当前领域状态生成订阅者需要的快照。 */
  getSnapshot: () => TSnapshot;
  /** 中文：接收已经确认发生变化的派生快照。 */
  listener: ViewStateSnapshotListener<TSnapshot>;
  /** 中文：比较前后快照，默认使用引用相等。 */
  isEqual: (previous: TSnapshot, next: TSnapshot) => boolean;
  /** 中文：上一次已经交给订阅者的快照。 */
  previousSnapshot: TSnapshot;
};

export const createViewStateSubscription = (
  getViewState: () => InterviewViewState
) => {
  const listeners = new Set<ViewStateListener>();
  const snapshotSubscriptions = new Set<SnapshotSubscription<unknown>>();

  const subscribe = (listener: ViewStateListener): (() => void) => {
    listeners.add(listener);
    listener(getViewState());
    return () => {
      listeners.delete(listener);
    };
  };

  const subscribeSnapshot = <TSnapshot>(
    /** 中文：当前低频订阅者选择的派生快照。 */
    getSnapshot: () => TSnapshot,
    /** 中文：只接收派生快照真正变化的通知。 */
    listener: ViewStateSnapshotListener<TSnapshot>,
    /** 中文：派生快照的相等判断；默认按稳定引用判断。 */
    isEqual: (previous: TSnapshot, next: TSnapshot) => boolean = Object.is
  ): (() => void) => {
    const subscription: SnapshotSubscription<TSnapshot> = {
      getSnapshot,
      listener,
      isEqual,
      previousSnapshot: getSnapshot(),
    };
    snapshotSubscriptions.add(
      subscription as SnapshotSubscription<unknown>
    );
    listener(subscription.previousSnapshot);
    return () => {
      snapshotSubscriptions.delete(
        subscription as SnapshotSubscription<unknown>
      );
    };
  };

  const notify = (): void => {
    const viewState = getViewState();
    for (const listener of listeners) {
      listener(viewState);
    }
    for (const subscription of [...snapshotSubscriptions]) {
      const nextSnapshot = subscription.getSnapshot();
      if (
        subscription.isEqual(subscription.previousSnapshot, nextSnapshot)
      ) {
        continue;
      }
      subscription.previousSnapshot = nextSnapshot;
      subscription.listener(nextSnapshot);
    }
  };

  return { subscribe, subscribeSnapshot, notify };
};
