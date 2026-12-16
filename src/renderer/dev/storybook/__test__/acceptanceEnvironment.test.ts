// 中文：验证验收环境实际隔离生产 Store 与浏览器外部输入，并完整恢复原环境。
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { initializeCapabilityCredentialRuntime } from 'renderer/application/runtime/bootstrap/capabilityCredentialBindingRuntime';
import * as knowledgeDocumentImportRuntime from 'renderer/application/runtime/bootstrap/knowledgeDocumentImportRuntime';
import { installFullApplicationAcceptanceRuntime } from '../fullApplicationAcceptanceRuntime';
import type { ByokProfileProviderSnapshot } from 'shared/secrets/types';
import { NotificationExpiry } from 'renderer/application/domain/notification/core/NotificationExpiry';

/** 中文：每项测试卸载其实际验收环境，避免失败断言污染后续测试。 */
const cleanups: Array<() => void> = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); vi.restoreAllMocks(); });

describe('验收环境生命周期', () => {
  it('切换和清理场景时复位文档导入运行时', async () => {
    const resetRuntime = vi.spyOn(
      knowledgeDocumentImportRuntime,
      'resetKnowledgeDocumentImportRuntime'
    );
    const firstCleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(firstCleanup);
    expect(resetRuntime).toHaveBeenCalledTimes(1);

    resetRuntime.mockClear();
    const secondCleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(secondCleanup);
    expect(resetRuntime).toHaveBeenCalledTimes(1);

    secondCleanup();
    expect(resetRuntime).toHaveBeenCalledTimes(2);
  });

  it('取消等待中的设置恢复，迟到持久化数据不能覆盖原环境', async () => {
    const original = useSettingsStore.getState();
    const originalApp = window.App;
    const controller = new AbortController();
    let release!: (value: string) => void;
    let reached!: () => void;
    const waiting = new Promise<void>(resolve => { reached = resolve; });
    const result = new Promise<string>(resolve => { release = resolve; });
    const hydrate = useSettingsStore.persist.rehydrate;
    vi.spyOn(useSettingsStore.persist, 'rehydrate').mockImplementationOnce(() => {
      vi.spyOn(window.App.settings, 'getItem').mockImplementationOnce(() => result);
      reached();
      return hydrate();
    });
    const installed = installFullApplicationAcceptanceRuntime(window, {signal:controller.signal});
    await waiting;
    controller.abort();
    try {
      expect(window.App).toBe(originalApp);
      expect(useSettingsStore.getState()).toEqual(original);
    } finally {
      release(JSON.stringify({state:{uiFontScale:130},version:useSettingsStore.persist.getOptions().version}));
      const cleanup = await installed;
      cleanup();
    }
    expect(useSettingsStore.getState()).toEqual(original);
  });
  it('固定日期起点后时间推进，通知暂停恢复只使用剩余时长', async () => {
    vi.useFakeTimers({toFake:['Date', 'setTimeout', 'clearTimeout', 'performance']});
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(() => vi.useRealTimers());
    cleanups.push(cleanup);
    const started = window.Date.now();
    const expire = vi.fn();
    const expiry = new NotificationExpiry(expire);
    expiry.reset('message', 1000);
    expiry.setVisible(['message']);
    vi.advanceTimersByTime(400);
    expect(window.Date.now() - started).toBe(400);
    expiry.interaction('message', 'hover', true);
    vi.advanceTimersByTime(500);
    expiry.interaction('message', 'hover', false);
    vi.advanceTimersByTime(600);
    expect(expire).toHaveBeenCalledWith('message');
    expiry.clear();
  });
  it('上一会话迟到的凭据发现结果不能改写新会话', async () => {
    const firstCleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(firstCleanup);
    const bindings = structuredClone(useSettingsStore.getState().capabilityBindingsById);
    for (const binding of Object.values(bindings)) if (binding.source === 'byok') Reflect.deleteProperty(binding, 'credentialId');
    useSettingsStore.setState({ capabilityBindingsById: bindings });
    let release!: (value: ByokProfileProviderSnapshot[]) => void;
    let reached!: () => void;
    const waiting = new Promise<void>(resolve => { reached = resolve; });
    const response = new Promise<ByokProfileProviderSnapshot[]>(resolve => { release = resolve; });
    window.App.byokSecrets.listProfileProviderSnapshots = async () => { reached(); return response; };
    const firstBootstrap = initializeCapabilityCredentialRuntime();
    await waiting;
    const secondCleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(secondCleanup);
    const expected = useSettingsStore.getState().capabilityBindingsById;
    release([]);
    await firstBootstrap;
    expect(useSettingsStore.getState().capabilityBindingsById).toEqual(expected);
    firstCleanup();
    expect(window.App.settings).toBeDefined();
  });
  it('异步设置恢复失败也归还桥接、存储与外部环境', async () => {
    const originalApp = window.App;
    const originalStorage = window.localStorage;
    const originalDate = window.Date;
    vi.spyOn(useSettingsStore.persist, 'rehydrate').mockRejectedValueOnce(new Error('fixture_hydration_failed'));
    await expect(installFullApplicationAcceptanceRuntime(window)).rejects.toThrow('fixture_hydration_failed');
    expect(window.App).toBe(originalApp);
    expect(window.localStorage).toBe(originalStorage);
    expect(window.Date).toBe(originalDate);
  });
  it('新桥接不继承旧宿主的未知接口，卸载归还原桥接', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'App');
    const original = { __unregisteredHostMethod: () => 'old-host' };
    Object.defineProperty(window, 'App', { configurable: true, value: original });
    cleanups.push(() => { if (descriptor) Object.defineProperty(window, 'App', descriptor); else Reflect.deleteProperty(window, 'App'); });
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    expect('__unregisteredHostMethod' in window.App).toBe(false);
    expect(typeof window.App.ai?.executeAiTask).toBe('function');
    cleanup();
    expect(window.App).toBe(original);
    expect('shortcut' in original).toBe(false);
  });
  it('生产持久化读写使用当前场景内存，卸载恢复原设置和存储身份', async () => {
    await useSettingsStore.persist.rehydrate();
    const original = useSettingsStore.getState();
    const originalStorage = useSettingsStore.persist.getOptions().storage;
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    useSettingsStore.setState({ overlayOpacity: 37 });
    const stored = await window.App.settings.getItem('settings.v1');
    expect(stored && JSON.parse(stored).state.overlayOpacity).toBe(37);
    cleanup();
    expect(useSettingsStore.getState()).toEqual(original);
    expect(useSettingsStore.persist.getOptions().storage).toBe(originalStorage);
  });

  it('初始数据从默认快照建立，不继承上一个环境的偏好', async () => {
    const original = useSettingsStore.getState();
    cleanups.push(() => useSettingsStore.setState(original, true));
    useSettingsStore.setState({ overlayOpacity: 17, uiFontFamily: 'Futura' });
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    expect(useSettingsStore.getState().overlayOpacity).toBe(DEFAULT_SETTINGS.overlayOpacity);
    expect(useSettingsStore.getState().uiFontFamily).toBe(DEFAULT_SETTINGS.uiFontFamily);
  });

  it('浏览器偏好仅写入当前会话，卸载不改变原存储', async () => {
    window.localStorage.setItem('settings-workspace-navigation-width-v1', '310');
    cleanups.push(() => window.localStorage.removeItem('settings-workspace-navigation-width-v1'));
    const originalStorage = window.localStorage;
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    expect(window.localStorage.getItem('settings-workspace-navigation-width-v1')).toBeNull();
    window.localStorage.setItem('settings-workspace-navigation-width-v1', '200');
    cleanup();
    expect(window.localStorage).toBe(originalStorage);
    expect(window.localStorage.getItem('settings-workspace-navigation-width-v1')).toBe('310');
  });

  it('固定外部时间与字体目录，并恢复原浏览器能力', async () => {
    const originalDate = window.Date;
    const originalFonts = Object.getOwnPropertyDescriptor(window, 'queryLocalFonts');
    const cleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(cleanup);
    expect(window.Date.now() - Date.UTC(2026, 9, 10, 12)).toBeGreaterThanOrEqual(0);
    expect(Math.abs(new window.Date().getTime() - window.Date.now())).toBeLessThan(50);
    const queryFonts: () => Promise<Array<{family:string}>> = Reflect.get(window, 'queryLocalFonts');
    const fonts = await queryFonts();
    expect(fonts.map(font => font.family)).toEqual(['Arial', 'Georgia', 'Courier New']);
    cleanup();
    expect(window.Date).toBe(originalDate);
    expect(Object.getOwnPropertyDescriptor(window, 'queryLocalFonts')).toEqual(originalFonts);
  });

  it('新会话重新执行凭据初始化，不复用上一会话的启动 Promise', async () => {
    const firstCleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(firstCleanup);
    const first = initializeCapabilityCredentialRuntime();
    await first;
    firstCleanup();
    const secondCleanup = await installFullApplicationAcceptanceRuntime(window);
    cleanups.push(secondCleanup);
    const second = initializeCapabilityCredentialRuntime();
    expect(second).not.toBe(first);
    await second;
  });
});
