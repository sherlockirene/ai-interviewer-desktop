// Tests for STT provider capability matrix definitions.
import { describe, expect, it } from 'vitest';

import {
  getSttInitialServiceId,
  getSttProviderCapability,
  getSttCredentialRestoreFields,
  getSttServiceCapability,
  getSttServiceRuntimeBindingKey,
  isSttSourceSupported,
} from '../providerCapabilities';

describe('STT_PROVIDER_CAPABILITIES', () => {
  it('按所选 Service 恢复该能力自己的必需凭据字段', () => {
    expect(
      getSttCredentialRestoreFields('tencent-asr', 'tencent-sentence')
    ).toEqual(['secretId', 'secretKey']);
    expect(
      getSttCredentialRestoreFields('tencent-asr', 'tencent-realtime')
    ).toEqual(['appId', 'secretId', 'secretKey']);
  });

  it('为每个内置 Provider 声明设置层初始 Service，不让运行时猜选', () => {
    expect(getSttInitialServiceId('tencent-asr')).toBe('tencent-sentence');
    expect(getSttInitialServiceId('macos')).toBe('macos-native');
  });

  it('为 Provider 展示提供统一名称，避免 fallback flow 维护厂商分支', () => {
    expect(getSttProviderCapability('tencent-asr').displayName).toBe(
      'Tencent ASR'
    );
    expect(getSttProviderCapability('openai').displayName).toBe(
      'OpenAI Whisper'
    );
  });

  it('按 Service 声明 macOS 的本地会话能力与外部音频权限边界', () => {
    expect(getSttServiceCapability('macos', 'macos-native')).toMatchObject({
      serviceId: 'macos-native',
      executionKind: 'local_session',
      supportedSources: ['local'],
      supportedModes: ['continuous_stream'],
      /** 中文：Speech Provider 自身只声明语音识别权限。 */
      requiredPermissions: ['speech'],
      /** 中文：麦克风或系统音频权限由公共音频来源补充。 */
      capturePermissionPolicy: 'declared_plus_input',
      textNormalization: {
        /** 中文：累计快照已在 macOS Adapter 边界投影为公共增量。 */
        partialTextIsCumulative: false,
        finalTextIsCumulative: false,
      },
    });
  });

  it('按 Service 声明 Tencent 句窗限制和来源', () => {
    expect(getSttServiceCapability('tencent-asr', 'tencent-sentence')).toMatchObject({
      serviceId: 'tencent-sentence',
      executionKind: 'unary',
      supportedSources: ['byok', 'server'],
      supportedModes: ['sentence_window_commit'],
      /** 中文：采集权限由本次音频来源提供，Tencent Service 不重复声明。 */
      requiredPermissions: [],
      capturePermissionPolicy: 'declared_plus_input',
      maxWindowSec: 60,
      /** 中文：句窗 Provider 的单次音频请求上限应由能力声明提供。 */
      maxAudioBytes: 3 * 1024 * 1024,
      textNormalization: {
        partialTextIsCumulative: true,
        finalTextIsCumulative: false,
      },
    });
  });

  it('为 Tencent 声明独立的实时长连接 Service', () => {
    expect(getSttServiceCapability('tencent-asr', 'tencent-realtime')).toMatchObject({
      serviceId: 'tencent-realtime',
      executionKind: 'streaming',
      supportedSources: ['byok', 'server'],
      supportedModes: ['continuous_stream'],
      serverBillingKind: 'per_session_duration',
    });
  });

  it('云端 STT 不声明音频采集权限，采集权限只由 Audio Source 提供', () => {
    for (const [providerId, serviceId] of [
      ['openai', 'openai-window'],
      ['tencent-asr', 'tencent-sentence'],
    ] as const) {
      const service = getSttServiceCapability(providerId, serviceId);
      expect(service.requiredPermissions ?? []).not.toContain('microphone');
    }
  });

  it('由统一能力描述声明来源支持和 Server Provider 列表', () => {
    expect(isSttSourceSupported('macos', 'local')).toBe(true);
    expect(isSttSourceSupported('openai', 'server')).toBe(false);
    expect(isSttSourceSupported('tencent-asr', 'server')).toBe(true);
  });

  it('运行时 Service 键由规范身份统一生成，声明键不能覆盖当前 Provider 身份', () => {
    const service = getSttServiceCapability(
      'tencent-asr',
      'tencent-realtime'
    );

    expect(getSttServiceRuntimeBindingKey('tencent-asr', service)).toBe(
      'tencent-asr:tencent-realtime'
    );
    expect(
      getSttServiceRuntimeBindingKey('future-provider', {
        serviceId: 'future-service',
        /** 中文：不一致的模板键不能污染当前注册 Provider 的运行时身份。 */
        runtimeBindingKey: 'future-runtime-service',
      })
    ).toBe('future-provider:future-service');
  });
});
