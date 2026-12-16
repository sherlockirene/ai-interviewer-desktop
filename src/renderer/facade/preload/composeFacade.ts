// composeFacade composes preload STT/AI facades and unified STT events.
import type { SttEventBridge } from '../stt/sttEventBridge';
import { PreloadAiFacade } from './aiFacade';
import { PreloadAudioCaptureFacade } from './audioCaptureFacade';
import { getAppSttApi } from './calls/preloadInterviewFacade.calls';
import {
  createNoopUnsubscribe,
  createPreloadSttEventBridge,
} from './mappers/preloadInterviewFacade.events';
import {
  PreloadSttEventSubscriptionFacade,
  PreloadSttEventSubscriptionSource,
} from './sttEventSubscriptionFacade';
import { PreloadSttFacade } from './sttFacade';
import {
  type SttSessionRouteContext,
  createSttSessionRouteContext,
} from './sttSessionRouteContext';

type PreloadInterviewFacadeOptions = {
  getSelectedDeviceId?: () => string | null;
  /** 中文：测试或运行时装配注入的活动 STT 会话上下文。 */
  sessionRouteContext?: SttSessionRouteContext;
};

export const createPreloadInterviewFacade = (
  options: PreloadInterviewFacadeOptions = {}
) => {
  const sttApi = getAppSttApi();
  const sessionRouteContext =
    options.sessionRouteContext ?? createSttSessionRouteContext();
  const baseSttEvents: SttEventBridge = {
    onPartial: sttApi?.onPartial ?? createNoopUnsubscribe,
    onFinal: sttApi?.onFinal ?? createNoopUnsubscribe,
    onError: sttApi?.onError ?? createNoopUnsubscribe,
  };
  const sttFacade = new PreloadSttFacade(
    options.getSelectedDeviceId,
    sessionRouteContext
  );
  const sttEvents = createPreloadSttEventBridge({
    baseSttEvents,
    sessionRouteContext,
  });

  return {
    sttFacade,
    sttEventSubscriptionFacade: new PreloadSttEventSubscriptionFacade(
      new PreloadSttEventSubscriptionSource({
        sessionRouteContext,
        /** 中文：流式展示复用同一份统一 STT 事件桥，不再直接绑定 Preload API。 */
        eventBridge: sttEvents,
      })
    ),
    aiFacade: new PreloadAiFacade(),
    localAudioCapture: new PreloadAudioCaptureFacade(),
    sttEvents,
  };
};
