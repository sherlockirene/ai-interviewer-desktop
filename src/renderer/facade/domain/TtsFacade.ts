/** 中文：文字转音频的 Renderer IO 端口，不管理业务状态或选择策略。 */
import type { LocalTtsQuery, LocalTtsStatus } from 'shared/tts/ipc';
import type {
  SpeechAudio,
  TtsCancelOptions,
  TtsSynthesisRequest,
} from 'shared/tts/types';
export interface TtsFacade {
  synthesize: (request: TtsSynthesisRequest) => Promise<SpeechAudio>;
  cancel: (requestKey: string, options?: TtsCancelOptions) => void;
  getLocalStatus: (query?: LocalTtsQuery) => Promise<LocalTtsStatus>;
}
