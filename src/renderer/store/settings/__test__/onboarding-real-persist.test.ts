import { describe, it, expect } from 'vitest';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { DEFAULT_SETTINGS, migrateSettingsSnapshot } from '../settingsStoreDefaults';
import { partializeSettingsSnapshot } from '../settingsStorePersist';
import { createSettingsActions } from '../settingsStore.actions';
import type { SettingsState } from '../settingsStore.types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

/**
 * E2E: 使用真实 Zustand store + mock 存储，测试完整 persist → rehydrate 流程
 *
 * 核心验证：
 * - isOnboardingActive 不持久化（重启后为 false）
 * - dontShowOnStartup 持久化
 * - 多次会话间复选框状态正确传递
 */

function createMockStorage() {
  const data = new Map<string, string>();
  return {
    getItem: async (name: string) => data.get(name) ?? null,
    setItem: async (name: string, value: string) => { data.set(name, value); },
    removeItem: async (name: string) => { data.delete(name); },
  };
}

/** 中文：构造持久版本可控的测试 Store，用于回放设置迁移。 */
function createTestStore(
  /** 中文：内存设置存储。 */
  storage: ReturnType<typeof createMockStorage>,
  /** 中文：该 Store 接受的设置持久化版本。 */
  version = 9
) {
  return create<SettingsState>()(
    persist(
      set => ({
        ...DEFAULT_SETTINGS,
        ...createSettingsActions(set),
      }),
      {
        name: 'settings.v1',
        version,
        storage: createJSONStorage(() => storage),
        partialize: (state: SettingsState) => partializeSettingsSnapshot(state),
        migrate: (persisted: any) => ({
          ...migrateSettingsSnapshot(persisted.state ?? persisted),
        }),
      }
    )
  );
}

