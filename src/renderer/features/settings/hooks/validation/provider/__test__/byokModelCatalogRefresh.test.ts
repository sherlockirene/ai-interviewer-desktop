// 中文：锁定已有目录缺失能力的补齐与具体凭据隔离，不访问真实密钥。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createByokModelCatalogRefresher } from '../byokModelCatalogRefresh';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';

const identity = { secretsProfileId: 'default', credentialId: 'fixture-key' };
const key = createCapabilityCredentialKey(identity);

describe('BYOK 模型能力补齐', () => {
  it('同一阿里云凭据的不同能力共用一次完整目录请求', async () => {
    const list = vi.fn().mockResolvedValue({ ok: true, modelCatalogsByDomain: { ai: ['qwen'], tts: ['qwen-tts'] } });
    const replace = vi.fn();
    const refresh = createByokModelCatalogRefresher({ getModelCatalogs: () => ({}), getModelCapabilities: () => ({}), resolveRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: 'fixture', baseUrl: 'https://example.test' }), listProviderModels: list, replaceModelCatalogs: replace, replaceModelCapabilities: vi.fn(), getLegacyBaseUrl: () => 'https://example.test' });
    await Promise.all([refresh('aliyun', 'shared-domains', 'profile', 'ai'), refresh('aliyun', 'shared-domains', 'profile', 'tts')]);
    expect(list).toHaveBeenCalledOnce();
    expect(list.mock.calls[0][1].modelDomain).toBeUndefined();
    expect(replace).toHaveBeenCalledWith('aliyun', 'byok', { ai: ['qwen'], tts: ['qwen-tts'] }, { credentialId: 'shared-domains', secretsProfileId: 'profile' });
  });
  it('已缓存的空模型目录不会被当作缺失目录', async () => {
    const list = vi.fn();
    const resolveRuntimeCredential = vi.fn();
    const refresh = createByokModelCatalogRefresher({ getModelCatalogs: () => ({ tts: { aliyun: { byok: { [key]: [] } } } }), getModelCapabilities: () => ({}), resolveRuntimeCredential, listProviderModels: list, replaceModelCatalogs: vi.fn(), replaceModelCapabilities: vi.fn(), getLegacyBaseUrl: () => 'https://example.test' });
    await refresh('aliyun', identity.credentialId, identity.secretsProfileId, 'tts');
    expect(list).not.toHaveBeenCalled();
    expect(resolveRuntimeCredential).not.toHaveBeenCalled();
  });
  afterEach(() => vi.restoreAllMocks());
  it('自动补齐遵守服务商返回的限流等待时间', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const list = vi.fn().mockResolvedValue({ ok: false, error: { code: 'retryable', reason: 'rate_limited', retryAfterSeconds: 90 } });
    const refresh = createByokModelCatalogRefresher({ getModelCatalogs: () => ({}), getModelCapabilities: () => ({}), resolveRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: 'fixture', baseUrl: 'https://example.test' }), listProviderModels: list, replaceModelCatalogs: vi.fn(), replaceModelCapabilities: vi.fn(), getLegacyBaseUrl: () => 'https://example.test' });
    await refresh('aliyun', 'retry-after-key', 'profile', 'tts');
    clock.mockReturnValue(32_000);
    await refresh('aliyun', 'retry-after-key', 'profile', 'tts');
    expect(list).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(91_001);
    await refresh('aliyun', 'retry-after-key', 'profile', 'tts');
    expect(list).toHaveBeenCalledTimes(2);
  });
  it('不同实例合并同一凭据目录请求，失败后自动刷新冷却但允许手动重试', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    let finish!: (value: { ok: boolean }) => void;
    const list = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue({ ok: false });
    const dependencies = {
      getModelCatalogs: () => ({}), getModelCapabilities: () => ({}),
      resolveRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: 'fixture', baseUrl: 'https://example.test' }),
      listProviderModels: list, replaceModelCatalogs: vi.fn(), replaceModelCapabilities: vi.fn(), getLegacyBaseUrl: () => 'https://example.test',
    };
    const first = createByokModelCatalogRefresher(dependencies);
    const second = createByokModelCatalogRefresher(dependencies);
    const a = first('aliyun', 'coalescing-key', 'profile', 'tts');
    const b = second('aliyun', 'coalescing-key', 'profile', 'tts');
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(1));
    finish({ ok: false });
    await Promise.all([a, b]);
    await second('aliyun', 'coalescing-key', 'profile', 'tts');
    expect(list).toHaveBeenCalledTimes(1);
    await second('aliyun', 'coalescing-key', 'profile', 'tts', { force: true });
    expect(list).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(31_001);
    await second('aliyun', 'coalescing-key', 'profile', 'tts');
    expect(list).toHaveBeenCalledTimes(3);
  });
  it('reuses the exact existing Aliyun credential to discover the TTS catalog', async () => {
    const restore = vi.fn().mockResolvedValue({ apiKey: 'fixture', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' });
    const catalogs = { tts: ['qwen3-tts-flash'] };
    const replace = vi.fn();
    const refresh = createByokModelCatalogRefresher({
      getModelCatalogs: () => ({}), getModelCapabilities: () => ({}),
      resolveRuntimeCredential: restore,
      listProviderModels: vi.fn().mockResolvedValue({ ok: true, modelCatalogsByDomain: catalogs }),
      replaceModelCatalogs: replace, replaceModelCapabilities: vi.fn(),
      getLegacyBaseUrl: () => '',
    });
    await refresh('aliyun', identity.credentialId, identity.secretsProfileId, 'tts');
    expect(restore).toHaveBeenCalledWith({ providerId: 'aliyun', ...identity, legacyBaseUrl: '' });
    expect(replace).toHaveBeenCalledWith('aliyun', 'byok', catalogs, identity);
  });
  const setup = (capabilities: AiModelCapabilitiesBySource = {}) => {
    const listProviderModels = vi.fn().mockResolvedValue({
      ok: true,
      modelCatalogsByDomain: { ai: ['deepseek-flash'] },
      modelCapabilities: { 'deepseek-flash': { contextWindowTokens: 1048576 } },
    });
    const replaceModelCapabilities = vi.fn();
    const refresh = createByokModelCatalogRefresher({
      getModelCatalogs: () => ({ ai: { deepseek: { byok: { [key]: ['deepseek-flash'] } } } }),
      getModelCapabilities: () => capabilities,
      resolveRuntimeCredential: vi.fn().mockResolvedValue({ apiKey: 'fixture', baseUrl: '' }),
      listProviderModels,
      replaceModelCatalogs: vi.fn(),
      replaceModelCapabilities,
      getLegacyBaseUrl: () => 'https://api.deepseek.com',
    });
    return { refresh, listProviderModels, replaceModelCapabilities };
  };

  it('手动刷新已有目录时仍补齐精确凭据能力', async () => {
    const { refresh, listProviderModels, replaceModelCapabilities } = setup();
    await refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai', { force: true });
    expect(listProviderModels).toHaveBeenCalledOnce();
    expect(replaceModelCapabilities).toHaveBeenCalledWith('deepseek', {
      'deepseek-flash': { contextWindowTokens: 1048576 },
    }, identity);
  });

  it('强制刷新绕过缓存并传递目标能力域', async () => {
    const { refresh, listProviderModels } = setup({ deepseek: { byok: { [key]: { 'deepseek-flash': {} } } } });
    await refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai', { force: true });
    expect(listProviderModels).toHaveBeenCalledWith('deepseek', expect.objectContaining({ modelDomain: 'ai' }));
  });

  it('已发现但未声明能力的空模型快照不会重复联网' , async () => {
    const { refresh, listProviderModels } = setup({ deepseek: { byok: { [key]: { 'deepseek-flash': {} } } } });
    await refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai');
    expect(listProviderModels).not.toHaveBeenCalled();
  });

  it('其他凭据和 Server 快照不替代当前凭据能力', async () => {
    const { refresh, listProviderModels } = setup({ deepseek: {
      server: { 'deepseek-flash': {} },
      byok: { '["default","other"]': { 'deepseek-flash': {} } },
    } });
    await refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai', { force: true });
    expect(listProviderModels).toHaveBeenCalledOnce();
  });

  it('失败可以重试，成功后并发与再次调用不重复请求', async () => {
    const { refresh, listProviderModels } = setup();
    listProviderModels.mockResolvedValueOnce({ ok: false });
    await refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai', { force: true });
    await Promise.all([refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai', { force: true }), refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai', { force: true })]);
    await refresh('deepseek', identity.credentialId, identity.secretsProfileId, 'ai');
    expect(listProviderModels).toHaveBeenCalledTimes(2);
  });
});
