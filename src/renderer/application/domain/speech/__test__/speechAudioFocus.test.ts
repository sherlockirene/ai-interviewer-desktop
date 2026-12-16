import { registerQuestionSpeechStop, stopQuestionSpeech } from '../speechAudioFocus';
// 只协调朗读停止；不触及题目、评分或录音状态。
import { describe, expect, it, vi } from 'vitest';

describe('speech audio focus', () => {
  it('新播放和采集前停止全部朗读，注销后不再调用，失败不阻断其他清理', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const removeFirst = registerQuestionSpeechStop(first);
    const removeBad = registerQuestionSpeechStop(() => { throw new Error('cleanup'); });
    const removeSecond = registerQuestionSpeechStop(second);
    stopQuestionSpeech();
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    removeFirst();
    stopQuestionSpeech();
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledTimes(2);
    removeBad();
    removeSecond();
  });
});
