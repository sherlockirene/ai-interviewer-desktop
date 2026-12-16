import { QuestionSpeechControls } from '../QuestionSpeechControls';
import type { QuestionSpeechViewState } from '../../hooks/useQuestionSpeech';
// @vitest-environment jsdom
// 朗读控件只消费展示状态，不接收题干/答案或 Provider 参数。
import 'renderer/__test__/useChineseTestLanguage';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
afterEach(cleanup);
describe('QuestionSpeechControls', () => {
  it('显式点击才朗读，合成和播放中可停止，失败能重试', async () => {
    const Controls = QuestionSpeechControls;
    const state: QuestionSpeechViewState = { status: 'idle', canPlay: true, blocked: false, onPlay: vi.fn(async () => undefined), onStop: vi.fn() };
    const view = render(<Controls state={state} />);
    expect(state.onPlay).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '朗读 / 重播题目' }));
    expect(state.onPlay).toHaveBeenCalledOnce();
    for (const status of ['synthesizing', 'playing'] as const) {
      view.rerender(<Controls state={{ ...state, status }} />);
      fireEvent.click(screen.getByRole('button', { name: '停止朗读' }));
    }
    expect(state.onStop).toHaveBeenCalledTimes(2);
    view.rerender(<Controls state={{ ...state, status: 'error' }} />);
    expect(screen.getByRole('status').textContent).toContain('朗读失败');
    fireEvent.click(screen.getByRole('button', { name: '朗读 / 重播题目' }));
    expect(state.onPlay).toHaveBeenCalledTimes(2);
  });
  it('录音期间禁用播放并说明原因', async () => {
    const Controls = QuestionSpeechControls;
    render(<Controls state={{ status: 'stopped', canPlay: false, blocked: true, onPlay: vi.fn(async () => undefined), onStop: vi.fn() }} />);
    expect((screen.getByRole('button', { name: '朗读 / 重播题目' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('录音中');
  });
});
