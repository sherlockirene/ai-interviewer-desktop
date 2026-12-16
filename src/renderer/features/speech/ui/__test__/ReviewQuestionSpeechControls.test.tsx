// @vitest-environment jsdom
// 紧凑标题工具栏通过展示状态和回调提供全部语音操作。
import 'renderer/__test__/useChineseTestLanguage';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ReviewQuestionSpeechControls } from '../ReviewQuestionSpeechControls';
const state = () => ({
  status: 'idle' as const,
  canPlay: true,
  blocked: false,
  autoReadEnabled: true,
  onAutoReadChange: vi.fn(),
  onPlay: vi.fn(async () => undefined),
  onStop: vi.fn(),
  onRegenerate: vi.fn(async () => undefined),
});
afterEach(cleanup);
it('模拟面试说明模型或音色变化后会生成新语音', () => {
  render(<ReviewQuestionSpeechControls state={state()} followSelectedVoice />);
  fireEvent.click(screen.getByRole('button', { name: '更多朗读选项' }));
  expect(screen.getByText(/更换模型或音色后会生成新语音/)).toBeTruthy();
});
it('正常和停止状态仅保留标题栏操作，不常驻状态或保存说明；开关和重播可操作', () => {
  const props = state();
  const view = render(<ReviewQuestionSpeechControls state={props} />);
  expect(screen.queryByText(/题目语音随卡片保存/)).toBeNull();
  expect(screen.queryByRole('button', { name: '重新生成题目语音' })).toBeNull();
  expect(screen.queryByText('仅朗读当前题干')).toBeNull();
  fireEvent.click(screen.getByRole('switch', { name: '自动朗读题目' }));
  expect(props.onAutoReadChange).toHaveBeenCalledWith(false);
  fireEvent.click(screen.getByRole('button', { name: '朗读 / 重播题目' }));
  expect(props.onPlay).toHaveBeenCalledOnce();
  view.rerender(
    <ReviewQuestionSpeechControls state={{ ...props, status: 'stopped' }} />
  );
  expect(screen.queryByText('朗读已停止')).toBeNull();
});
it('播放与生成用同一操作位停止，失败用同一按钮重试', () => {
  const props = state();
  const view = render(<ReviewQuestionSpeechControls state={props} />);
  for (const status of ['synthesizing', 'playing'] as const) {
    view.rerender(
      <ReviewQuestionSpeechControls state={{ ...props, status }} />
    );
    expect(
      screen.queryByRole('button', { name: '朗读 / 重播题目' })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '停止朗读' }));
  }
  expect(props.onStop).toHaveBeenCalledTimes(2);
  view.rerender(
    <ReviewQuestionSpeechControls state={{ ...props, status: 'error' }} />
  );
  expect(screen.queryByText('朗读失败')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '重试朗读题目' }));
  expect(props.onPlay).toHaveBeenCalledOnce();
});
it('更多选项按需展示保存说明和重新生成，Escape 返回焦点，点击外部关闭', () => {
  const props = state();
  render(<ReviewQuestionSpeechControls state={props} />);
  const more = screen.getByRole('button', { name: '更多朗读选项' });
  fireEvent.click(more);
  expect(screen.getByRole('dialog', { name: '更多朗读选项' })).toBeTruthy();
  expect(screen.getByText(/当前模型和音色/)).toBeTruthy();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(more);
  fireEvent.click(more);
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(more);
  fireEvent.click(screen.getByRole('button', { name: '重新生成题目语音' }));
  expect(props.onRegenerate).toHaveBeenCalledOnce();
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('录音阻塞播放和重建但允许关闭自动朗读', () => {
  const props = state();
  render(
    <ReviewQuestionSpeechControls
      state={{ ...props, blocked: true, canPlay: false }}
    />
  );
  expect(
    (
      screen.getByRole('button', {
        name: '朗读 / 重播题目',
      }) as HTMLButtonElement
    ).disabled
  ).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '更多朗读选项' }));
  expect(
    (
      screen.getByRole('button', {
        name: '重新生成题目语音',
      }) as HTMLButtonElement
    ).disabled
  ).toBe(true);
  expect(
    (screen.getByRole('switch', { name: '自动朗读题目' }) as HTMLButtonElement)
      .disabled
  ).toBe(false);
});
