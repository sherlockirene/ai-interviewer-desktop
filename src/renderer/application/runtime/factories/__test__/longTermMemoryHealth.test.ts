// 中文：长期记忆健康记录只适用于触发检索时的配置。
import { expect, it } from 'vitest';
import { createMemoryHealthTracker } from '../longTermMemoryHealth';

it('检索结果仅适用于对应配置，过期后不再视为可用', () => {
  const tracker = createMemoryHealthTracker();
  tracker.record('model-a', 'ok', 1000);
  expect(tracker.get('model-a', 1001)).toBe('ok');
  expect(tracker.get('model-b', 1001)).toBe('unknown');
  expect(tracker.get('model-a', 61001)).toBe('unknown');
  tracker.record('model-a', 'error', 61002);
  expect(tracker.get('model-a', 61003)).toBe('error');
  tracker.record('model-a', 'ok', 61004);
  expect(tracker.get('model-a', 61005)).toBe('ok');
});

it('服务恢复后清除旧检索失败，但等待下一次真实检索才能标记可用', () => {
  const tracker = createMemoryHealthTracker();
  tracker.record('a', 'error', 1000);
  tracker.recordProbe('a', 'service_unavailable', 1001);
  expect(tracker.getProbe('a', 1002)).toBe('service_unavailable');
  tracker.recordProbe('a', 'ok', 1003);
  expect(tracker.getProbe('a', 1004)).toBe('ok');
  expect(tracker.get('a', 1004)).toBe('unknown');
  expect(tracker.getProbe('b', 1004)).toBe('unknown');
  tracker.record('a', 'ok', 1005);
  expect(tracker.get('a', 1006)).toBe('ok');
});

it('服务曾经中断时，恢复后不能复用中断前的成功检索', () => {
  const tracker = createMemoryHealthTracker();
  tracker.record('a', 'ok', 1000);
  tracker.recordProbe('a', 'service_unavailable', 1001);
  tracker.recordProbe('a', 'ok', 1002);
  expect(tracker.get('a', 1003)).toBe('unknown');
});

it('切换模型再切回时不复用旧模型的检索结果', () => {
  const tracker = createMemoryHealthTracker();
  tracker.activate('a');
  tracker.record('a', 'ok', 1000);
  tracker.activate('b');
  tracker.activate('a');
  expect(tracker.get('a', 1001)).toBe('unknown');
});
