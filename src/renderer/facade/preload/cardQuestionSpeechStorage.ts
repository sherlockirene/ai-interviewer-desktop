// 题目语音资产只通过现有 reviewPlan IPC 读写，不拥有生成或业务状态。
import type { PreloadAPI } from 'preload/api';
import type { CardQuestionSpeechStorage } from 'shared/tts/cardQuestionSpeech';
/** 与实时 TtsFacade 分离，保证读取已保存音频不要求当前云端凭据。 */
export const createCardQuestionSpeechStorage = (
  api: PreloadAPI['reviewPlan'] | undefined = window.App?.reviewPlan
): CardQuestionSpeechStorage => ({
  getCardQuestionSpeech: cardId => {
    if (!api?.getCardQuestionSpeech)
      return Promise.reject(new Error('card_speech_storage_unavailable'));
    return api.getCardQuestionSpeech(cardId);
  },
  saveCardQuestionSpeech: input => {
    if (!api?.saveCardQuestionSpeech)
      return Promise.reject(new Error('card_speech_storage_unavailable'));
    return api.saveCardQuestionSpeech(input);
  },
});

/** 删除用户移除的 AI 问题音频资产。 */
export const deleteGeneratedQuestionSpeechAsset = async (
  /** 题卡标识。 */ cardId: string,
  /** 语音资产标识。 */ assetId: string
): Promise<void> => {
  const api = window.App?.reviewPlan;
  if (!api?.deleteCardQuestionSpeech)
    throw new Error('card_speech_storage_unavailable');
  await api.deleteCardQuestionSpeech(cardId, assetId);
};
