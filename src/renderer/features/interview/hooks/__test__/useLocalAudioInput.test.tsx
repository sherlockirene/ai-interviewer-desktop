// 中文：己方输入电平必须来自真实采集数据，并在停止后复位。
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useLocalAudioInput } from '../useLocalAudioInput';

afterEach(() => vi.useRealTimers());

it('投影录音电平并在停止或超时后清除，卸载时取消订阅', () => {
  vi.useFakeTimers();
  let listener: ((chunk: { data: Int16Array }) => void) | undefined;
  const unsubscribe = vi.fn();
  const onData = vi.fn((callback: (chunk: { data: Int16Array }) => void) => {
    listener = callback;
    return unsubscribe;
  });
  const { result, rerender, unmount } = renderHook(
    ({ listening }) => useLocalAudioInput(onData, listening),
    { initialProps: { listening: true } }
  );
  act(() => listener?.({ data: new Int16Array([12000, 12000]) }));
  expect(result.current.level).toBeGreaterThan(0);
  expect(result.current.detected).toBe(true);
  act(() => vi.advanceTimersByTime(500));
  act(() => listener?.({ data: new Int16Array([0, 0]) }));
  act(() => vi.advanceTimersByTime(400));
  expect(result.current).toEqual({ level: 0, detected: false });
  act(() => listener?.({ data: new Int16Array([12000, 12000]) }));
  rerender({ listening: false });
  expect(result.current).toEqual({ level: 0, detected: false });
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});
