import { describe, expect, it } from 'vitest';

import type { MacosSttAuthorizationStatus } from 'shared/stt/types';
import type { AvailableText } from '../../../types/SettingsProviderSection.types';
import { resolveMacosAuthPresentation } from '../providerCardModel';
import {
  resolveProviderCardPolicy,
  resolveProviderRemovePolicy,
  resolveProviderSourceBadges,
  type ProviderCardDomain,
} from '../providerCardPolicy';

const authText = {
  authStatusRequestAccess: 'Request access',
  authStatusOpenSettings: 'Open System Settings',
  authStatusCheck: 'Check permission',
    authStatusNeedsAccess: 'Speech permission is required.',
    authStatusStateMessages: {
      denied: 'Speech permission was denied. Open System Settings.',
      restricted: 'Speech permission is restricted by the system.',
      unknown: 'Speech permission status could not be read.',
    },
    authStatusErrorMessages: {
      speech_request_failed: 'Speech permission request failed.',
    },
  } as unknown as AvailableText;

describe('resolveProviderRemovePolicy', () => {
  it('hides remove for server-only capability', () => {
    const result = resolveProviderRemovePolicy({
      domain: 'embedding',
      origin: 'server',
      sourceCapabilities: { byok: false, server: true },
      hasByokData: false,
    });

    expect(result).toEqual({
      showRemove: false,
      disabled: true,
      reason: 'server_only',
      action: 'noop',
    });
  });

  it('hides remove when byok exists but no byok data', () => {
    const result = resolveProviderRemovePolicy({
      domain: 'ai',
      origin: 'byok',
      sourceCapabilities: { byok: true, server: true },
      hasByokData: false,
    });

    expect(result).toEqual({
      showRemove: false,
      disabled: true,
      reason: 'no_byok_data',
      action: 'noop',
    });
  });

  it('shows remove when byok data exists', () => {
    const result = resolveProviderRemovePolicy({
      domain: 'stt',
      origin: 'byok',
      sourceCapabilities: { byok: true, server: false },
      hasByokData: true,
    });

    expect(result).toEqual({
      showRemove: true,
      disabled: false,
      reason: 'none',
      action: 'delete_byok',
    });
  });

  it('keeps same policy semantics across all domains', () => {
    const domains: ProviderCardDomain[] = ['ai', 'embedding', 'stt', 'ocr'];
    const results = domains.map(domain =>
      resolveProviderCardPolicy({
        domain,
        origin: 'server',
        sourceCapabilities: { byok: true, server: true },
        hasByokData: true,
      })
    );
    expect(results.every(result => result.showByokBadge)).toBe(true);
    expect(results.every(result => result.showServerBadge)).toBe(true);
    expect(results.every(result => result.canSwitchSource)).toBe(true);
    expect(results.every(result => result.remove.action === 'delete_byok')).toBe(
      true
    );
  });
});

describe('resolveProviderSourceBadges', () => {
  it('returns dual badges enabled when byok and server are both available', () => {
    expect(
      resolveProviderSourceBadges({
        origin: 'byok',
        sourceCapabilities: { byok: true, server: true },
      })
    ).toEqual([
      { source: 'byok', visible: true, active: true, disabled: false },
      { source: 'server', visible: true, active: false, disabled: false },
    ]);
  });

  it('returns only server badge for server-only capability', () => {
    expect(
      resolveProviderSourceBadges({
        origin: null,
        sourceCapabilities: { byok: false, server: true },
      })
    ).toEqual([
      { source: 'byok', visible: false, active: false, disabled: true },
      { source: 'server', visible: true, active: true, disabled: true },
    ]);
  });
});

describe('resolveMacosAuthPresentation', () => {
  it.each([
    {
      // 中文：未决定状态仍应触发原生授权请求。
      status: 'not_determined',
      action: 'request',
      actionLabel: 'Request access',
      message: 'Speech permission is required.',
    },
    {
      // 中文：拒绝和受限状态只能引导用户打开系统设置。
      status: 'denied',
      action: 'open_settings',
      actionLabel: 'Open System Settings',
      message: 'Speech permission was denied. Open System Settings.',
    },
    {
      status: 'restricted',
      action: 'open_settings',
      actionLabel: 'Open System Settings',
      message: 'Speech permission is restricted by the system.',
    },
    {
      // 中文：未知状态只能提示重新检查，不能误显示为已授权。
      status: 'unknown',
      action: 'check',
      actionLabel: 'Check permission',
      message: 'Speech permission status could not be read.',
    },
  ] as const)('%s maps to an explicit authorization action', scenario => {
    const macosAuthStatus = {
      microphone: 'authorized',
      speech: scenario.status,
      micGranted: true,
      speechGranted: false,
    } satisfies MacosSttAuthorizationStatus;

    const result = resolveMacosAuthPresentation({
      text: authText,
      macosAuthStatus,
    });

    expect(result).toMatchObject({
      speechStatus: scenario.status,
      isSpeechAuthorized: false,
      authAction: scenario.action,
      authActionLabel: scenario.actionLabel,
      authStatusMessage: scenario.message,
    });
  });

  it('only authorized status removes the action and status warning', () => {
    const result = resolveMacosAuthPresentation({
      text: authText,
      macosAuthStatus: {
        microphone: 'authorized',
        speech: 'authorized',
        micGranted: true,
        speechGranted: true,
      },
    });

    expect(result).toMatchObject({
      speechStatus: 'authorized',
      isSpeechAuthorized: true,
      authAction: 'none',
      authActionLabel: null,
      authStatusMessage: null,
    });
  });

  it('保留原生 Speech 请求失败的可见错误，而不是只显示普通拒绝状态', () => {
    const result = resolveMacosAuthPresentation({
      text: authText,
      macosAuthStatus: {
        microphone: 'authorized',
        speech: 'denied',
        micGranted: true,
        speechGranted: false,
      },
      macosAuthErrorCode: 'speech_request_failed',
    });

    expect(result.authErrorMessage).toBe('Speech permission request failed.');
  });

  it('does not combine a source permission into the provider authorization result', () => {
    /** 中文：模拟旧来源级字段，确保设置页删除接线后不会继续影响 Provider 授权。 */
    const legacySourcePermissionFields = {
      audioSource: 'system_audio',
      screenPermissionStatus: 'denied',
      screenPermissionSupported: true,
    } as Record<string, unknown>;
    const result = resolveMacosAuthPresentation({
      text: authText,
      macosAuthStatus: {
        microphone: 'authorized',
        speech: 'authorized',
        micGranted: true,
        speechGranted: true,
      },
      ...legacySourcePermissionFields,
    });

    expect(result).toMatchObject({
      isAuthorized: true,
      authAction: 'none',
      authStatusMessage: null,
    });
    expect(result).not.toHaveProperty('isScreenPermissionRequired');
    expect(result).not.toHaveProperty('isScreenAuthorized');
  });
});
