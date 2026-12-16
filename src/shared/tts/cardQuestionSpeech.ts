// 卡片持久题目语音契约；仅保存可播放产物与非敏感生成信息。
import type { SpeechAudio, TtsCapabilityRoute } from './types';
/** 卡片永久拥有一份语音，不随全局 Provider/音色切换自动失效。 */
export interface CardQuestionSpeechAsset {
  id: string;
  cardId: string;
  questionText: string;
  createdAt: number;
  voice: Pick<
    TtsCapabilityRoute,
    'providerId' | 'serviceId' | 'model' | 'voiceId'
  > & { source?: TtsCapabilityRoute['source'] };
  audio: SpeechAudio;
}
/** 显式替换必须匹配旧资产，防止迟到请求覆盖新版本。 */
export interface SaveCardQuestionSpeechInput {
  asset: CardQuestionSpeechAsset;
  replaceAssetId?: string;
}
/** 独立的资产 IO 端口，和实时合成/鉴权端口保持正交。 */
export interface CardQuestionSpeechStorage {
  getCardQuestionSpeech: (
    cardId: string
  ) => Promise<CardQuestionSpeechAsset | null>;
  saveCardQuestionSpeech: (
    input: SaveCardQuestionSpeechInput
  ) => Promise<CardQuestionSpeechAsset>;
}
