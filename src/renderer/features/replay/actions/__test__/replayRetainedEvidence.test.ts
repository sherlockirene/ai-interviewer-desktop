import { describe, expect, it } from 'vitest';
import { buildReplayEvidenceKey, discardRetainedReplayAudio, getRetainedReplayAudio, releaseRetainedReplayAudio, retainReplayAudio } from '../replayOverlayLocalAudio';

describe('失败轮次音频归属', () => {
  it('相同面试卡片在 STT 停止重开后属于不同录音轮次', () => {
    const firstTurn = buildReplayEvidenceKey({ sessionId: 'session-a', mode: 'interviewee', cardId: 'card-a', sttSessionIdentity: 'stt-1' });
    const nextTurn = buildReplayEvidenceKey({ sessionId: 'session-a', mode: 'interviewee', cardId: 'card-a', sttSessionIdentity: 'stt-2' });
    expect(firstTurn).not.toBe(nextTurn);
  });
  it('切换会话或卡片时拒绝重绑，返回原目标后仍可恢复', () => {
    const coordinator = {};
    const original = JSON.stringify(['session-a', 'interviewee', 'card-a']);
    const otherCard = JSON.stringify(['session-a', 'interviewee', 'card-b']);
    const otherSession = JSON.stringify(['session-b', 'interviewee', 'card-a']);
    const audio = { local: null, remote: null };
    retainReplayAudio(coordinator, original, audio);
    expect(getRetainedReplayAudio(coordinator, otherCard)).toBeNull();
    expect(getRetainedReplayAudio(coordinator, otherSession)).toBeNull();
    releaseRetainedReplayAudio(coordinator, otherCard);
    expect(getRetainedReplayAudio(coordinator, original)).toBe(audio);
    releaseRetainedReplayAudio(coordinator, original);
    expect(getRetainedReplayAudio(coordinator, original)).toBeNull();
  });

  it('同时保留的失败轮次互不覆盖，停止重开后仍可按原恢复 ID 重试', () => {
    const coordinator = {};
    const first = buildReplayEvidenceKey({
      sessionId: 'session-a',
      mode: 'interviewee',
      cardId: 'card-a',
      sttSessionIdentity: 'stt-1',
      recoveryId: 'turn-1',
    });
    const second = buildReplayEvidenceKey({
      sessionId: 'session-a',
      mode: 'interviewee',
      cardId: 'card-a',
      sttSessionIdentity: 'stt-2',
      recoveryId: 'turn-2',
    });
    const firstAudio = { local: null, remote: null };
    const secondAudio = { local: null, remote: null };

    retainReplayAudio(coordinator, first, firstAudio, 'turn-1');
    retainReplayAudio(coordinator, second, secondAudio, 'turn-2');

    expect(getRetainedReplayAudio(coordinator, first)).toBe(firstAudio);
    expect(getRetainedReplayAudio(coordinator, second)).toBe(secondAudio);
    releaseRetainedReplayAudio(coordinator, first);
    expect(getRetainedReplayAudio(coordinator, first)).toBeNull();
    expect(getRetainedReplayAudio(coordinator, second)).toBe(secondAudio);
    discardRetainedReplayAudio(coordinator, 'turn-2');
    expect(getRetainedReplayAudio(coordinator, second)).toBeNull();
  });
});
