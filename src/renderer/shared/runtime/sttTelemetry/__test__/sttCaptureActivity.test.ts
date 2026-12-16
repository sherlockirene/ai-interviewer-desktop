import { describe, expect, it, vi } from 'vitest';
import { bindSttLevelTelemetrySource, resetSttLevelTelemetryBridgeForTests, type SttLevelTelemetryPayload } from '../sttLevelTelemetryBridge';
import { subscribeSttCaptureActivity } from '../sttLevelTelemetryStore';

describe('真实采集活动', () => {
  it('相同的采集电平仍产生心跳，普通状态更新不产生心跳', async () => {
    resetSttLevelTelemetryBridgeForTests();
    let emit: ((payload: SttLevelTelemetryPayload) => void) | undefined;
    const listener = vi.fn();
    const unsubscribeActivity = subscribeSttCaptureActivity(listener);
    const unsubscribe = bindSttLevelTelemetrySource({ subscribe: callback => { emit = callback; return () => undefined; } });
    emit?.({ level: 0, bufferedSeconds: 1, speechActive: false, captureActivity: true });
    await Promise.resolve();
    emit?.({ level: 0, bufferedSeconds: 1, speechActive: false, captureActivity: true });
    await Promise.resolve();
    emit?.({ level: 0, bufferedSeconds: 1, speechActive: false });
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledWith(false);
    unsubscribe?.();
    unsubscribeActivity();
  });
});
