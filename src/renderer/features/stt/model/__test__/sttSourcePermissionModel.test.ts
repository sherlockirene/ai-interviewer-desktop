import { describe, expect, it } from 'vitest';

import type { AuthorizationCenterResult } from 'shared/permissions/authorizationContract';
import {
  createIdleSttSourcePermissionState,
  mapAuthorizationResultToSttSourcePermissionState,
} from '../sttSourcePermissionModel';

/** 中文：构造来源权限投影测试使用的最小授权中心结果。 */
const createAuthorizationResult = (
  /** 中文：本次测试要覆盖的授权车道和快照覆盖字段。 */
  overrides: Partial<AuthorizationCenterResult>
): AuthorizationCenterResult => ({
  requestId: 'test:permission',
  lane: 'global_mic',
  phase: 'detect_result',
  resultCode: 'ok',
  ok: true,
  observedAt: 1,
  actionPath: [],
  recoveryActions: ['none'],
  ...overrides,
});

describe('sttSourcePermissionModel', () => {
  it('麦克风来源只根据麦克风权限显示可用', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'self',
      sourceKind: 'audio_device',
      result: createAuthorizationResult({
        globalMic: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'none',
        },
      }),
    });

    expect(state).toMatchObject({
      routeId: 'self',
      sourceKind: 'audio_device',
      status: 'available',
      rawStatus: 'granted',
      action: 'none',
    });
  });

  it('麦克风被拒绝时只提供麦克风恢复动作', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'microphone',
      result: createAuthorizationResult({
        resultCode: 'needs_attention',
        ok: false,
        globalMic: {
          status: 'denied',
          needsAttention: true,
          recommendedAction: 'open_settings',
        },
      }),
    });

    expect(state).toMatchObject({
      routeId: 'other',
      sourceKind: 'microphone',
      status: 'needs_user_action',
      rawStatus: 'denied',
      action: 'open_settings',
    });
  });

  it('系统音频只有主动探针确认后才显示可用', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'system_audio',
      result: createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'none',
          requiresManualSetup: true,
          observation: {
            permissionId: 'screen',
            rawStatus: 'granted',
            effectiveStatus: 'available',
            evidence: 'active_probe',
            action: 'none',
            checkedAt: 2,
          },
        },
      }),
    });

    expect(state).toMatchObject({
      routeId: 'other',
      sourceKind: 'system_audio',
      status: 'available',
      evidence: 'active_probe',
      action: 'none',
    });
  });

  it('系统权限已授予但尚未探针验证时显示待验证而不是检查中', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'system_audio',
      result: createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'none',
          requiresManualSetup: true,
        },
      }),
    });

    expect(state.status).toBe('needs_verification');
    expect(state.status).not.toBe('available');
    expect(state.action).toBe('retry');
  });

  it('来源能力字段优先于外层 ok，未证明来源可用时不能显示绿色', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'system_audio',
      result: createAuthorizationResult({
        lane: 'screen_capture',
        ok: true,
        screenCapture: {
          status: 'granted',
          /** 中文：系统原始屏幕授权已授予。 */
          permissionGranted: true,
          /** 中文：来源能力明确未通过验证。 */
          capabilityAvailable: false,
          /** 中文：能力字段对应系统音频来源。 */
          source: 'system_audio',
          needsAttention: false,
          recommendedAction: 'retry',
          requiresManualSetup: true,
        },
      }),
    });

    expect(state.status).toBe('unavailable');
    expect(state.status).not.toBe('available');
    expect(state.action).toBe('retry');
  });

  it('系统权限已授予但主动探针超时时显示待验证，不误报来源永久不可用', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'system_audio',
      result: createAuthorizationResult({
        lane: 'screen_capture',
        ok: false,
        resultCode: 'needs_attention',
        screenCapture: {
          status: 'granted',
          permissionGranted: true,
          capabilityAvailable: false,
          source: 'system_audio',
          capabilityErrorCode: 'probe_timeout',
          needsAttention: true,
          recommendedAction: 'retry',
          requiresManualSetup: true,
          observation: {
            permissionId: 'screen',
            rawStatus: 'granted',
            effectiveStatus: 'unavailable',
            evidence: 'active_probe',
            action: 'retry',
            checkedAt: 2,
          },
        },
      }),
    });

    expect(state.status).toBe('needs_verification');
    expect(state.action).toBe('retry');
  });

  it('来源身份不匹配时不消费其他来源的能力结论', () => {
    const state = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'system_audio',
      result: createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          /** 中文：系统权限本身不能证明当前系统音频来源可用。 */
          permissionGranted: true,
          /** 中文：这是 OCR 来源的能力结论，不属于系统音频来源。 */
          capabilityAvailable: true,
          /** 中文：刻意使用不同来源，验证结果不能串用。 */
          source: 'screen_capture',
          needsAttention: false,
          recommendedAction: 'none',
          requiresManualSetup: true,
          observation: {
            permissionId: 'screen',
            rawStatus: 'granted',
            effectiveStatus: 'available',
            evidence: 'active_probe',
            action: 'none',
            checkedAt: 2,
          },
        },
      }),
    });

    expect(state.status).toBe('needs_verification');
    expect(state.status).not.toBe('available');
    expect(state.action).toBe('retry');
  });

  it('来源槽位状态保留各自的 routeId，不互相覆盖', () => {
    const denied = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'self',
      sourceKind: 'audio_device',
      result: createAuthorizationResult({
        resultCode: 'needs_attention',
        ok: false,
        globalMic: {
          status: 'denied',
          needsAttention: true,
          recommendedAction: 'open_settings',
        },
      }),
    });
    const available = mapAuthorizationResultToSttSourcePermissionState({
      routeId: 'other',
      sourceKind: 'audio_device',
      result: createAuthorizationResult({
        globalMic: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'none',
        },
      }),
    });

    expect(denied.routeId).toBe('self');
    expect(denied.status).toBe('needs_user_action');
    expect(available.routeId).toBe('other');
    expect(available.status).toBe('available');
  });

  it('未启用来源使用 idle 状态且不带授权动作', () => {
    expect(createIdleSttSourcePermissionState('self')).toEqual({
      routeId: 'self',
      sourceKind: null,
      active: false,
      status: 'idle',
      rawStatus: null,
      evidence: null,
      action: 'none',
      resultCode: null,
      checkedAt: null,
    });
  });
});
