// 受控 UI 字段测试：整页定格 story / 宣传片帧驱动依赖这些字段强制展开
// 设备下拉与 local 浮层；默认全部关闭，覆盖仅作用于目标定格状态。
import { describe, expect, it } from 'vitest';
import { buildPhaseState } from '../usePrototypeJourney';

describe('journey controlled ui fields', () => {
  it('defaults dropdown and panel controls to closed in every phase', () => {
    const devices = buildPhaseState('devices');
    expect(devices.remoteSelectOpen).toBe(false);
    expect(devices.localPanelOpen).toBe(false);
    expect(devices.localSelectOpen).toBe(false);

    const listening = buildPhaseState('listening');
    expect(listening.remoteSelectOpen).toBe(false);
    expect(listening.localPanelOpen).toBe(false);
  });

  it('applies overrides on top of phase presets for frozen stories', () => {
    const remoteOpen = buildPhaseState('devices', { remoteSelectOpen: true });
    expect(remoteOpen.phase).toBe('devices');
    expect(remoteOpen.remoteSelectOpen).toBe(true);
    // 未覆盖字段保持阶段预设
    expect(remoteOpen.quickControlsCollapsed).toBe(false);

    const localOpen = buildPhaseState('devices', {
      localPanelOpen: true,
      localSelectOpen: true,
    });
    expect(localOpen.localPanelOpen).toBe(true);
    expect(localOpen.localSelectOpen).toBe(true);
    expect(localOpen.remoteSelectOpen).toBe(false);
  });

  it('presets a non-zero stt level only for capturing phases', () => {
    // capturing（listening 起）阶段给非零假电平，定格帧也能看到电平条。
    expect(buildPhaseState('home').sttLevel).toBe(0);
    expect(buildPhaseState('devices').sttLevel).toBe(0);
    expect(buildPhaseState('listening').sttLevel).toBeGreaterThan(0);
    expect(buildPhaseState('confirmed').sttLevel).toBeGreaterThan(0);

    // 帧驱动可覆盖电平，驱动麦克风条逐帧跳动。
    expect(
      buildPhaseState('listening', { sttLevel: 0.9 }).sttLevel
    ).toBe(0.9);
  });
});
