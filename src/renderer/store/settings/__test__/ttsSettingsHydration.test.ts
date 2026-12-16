// 真实持久化恢复回归：旧四域快照和同版本缺域数据都必须能打开 TTS 设置。
import { describe, expect, it } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { createJSONStorage, persist } from 'zustand/middleware';
import { buildTtsSettingsState } from 'renderer/features/settings/model/ttsSettingsModel';
import type { SettingsState } from '../settingsStore.types';
import { DEFAULT_SETTINGS } from '../settingsStoreDefaults';
import { useSettingsStore } from '../useSettingsStore';

const legacySnapshot = () => {
  const snapshot = structuredClone(DEFAULT_SETTINGS);
  for (const key of [
    'selectedModelByDomain',
    'selectedServiceByDomain',
    'providerSourceByDomain',
    'providerHealthByDomain',
    'availableProvidersByDomain',
    'serverManagedProvidersByDomain',
    'lastValidatedAtByDomain',
    'capabilitySelectionByDomain',
  ] as const) {
    delete (snapshot[key] as Record<string, unknown>).tts;
  }
  delete (snapshot as Partial<typeof snapshot>).ttsVoiceByService;
  snapshot.selectedModelByDomain.ai.aliyun = 'qwen-plus';
  snapshot.selectedModelByDomain.embedding.aliyun = 'text-embedding-v3';
  snapshot.byokActiveProfileId = 'saved-profile';
  snapshot.overlayOpacity = 76;
  snapshot.uiFontScale = 125;
  snapshot.language = 'zh-CN';
  return snapshot;
};

const hydrate = async (version: number) => {
  const snapshot = legacySnapshot();
  const entries = new Map([
    ['settings.v1', JSON.stringify({ state: snapshot, version })],
  ]);
  const storage = createJSONStorage(() => ({
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  }));
  // 复用生产的 migrate/merge/partialize/版本，不另写迁移实现。
  const store = createStore<SettingsState>()(
    persist(
      () => ({
        ...useSettingsStore.getState(),
        ...structuredClone(DEFAULT_SETTINGS),
      }),
      {
        ...useSettingsStore.persist.getOptions(),
        name: useSettingsStore.persist.getOptions().name!,
        storage,
        skipHydration: true,
      }
    )
  );
  await store.persist.rehydrate();
  return { state: store.getState(), entries };
};

describe('TTS persisted settings compatibility', () => {
  it.each([
    ['升级前 v24', 24],
    [
      '同版本缺少新增能力域',
      useSettingsStore.persist.getOptions().version!,
    ],
  ] as const)(
    '%s 恢复后能直接打开设置，且保留既有偏好',
    async (_name, version) => {
      const { state } = await hydrate(version);
      let view: ReturnType<typeof buildTtsSettingsState> | undefined;
      expect(() => {
        view = buildTtsSettingsState({
          settings: state,
          summaries: {},
          drafts: {},
          runtimeServiceKeys: [
            'aliyun:qwen-tts',
            'local-kokoro:kokoro-v1_1',
          ],
          localStatusByService: { 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } },
          localLoading: false,
          loadingKeys: new Set(),
        });
      }).not.toThrow();
      expect(view!.cards.find(card => card.source === 'local')).toMatchObject({
        canSelect: true,
      });
      expect(state.selectedModelByDomain.tts).toEqual({});
      expect(state.serverManagedProvidersByDomain.tts).toEqual([]);
      expect(state.providerHealthByDomain.tts).toEqual({});
      expect(state.selectedModelByDomain.ai.aliyun).toBe('qwen-plus');
      expect(state.selectedModelByDomain.embedding.aliyun).toBe(
        'text-embedding-v3'
      );
      expect(state.byokActiveProfileId).toBe('saved-profile');
      expect(state.overlayOpacity).toBe(76);
      expect(state.uiFontScale).toBe(125);
      expect(state.language).toBe('zh-CN');
    }
  );

  it('v24 恢复时执行迁移并写回新版本，避免每次启动重复缺域', async () => {
    const { entries } = await hydrate(24);
    const saved = JSON.parse(entries.get('settings.v1')!);
    expect(saved.version).toBeGreaterThan(24);
    expect(saved.state.selectedModelByDomain.tts).toEqual({});
  });
});
