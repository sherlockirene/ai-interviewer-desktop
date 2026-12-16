import type { LocalTtsQuery } from 'shared/tts/ipc';
import type { TtsCancelOptions, TtsSynthesisRequest } from 'shared/tts/types';
/** 中文：共用 TTS 桥接适配，三来源都只传递序列化意图和音频字节。 */
import type { TtsFacade } from '../domain/TtsFacade';

/** 中文：仅做 IO，旧桥接缺能力时返回稳定不可用原因，不查询账户。 */
export class PreloadTtsFacade implements TtsFacade {
  constructor(
    private readonly getApi: () => TtsFacade | undefined = () =>
      typeof window === 'undefined' ? undefined : window.App?.tts
  ) {}
  getLocalStatus = (query?: LocalTtsQuery) =>
    this.getApi()?.getLocalStatus(query) ??
    Promise.resolve({ ready: false, reason: 'tts_runtime_unavailable' });
  synthesize = (request: TtsSynthesisRequest) => {
    const api = this.getApi();
    if (!api)
      return Promise.reject({
        code: 'provider_not_configured',
        reason: 'tts_runtime_unavailable',
      });
    return api.synthesize(request);
  };
  cancel = (requestKey: string, options?: TtsCancelOptions): void => {
    if (options) this.getApi()?.cancel(requestKey, options);
    else this.getApi()?.cancel(requestKey);
  };
}
