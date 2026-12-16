import { resetAiSettlementRuntimeForStories } from 'renderer/application/runtime/bootstrap/aiSettlementRuntime';
import { resetCapabilityCredentialRuntime } from 'renderer/application/runtime/bootstrap/capabilityCredentialBindingRuntime';
import { resetInterviewReplayRuntimeForStories } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { resetInterviewRuntimeForStories } from 'renderer/application/runtime/bootstrap/interviewRuntime';
import { resetKnowledgeDocumentImportRuntime } from 'renderer/application/runtime/bootstrap/knowledgeDocumentImportRuntime';
import { resetMemoryWriteService } from 'renderer/application/runtime/bootstrap/memoryWriteRuntime';
import { resetNotificationRuntimeForStories } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { resetOcrRuntimeForStories } from 'renderer/application/runtime/bootstrap/ocrRuntime';
import { resetSttCredentialRuntimeForStories } from 'renderer/application/runtime/bootstrap/sttCredentialRuntime';
import {
  DEFAULT_SETTINGS,
  type SettingsSnapshot,
} from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
// 中文：验收会话统一拥有外部输入和设置持久化，卸载时恢复原环境。
import { createJSONStorage } from 'zustand/middleware';
import { createFullApplicationAcceptanceSettingsPatch } from './fullApplicationAcceptanceSettings';

/** 中文：默认外部条件，与演示数据日期一致；不冻结计时器和动画帧。 */
export const ACCEPTANCE_EXTERNAL_INPUTS = {
  now: Date.UTC(2026, 9, 10, 12),
  fontFamilies: ['Arial', 'Georgia', 'Courier New'],
  platform: 'darwin',
  arch: 'x64',
} as const;

/** 中文：浏览器持久化在当前会话独占，不读写真实浏览器偏好。 */
function createSessionStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    clear: () => entries.clear(),
    getItem: key => entries.get(key) ?? null,
    key: index => [...entries.keys()][index] ?? null,
    removeItem: key => {
      entries.delete(key);
    },
    setItem: (key, value) => {
      entries.set(String(key), String(value));
    },
  };
}

/** 中文：集中复位应用拥有的运行时缓存，旧启动结果不能进入下一会话。 */
function resetAcceptanceRuntimes() {
  resetAiSettlementRuntimeForStories();
  resetInterviewReplayRuntimeForStories();
  resetInterviewRuntimeForStories();
  resetCapabilityCredentialRuntime();
  resetSttCredentialRuntimeForStories();
  resetMemoryWriteService();
  resetKnowledgeDocumentImportRuntime();
  resetOcrRuntimeForStories();
  resetNotificationRuntimeForStories();
}

/** 中文：环境公开的生命周期操作；数据桥安装令牌决定谁可调用恢复。 */
export interface AcceptanceEnvironment {
  /** 中文：切换场景时清除当前外部输入与运行时。 */
  prepare: () => void;
  /** 中文：把正式 Store 绑定当前场景持久化接口并按正式流程恢复初始数据。 */
  bindSettings: (
    storage: {
      getItem: (key: string) => Promise<string | null>;
      setItem: (key: string, value: string) => Promise<void>;
      removeItem: (key: string) => Promise<void>;
    },
    initialSettings?: Partial<SettingsSnapshot>
  ) => Promise<void>;
  /** 中文：幂等恢复最初的设置、持久化与浏览器外部输入。 */
  restore: () => void;
}

/** 中文：同步安装外部输入，数据桥准备失败也必须恢复此环境。 */
export function installAcceptanceEnvironment(
  /** 中文：当前独立验收 iframe。 */ targetWindow: Window
): AcceptanceEnvironment {
  const settings = useSettingsStore.getState();
  const persistOptions = useSettingsStore.persist.getOptions();
  const restorers: Array<() => void> = [];
  const replace = (key: string, value: unknown) => {
    const descriptor = Object.getOwnPropertyDescriptor(targetWindow, key);
    Object.defineProperty(targetWindow, key, { configurable: true, value });
    restorers.push(() => {
      if (descriptor) Object.defineProperty(targetWindow, key, descriptor);
      else Reflect.deleteProperty(targetWindow, key);
    });
  };
  const localStorage = createSessionStorage();
  const sessionStorage = createSessionStorage();
  replace('localStorage', localStorage);
  replace('sessionStorage', sessionStorage);
  const OriginalDate = Reflect.get(targetWindow, 'Date') as DateConstructor;
  /** 中文：固定墙钟起点但保留单调经过时间，倒计时与动画不被暂停。 */
  const startedAt = targetWindow.performance.now();
  const now = () =>
    ACCEPTANCE_EXTERNAL_INPUTS.now +
    Math.max(0, Math.floor(targetWindow.performance.now() - startedAt));
  const clock = new Proxy(OriginalDate, {
    construct: (dateType, args, newTarget) =>
      Reflect.construct(dateType, args.length ? args : [now()], newTarget),
    apply: () => new OriginalDate(now()).toString(),
    get: (dateType, property) =>
      property === 'now' ? now : Reflect.get(dateType, property),
  });
  replace('Date', clock);
  replace('queryLocalFonts', async () =>
    ACCEPTANCE_EXTERNAL_INPUTS.fontFamilies.map(family => ({ family }))
  );
  let restored = false;
  return {
    prepare: () => {
      resetAcceptanceRuntimes();
      localStorage.clear();
      sessionStorage.clear();
    },
    bindSettings: async (storage, initialSettings = {}) => {
      const defaults = structuredClone(DEFAULT_SETTINGS);
      const snapshot = {
        ...defaults,
        ...createFullApplicationAcceptanceSettingsPatch(defaults),
        dontShowOnStartup: true,
        isOnboardingActive: false,
        language: 'zh-CN',
        ...initialSettings,
      };
      useSettingsStore.persist.setOptions({
        storage: createJSONStorage(() => storage),
      });
      useSettingsStore.setState({ ...settings, ...defaults }, true);
      await storage.setItem(
        persistOptions.name ?? 'settings.v1',
        JSON.stringify({ state: snapshot, version: persistOptions.version })
      );
      await useSettingsStore.persist.rehydrate();
    },
    restore: () => {
      if (restored) return;
      restored = true;
      resetAcceptanceRuntimes();
      // 中文：用同步空存储启动新恢复身份，使旧异步 hydrate 失效；不读真实存储。
      useSettingsStore.persist.setOptions({
        storage: createJSONStorage(() => ({
          getItem: () => null,
          setItem: () => undefined,
          removeItem: () => undefined,
        })),
      });
      void useSettingsStore.persist.rehydrate();
      // 中文：先恢复状态到会话存储，再归还旧存储，避免把夹具写入旧环境。
      useSettingsStore.setState(settings, true);
      useSettingsStore.persist.setOptions(persistOptions);
      for (const restore of restorers.reverse()) restore();
    },
  };
}
