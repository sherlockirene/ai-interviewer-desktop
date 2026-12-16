// @vitest-environment jsdom
// 准备资料未就绪或出题进行时不能重复开始。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MockInterviewPreparation } from '../MockInterviewPreparation';
afterEach(cleanup);

it('难度选择与开始操作处于同一个准备操作区', () => {
  const { container } = render(<MockInterviewPreparation difficulty="standard" onDifficultyChange={vi.fn()} onStart={vi.fn()} canStart isStarting={false} />);
  const area = screen.getByTestId('mock-preparation-actions');
  expect(area.contains(container.querySelector('[data-mock-difficulty="standard"]'))).toBe(true);
  expect(area.contains(screen.getByTestId('mock-interview-start'))).toBe(true);
});

it('资料就绪后才允许开始模拟面试', () => {
  const onStart = vi.fn();
  const props = { difficulty: 'standard' as const, onDifficultyChange: vi.fn(), onStart, canStart: false, isStarting: false };
  const { rerender } = render(<MockInterviewPreparation {...props} />);
  const start = screen.queryByTestId('mock-interview-start');
  expect(start).not.toBeNull();
  expect((start as HTMLButtonElement).disabled).toBe(true);
  rerender(<MockInterviewPreparation {...props} canStart />);
  fireEvent.click(screen.getByTestId('mock-interview-start'));
  expect(onStart).toHaveBeenCalledOnce();
  rerender(<MockInterviewPreparation {...props} canStart isStarting />);
  expect((screen.getByTestId('mock-interview-start') as HTMLButtonElement).disabled).toBe(true);
});

it('难度尚未保存时不能开始，以免首题使用旧难度', async () => {
  let finish!: () => void;
  const save = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const onStart = vi.fn();
  const { container } = render(<MockInterviewPreparation difficulty="standard" onDifficultyChange={save} onStart={onStart} canStart isStarting={false} />);
  fireEvent.click(container.querySelector<HTMLButtonElement>('[data-mock-difficulty="challenge"]')!);
  expect((screen.getByTestId('mock-interview-start') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByTestId('mock-interview-start'));
  expect(onStart).not.toHaveBeenCalled();
  await act(async () => { finish(); });
  expect((screen.getByTestId('mock-interview-start') as HTMLButtonElement).disabled).toBe(false);
});

it('难度保存失败后提示用户并允许重新选择', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('保存失败')).mockResolvedValueOnce(undefined);
  const { container } = render(<MockInterviewPreparation difficulty="standard" onDifficultyChange={save} onStart={vi.fn()} canStart isStarting={false} />);
  const challenge = container.querySelector<HTMLButtonElement>('[data-mock-difficulty="challenge"]')!;
  await act(async () => { fireEvent.click(challenge); });
  expect(screen.getByRole('alert')).toBeTruthy();
  expect((screen.getByTestId('mock-interview-start') as HTMLButtonElement).disabled).toBe(true);
  await act(async () => { fireEvent.click(challenge); });
  expect(screen.queryByRole('alert')).toBeNull();
  expect((screen.getByTestId('mock-interview-start') as HTMLButtonElement).disabled).toBe(false);
});
