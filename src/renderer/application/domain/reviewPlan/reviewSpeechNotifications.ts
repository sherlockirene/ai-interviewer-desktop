// 复习语音错误的安全映射；仅写入既有通知历史，不产生页面横幅。
import { translateI18nText } from 'i18n/proxyText';
import type { NotificationCenter } from '../notification/core/NotificationCenter';

const COPY = {
  realtime_stt_active:
    '实时面试转写正在运行，暂不能开始复习录音；仍可继续输入文字作答。',
  device_missing:
    '未检测到可用输入设备。请连接麦克风后重新检测，仍可继续输入文字作答。',
  capability_unavailable:
    '语音识别能力不可用，请检查语音设置；仍可继续输入文字作答。',
  stt_detect_failed: '语音设备检测失败，请重新检测。',
  stt_start_failed: '无法开始录音，请检查麦克风权限和输入设备后重试。',
  stt_stop_failed: '停止录音失败，请重试；已有回答仍保留。',
  stt_recognition_failed: '语音识别失败，请重试；已有回答仍保留。',
  tts_synthesis_failed: '题目语音准备失败，请检查语音设置后重试朗读。',
  tts_playback_failed: '题目语音播放失败，请检查音频输出后重试朗读。',
  tts_regeneration_failed: '题目语音重新生成失败，已保留原语音，请稍后重试。',
  tts_evidence_restore_failed:
    '题目音频证据恢复失败，原语音仍已保存，请重新打开题卡重试。',
} as const;
export type ReviewSpeechIssue = keyof typeof COPY;

/** 通过公开通知接口保留未读历史并收起活动提示，跨页面也不遗留横幅。 */
export const reportReviewSpeechIssue = (
  center: Pick<NotificationCenter, 'notify' | 'dismiss'>,
  issue: ReviewSpeechIssue
): void => {
  const key = `reviewSpeech.${issue}`;
  const message = center.notify({
    code: 'review_speech_issue',
    reason: issue,
    level: 'warning',
    message: translateI18nText('notification', key, COPY[issue]),
    messageTranslation: { key },
    dedupeKey: `review-speech:${issue}`,
  });
  center.dismiss(message.id);
};
