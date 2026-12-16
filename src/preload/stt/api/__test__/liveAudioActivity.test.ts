import { expect, it, vi } from 'vitest';
import { createLiveAudioActivity } from '../liveAudioActivity';

it('长会话使用共享语音能量规则上报活动和停止状态', () => {
  const emit = vi.fn();
  const activity = createLiveAudioActivity(emit);
  const format = { sampleRate: 16000, channels: 1, bitDepth: 16 as const };
  activity.accept({ format, source: 'system', timestamp: 0, data: new Int16Array(1600).fill(5000) });
  activity.accept({ format, source: 'system', timestamp: 100, data: new Int16Array(1600) });
  expect(emit.mock.calls[0]?.[0]).toMatchObject({ speechActive: true, bufferedSeconds: 0.1 });
  expect(emit.mock.calls[1]?.[0]).toMatchObject({ speechActive: false, bufferedSeconds: 0.2 });
  activity.reset();
  expect(emit.mock.calls[2]?.[0]).toMatchObject({ speechActive: false, bufferedSeconds: 0 });
});
