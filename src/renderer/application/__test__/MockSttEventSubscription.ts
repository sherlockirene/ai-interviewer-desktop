import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttEventSubscriptionSession,
  SttStreamingEvent,
} from 'shared/stt/types';

/** 中文：测试订阅源按音频片段序号发出预设的 STT 事件。 */
export type MockSttEventSubscriptionConfig = {
  /** 中文：每次测试写入音频时要发出的事件列表。 */
  chunkEvents?: SttStreamingEvent[][];
  /** 中文：正常停止订阅时要发出的事件。 */
  onStopEvents?: SttStreamingEvent[];
  /** 中文：取消订阅时要发出的事件。 */
  onCancelEvents?: SttStreamingEvent[];
  /** 中文：未配置取消事件时是否模拟可重试错误。 */
  emitErrorOnCancel?: boolean;
};

/** 中文：测试专用的可写订阅会话；write 只用于驱动测试事件，不属于生产协议。 */
export type MockSttEventSubscriptionSession = SttEventSubscriptionSession & {
  /** 中文：向测试订阅源注入一段虚拟音频，驱动预设事件。 */
  write: (chunk: unknown) => void;
};

const DEFAULT_CANCEL_ERROR: SttStreamingEvent = {
  type: 'error',
  error: {
    code: 'interrupted',
    message: 'Streaming cancelled.',
    retryable: true,
  },
};

/** 中文：应用层事件订阅测试替身，不实现 Provider 协议。 */
export class MockSttEventSubscription {
  private readonly config: MockSttEventSubscriptionConfig;

  constructor(config: MockSttEventSubscriptionConfig = {}) {
    this.config = config;
  }

  public subscribe(
    /** 中文：接收测试用的归一化 STT 增量事件。 */
    onEvent: (event: SttStreamingEvent) => void,
    /** 中文：验证订阅在冻结路由下建立；测试替身不解释路由。 */
    _route: SttCapabilityRoute
  ): MockSttEventSubscriptionSession {
    let active = true;
    let unsubscribed = false;
    let chunkIndex = 0;

    const emit = (event: SttStreamingEvent) => {
      if (!active || unsubscribed) {
        return;
      }
      onEvent(event);
    };

    const write = (_chunk: unknown) => {
      if (!active || unsubscribed) {
        return;
      }
      const events = this.config.chunkEvents?.[chunkIndex] ?? [];
      events.forEach(emit);
      chunkIndex += 1;
    };

    const stop = async () => {
      if (!active) {
        return;
      }
      const stopEvents = this.config.onStopEvents ?? [];
      stopEvents.forEach(emit);
      active = false;
    };

    const cancel = async () => {
      if (!active) {
        return;
      }
      const cancelEvents = this.config.onCancelEvents;
      if (cancelEvents && cancelEvents.length > 0) {
        cancelEvents.forEach(emit);
      } else if (this.config.emitErrorOnCancel ?? true) {
        emit(DEFAULT_CANCEL_ERROR);
      }
      active = false;
    };

    const unsubscribe = () => {
      unsubscribed = true;
    };

    return {
      write,
      stop,
      cancel,
      unsubscribe,
    };
  }
}
