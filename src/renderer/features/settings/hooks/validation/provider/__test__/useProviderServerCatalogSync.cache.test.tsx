// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useProviderServerCatalogSync } from '../useProviderServerCatalogSync';

function setup(cached: boolean, ok: boolean) {
  useSettingsStore.setState({ capabilityModelCatalogs: cached ? { ai: { ollama: { server: ['saved'] } } } : {} });
  const list = vi.fn().mockResolvedValue({ ok, models: ok ? ['model'] : undefined });
  const catalog = vi.fn(); const capabilities = vi.fn();
  const options = { input: { aiAvailableProviders: ['ollama'], aiServerManagedProviders: ['ollama'], aiProviderSourceByDomain: { ollama: 'server' }, providerServerBaseUrls: { ollama: 'http://server:11434' } }, providerRuntimeConfigById: { ollama: { baseUrl: 'http://localhost:11434', model: '' } }, validationFacade: { listProviderModels: list }, syncProviderModelCatalog: catalog, syncProviderModelCapabilities: capabilities } as unknown as Parameters<typeof useProviderServerCatalogSync>[0];
  const hook = renderHook(() => useProviderServerCatalogSync(options));
  return { list, catalog, capabilities, hook };
}
it('已有 Server 目录缓存时设置页挂载不自动请求', async () => {
  const x = setup(true, true); await Promise.resolve(); expect(x.list).not.toHaveBeenCalled(); x.hook.unmount();
});
it('Server 目录请求失败不清理已有目录或能力快照', async () => {
  const x = setup(false, false); await waitFor(() => expect(x.list).toHaveBeenCalledOnce()); expect(x.catalog).not.toHaveBeenCalled(); expect(x.capabilities).not.toHaveBeenCalled(); x.hook.unmount();
});
