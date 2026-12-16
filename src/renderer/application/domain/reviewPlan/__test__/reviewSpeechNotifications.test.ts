// 语音故障只进入现有安全历史，页面和后续页面都不留下活动错误横幅。
import { afterEach, expect, it } from 'vitest';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { reportReviewSpeechIssue } from '../reviewSpeechNotifications';
const center = new NotificationCenter();
afterEach(() => center.clear());
it('只保留通知历史，同原因合并次数，不保存业务输入', () => {
  reportReviewSpeechIssue(center, 'device_missing');
  reportReviewSpeechIssue(center, 'device_missing');
  reportReviewSpeechIssue(center, 'tts_playback_failed');
  const state = center.getState();
  expect(state.messages).toHaveLength(0);
  expect(state.history).toHaveLength(2);
  expect(
    state.history.find(item => item.reason === 'device_missing')?.occurrences
  ).toBe(2);
  expect(state.history.every(item => item.read === false)).toBe(true);
  expect(state.history.map(item => item.messageTranslation?.key)).toContain(
    'reviewSpeech.device_missing'
  );
  expect(JSON.stringify(state.history)).not.toContain('retryContext');
});
it('实时转写占用归入消息历史，不生成空提示', () => {
  reportReviewSpeechIssue(center, 'realtime_stt_active');
  expect(center.getState().history[0]?.message).toMatch(/实时|Live interview/);
});