describe('onboarding real persist E2E', () => {
  describe('single session', () => {
    it('checkbox unchecked → persist → rehydrate → onboarding shows', async () => {
      const storage = createMockStorage();
      const store = createTestStore(storage);

      store.getState().completeOnboarding(false);
      await new Promise(r => setTimeout(r, 100));

      const newStore = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));

      expect(newStore.getState().isOnboardingActive).toBe(false);
      expect(newStore.getState().dontShowOnStartup).toBe(false);
      expect(newStore.getState().isOnboardingActive || !newStore.getState().dontShowOnStartup).toBe(true);
    });

    it('checkbox checked → persist → rehydrate → onboarding does NOT show', async () => {
      const storage = createMockStorage();
      const store = createTestStore(storage);

      store.getState().completeOnboarding(true);
      await new Promise(r => setTimeout(r, 100));

      const newStore = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));

      expect(newStore.getState().isOnboardingActive).toBe(false);
      expect(newStore.getState().dontShowOnStartup).toBe(true);
      expect(newStore.getState().isOnboardingActive || !newStore.getState().dontShowOnStartup).toBe(false);
    });
  });

  describe('multi-session: checkbox changes across restarts', () => {
    it('check → restart → uncheck → restart → shows + checkbox unchecked', async () => {
      const storage = createMockStorage();

      // Session 1: check → confirm
      const store1 = createTestStore(storage);
      store1.getState().completeOnboarding(true);
      await new Promise(r => setTimeout(r, 100));

      // App restart
      const store2 = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().dontShowOnStartup).toBe(true);
      expect(store2.getState().isOnboardingActive || !store2.getState().dontShowOnStartup).toBe(false);

      // Session 2: restart tour → uncheck → confirm
      store2.getState().resetOnboarding();
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().dontShowOnStartup).toBe(true); // preserved → checkbox starts checked

      store2.getState().completeOnboarding(false);
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().dontShowOnStartup).toBe(false);

      // App restart: shows, checkbox unchecked
      const store3 = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));
      expect(store3.getState().isOnboardingActive).toBe(false);
      expect(store3.getState().dontShowOnStartup).toBe(false);
      expect(store3.getState().isOnboardingActive || !store3.getState().dontShowOnStartup).toBe(true);
    });

    it('uncheck → restart → check → restart → does NOT show + checkbox checked', async () => {
      const storage = createMockStorage();

      // Session 1: uncheck → confirm
      const store1 = createTestStore(storage);
      store1.getState().completeOnboarding(false);
      await new Promise(r => setTimeout(r, 100));

      // App restart: shows
      const store2 = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().dontShowOnStartup).toBe(false);
      expect(store2.getState().isOnboardingActive || !store2.getState().dontShowOnStartup).toBe(true);

      // Session 2: restart tour → check → confirm
      store2.getState().resetOnboarding();
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().dontShowOnStartup).toBe(false); // preserved → checkbox starts unchecked

      store2.getState().completeOnboarding(true);
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().dontShowOnStartup).toBe(true);

      // App restart: does NOT show, checkbox checked
      const store3 = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));
      expect(store3.getState().isOnboardingActive).toBe(false);
      expect(store3.getState().dontShowOnStartup).toBe(true);
      expect(store3.getState().isOnboardingActive || !store3.getState().dontShowOnStartup).toBe(false);
    });

    it('check → restart tour → uncheck → restart tour → check → restart → does NOT show', async () => {
      const storage = createMockStorage();

      // Session 1: check → confirm
      const store1 = createTestStore(storage);
      store1.getState().completeOnboarding(true);
      await new Promise(r => setTimeout(r, 100));

      // Restart tour → uncheck → confirm
      store1.getState().resetOnboarding();
      await new Promise(r => setTimeout(r, 100));
      expect(store1.getState().dontShowOnStartup).toBe(true); // preserved

      store1.getState().completeOnboarding(false);
      await new Promise(r => setTimeout(r, 100));
      expect(store1.getState().dontShowOnStartup).toBe(false);

      // Restart tour → check → confirm
      store1.getState().resetOnboarding();
      await new Promise(r => setTimeout(r, 100));
      expect(store1.getState().dontShowOnStartup).toBe(false); // preserved

      store1.getState().completeOnboarding(true);
      await new Promise(r => setTimeout(r, 100));
      expect(store1.getState().dontShowOnStartup).toBe(true);

      // App restart: does NOT show
      const store2 = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));
      expect(store2.getState().isOnboardingActive).toBe(false);
      expect(store2.getState().dontShowOnStartup).toBe(true);
      expect(store2.getState().isOnboardingActive || !store2.getState().dontShowOnStartup).toBe(false);
    });
  });

  describe('restart button preserves checkbox memory', () => {
    it('restart button → persist → rehydrate → checkbox remembers', async () => {
      const storage = createMockStorage();
      const store = createTestStore(storage);

      store.getState().completeOnboarding(true);
      await new Promise(r => setTimeout(r, 100));

      store.getState().resetOnboarding();
      await new Promise(r => setTimeout(r, 100));

      const newStore = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));

      expect(newStore.getState().isOnboardingActive).toBe(false);
      expect(newStore.getState().dontShowOnStartup).toBe(true);
    });
  });

  describe('migration', () => {
    it('existing user (old data) → migration → onboarding does NOT show', async () => {
      const storage = createMockStorage();

      const oldPartialized = partializeSettingsSnapshot({
        ...DEFAULT_SETTINGS,
        dontShowOnStartup: true,
        overlayOpacity: 80,
      } as any);
      const { dontShowOnStartup: _, ...oldState } = oldPartialized as any;
      await storage.setItem('settings.v1', JSON.stringify({
        state: oldState,
        version: 7,
      }));

      const newStore = createTestStore(storage);
      await new Promise(r => setTimeout(r, 100));

      expect(newStore.getState().isOnboardingActive).toBe(false);
      expect(newStore.getState().dontShowOnStartup).toBe(true);
      expect(newStore.getState().isOnboardingActive || !newStore.getState().dontShowOnStartup).toBe(false);
    });

    it('旧版本 OCR Provider 为空时，重新加载后不自动选择未部署的本地模型', async () => {
      const storage = createMockStorage();
      /** 中文：模拟 v26 将未部署的 Tesseract 作为默认 OCR 选择保存。 */
      const oldState = {
        ...partializeSettingsSnapshot(DEFAULT_SETTINGS),
        /** 中文：模拟旧版本持久化的 OCR 活动 Provider 镜像。 */
        selectedProviderByDomain: { ocr: null },
      };

      await storage.setItem(
        'settings.v1',
        JSON.stringify({ state: oldState, version: 8 })
      );

      const newStore = createTestStore(storage);
      await new Promise(resolve => setTimeout(resolve, 100));

      const state = newStore.getState();
      const selection = state.capabilitySelectionByDomain.ocr;
      expect(selection).toBeUndefined();
    });

    it('从 v26 迁移时清除过去自动预选的 Tesseract', async () => {
      const storage = createMockStorage();
      const binding = createCapabilityBinding({
        domain: 'ocr',
        providerId: 'local-tesseract',
        serviceId: 'ocr',
        source: 'local',
        validation: 'valid',
      });
      const oldState = {
        ...partializeSettingsSnapshot(DEFAULT_SETTINGS),
        capabilityBindingsById: {
          ...DEFAULT_SETTINGS.capabilityBindingsById,
          [binding.bindingId]: binding,
        },
        capabilitySelectionByDomain: {
          ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
          ocr: { domain: 'ocr' as const, bindingId: binding.bindingId },
        },
      };
      await storage.setItem(
        'settings.v1',
        JSON.stringify({ state: oldState, version: 26 })
      );

      const newStore = createTestStore(storage, 27);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(newStore.getState().capabilitySelectionByDomain.ocr).toBeUndefined();
    });
  });
});
