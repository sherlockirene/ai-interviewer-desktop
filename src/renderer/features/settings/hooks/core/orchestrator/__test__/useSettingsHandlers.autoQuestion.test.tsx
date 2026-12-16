// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useSettingsHandlers } from '../useSettingsHandlers';

it('设置页自动提问开关读写统一持久化偏好', () => {
  useSettingsStore.getState().setAutoQuestionEnabled(false);
  const { result } = renderHook(() => useSettingsHandlers());
  expect(result.current.autoSendEnabled).toBe(false);
  act(() => { result.current.toggleAutoSend(); });
  expect(useSettingsStore.getState().autoQuestionEnabled).toBe(true);
  act(() => { useSettingsStore.getState().setAutoQuestionEnabled(false); });
  expect(result.current.autoSendEnabled).toBe(false);
});

it('设置页修改自动提问等待时间不改变 STT 句窗等待时间', () => {
  useSettingsStore.getState().setSttAutoCommitSilenceMs(900);
  const { result } = renderHook(() => useSettingsHandlers());
  act(() => { result.current.setAutoQuestionSilenceMs(1500); });
  expect(result.current.autoQuestionSilenceMs).toBe(1500);
  expect(useSettingsStore.getState().sttAutoCommitSilenceMs).toBe(900);
  act(() => { result.current.setAutoQuestionSilenceMs(1); });
  expect(result.current.autoQuestionSilenceMs).toBe(500);
  act(() => { result.current.setAutoQuestionSilenceMs(100000); });
  expect(result.current.autoQuestionSilenceMs).toBe(30000);
  act(() => { result.current.setAutoQuestionSilenceMs(2000); });
});
