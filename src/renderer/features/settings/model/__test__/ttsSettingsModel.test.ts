// 卡片只展示用户已有凭据或平台已授权的服务，Local 始终可发现。
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { buildTtsSettingsState } from '../ttsSettingsModel';

const build = (server = false, credentials = false) => {
  const settings = structuredClone(DEFAULT_SETTINGS);
  if (server) settings.serverManagedProvidersByDomain.tts = ['aliyun'];
  return buildTtsSettingsState({
    settings,
    summaries: credentials
      ? {
          aliyun: [
            {
              credentialId: 'key',
              displayMask: '****',
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        }
      : {},
    drafts: {},
    localStatusByService: { 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } },
    localLoading: false,
    loadingKeys: new Set(),
    runtimeServiceKeys: ['aliyun:qwen-tts', 'local-kokoro:kokoro-v1_1'],
  });
};
describe('TTS card eligibility', () => {
  it('无凭据且无平台授权时仅展示 Local，不制造空的 BYOK 卡', () => {
    expect(build().cards.map(card => card.providerId)).toEqual([
      'local-kokoro',
    ]);
  });
  it('已有 DashScope 凭据即可展示云端卡，不要求重复添加 TTS 凭据', () => {
    expect(
      build(false, true).cards.find(card => card.providerId === 'aliyun')
    ).toMatchObject({ source: 'byok', credentialId: 'key' });
  });
  it('无自有凭据时已授权 Server 仍可展示，且不开放空的 BYOK 来源', () => {
    expect(
      build(true).cards.find(card => card.providerId === 'aliyun')
    ).toMatchObject({
      source: 'server',
      sourceCapabilities: { byok: false, server: true },
    });
  });
});
