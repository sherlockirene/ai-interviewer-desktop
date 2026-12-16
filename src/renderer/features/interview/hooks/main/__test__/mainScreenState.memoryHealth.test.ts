// 中文：只有存储和检索均确认可用，状态栏才显示可用。
import { expect, it } from 'vitest';
import { getLongTermMemoryReason, getLongTermMemoryState } from '../mainScreenState.selectors';

it('区分关闭、未确认、依赖异常及检索成功', () => {
  expect(getLongTermMemoryState(false, 'ok', 'ok')).toBe('off');
  expect(getLongTermMemoryState(true, 'ok', 'unknown')).toBe('checking');
  expect(getLongTermMemoryState(true, 'error', 'ok')).toBe('error');
  expect(getLongTermMemoryState(true, 'ok', 'error')).toBe('error');
  expect(getLongTermMemoryState(true, 'ok', 'ok')).toBe('on');
  expect(getLongTermMemoryState(true, 'ok', 'ok', 'service_unavailable')).toBe('error');
  expect(getLongTermMemoryState(true, 'ok', 'ok', 'unknown')).toBe('checking');
  expect(getLongTermMemoryState(true, 'ok', 'unknown', 'not_configured')).toBe('error');
});

it('根据失败来源给出安全且具体的原因', () => {
  expect(getLongTermMemoryReason('error', 'unknown', 'ok')).toBe('storageUnavailable');
  expect(getLongTermMemoryReason('ok', 'ok', 'model_missing')).toBe('modelMissing');
  expect(getLongTermMemoryReason('ok', 'ok', 'service_unavailable')).toBe('serviceUnavailable');
  expect(getLongTermMemoryReason('ok', 'error', 'ok')).toBe('retrievalFailed');
  expect(getLongTermMemoryReason('ok', 'unknown', 'not_configured')).toBe('notConfigured');
});
