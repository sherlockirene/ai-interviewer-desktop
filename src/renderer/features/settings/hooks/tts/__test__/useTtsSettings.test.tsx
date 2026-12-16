// @vitest-environment jsdom
/** 中文：设置 TTS 路由独立于文本能力，异步目录不会擅自激活或跨档案选择。 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useTtsSettings } from '../useTtsSettings';
import type { LocalModelsState } from 'shared/localModels/types';
import { getLocalModelsRuntime } from 'renderer/application/runtime/bootstrap/localModelsRuntime';

let root: ReturnType<typeof createRoot> | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
  vi.restoreAllMocks();
});
const setup = async (ready = true) => {
  const runtime = getLocalModelsRuntime();
  const state = runtime.getState();
  if (!state.models.some(item => item.model.id === 'local-kokoro')) {
    vi.spyOn(runtime, 'getState').mockReturnValue({
      ...state,
      models: [
        ...state.models,
        {
          model: {
            runtime: {
              directory: 'local-tts',
              version: '1.13.8',
              requiredFiles: [],
              targets: [],
            },
            id: 'local-kokoro',
            capability: 'tts',
            name: 'Kokoro',
            version: 'v1.1-zh-fp32',
            sizeBytes: 100,
            files: [],
          },
          phase: 'ready',
          downloadedBytes: 100,
          runtimeReady: true,
        },
      ],
    });
  }
  useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
  useSettingsStore
    .getState()
    .setCapabilityModelCatalog('tts', 'aliyun', 'byok', ['qwen3-tts-flash'], {
      secretsProfileId: 'default',
      credentialId: 'own-key',
    });
  useSettingsStore
    .getState()
    .setCapabilityModelCatalog('tts', 'aliyun', 'server', ['qwen3-tts-flash']);
  useSettingsStore
    .getState()
    .setDomainServerManagedProviders('tts', ['aliyun']);
  const refresh = vi.fn().mockResolvedValue(undefined);
  let output: ReturnType<typeof useTtsSettings>;
  const summaries = {
    aliyun: [
      {
        credentialId: 'own-key',
        displayMask: '****1234',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };
  const io = { getLocalStatus: vi.fn().mockResolvedValue({ ready, resourceVersion: 'v1.1-zh-fp32' }) };
  const runtimeServiceKeys = [
    'aliyun:qwen-tts',
    'local-kokoro:kokoro-v1_1',
  ];
  function Host() {
    output = useTtsSettings({
      summaries,
      refreshCatalog: refresh,
      io,
      runtimeServiceKeys,
    });
    return null;
  }
  root = createRoot(document.createElement('div'));
  await act(async () => {
    root!.render(<Host />);
  });
  return { current: () => output!, refresh, io };
};

describe('TTS settings coordination', () => {
  it('shows cloud and Local separately and explicitly selects the exact BYOK credential', async () => {
    const { current } = await setup();
    expect(current().cards).toHaveLength(2);
    const cloud = current().cards.find(card => card.providerId === 'aliyun')!;
    expect(cloud.modelOptions).toEqual(['qwen3-tts-flash']);
    const before = useSettingsStore.getState().capabilitySelectionByDomain.ai;
    await act(async () => current().onSelect(cloud.key));
    const state = useSettingsStore.getState();
    const id = state.capabilitySelectionByDomain.tts?.bindingId;
    expect(id).toBeTruthy();
    expect(state.capabilityBindingsById[id!]).toMatchObject({
      domain: 'tts',
      source: 'byok',
      credentialId: 'own-key',
      secretsProfileId: 'default',
    });
    expect(state.capabilitySelectionByDomain.ai).toEqual(before);
  });

  it('Server selection has no BYOK refs and Local selection needs no account', async () => {
    const { current } = await setup();
    const cloud = current().cards.find(card => card.providerId === 'aliyun')!;
    expect(cloud).toBeDefined();
    await act(async () => current().onSourceChange(cloud.key, 'server'));
    await act(async () => current().onSelect(cloud.key));
    let state = useSettingsStore.getState();
    expect(
      state.capabilityBindingsById[
        state.capabilitySelectionByDomain.tts!.bindingId
      ]
    ).toMatchObject({ source: 'server' });
    expect(
      state.capabilityBindingsById[
        state.capabilitySelectionByDomain.tts!.bindingId
      ].credentialId
    ).toBeUndefined();
    const local = current().cards.find(card => card.source === 'local')!;
    await act(async () => current().onSelect(local.key));
    state = useSettingsStore.getState();
    expect(
      state.capabilityBindingsById[
        state.capabilitySelectionByDomain.tts!.bindingId
      ]
    ).toMatchObject({ source: 'local', providerId: 'local-kokoro' });
  });

  it('refuses an explicitly unsupported draft model instead of selecting a different model', async () => {
    const { current } = await setup();
    const cloud = current().cards.find(card => card.providerId === 'aliyun')!;
    await act(async () => current().onModelChange(cloud.key, 'qwen-plus'));
    await act(async () => current().onSelect(cloud.key));
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.tts
    ).toBeUndefined();
  });

  it('TTS catalog failure does not mutate text selection, models or health', async () => {
    const { current, refresh } = await setup();
    const state = useSettingsStore.getState();
    const before = structuredClone({ selection: state.capabilitySelectionByDomain.ai,
      models: state.selectedModelByDomain.ai, health: state.providerHealthByDomain.ai });
    refresh.mockRejectedValueOnce(new Error('fixture unavailable'));
    const cloud = current().cards.find(card => card.providerId === 'aliyun')!;
    await act(async () => current().onRefresh(cloud.key));
    const after = useSettingsStore.getState();
    expect({ selection: after.capabilitySelectionByDomain.ai,
      models: after.selectedModelByDomain.ai, health: after.providerHealthByDomain.ai }).toEqual(before);
  });

  it('does not invalidate ready TTS for unrelated model progress broadcasts', async () => {
    let notify: () => void = () => {};
    vi.spyOn(getLocalModelsRuntime(), 'subscribe').mockImplementation(listener => {
      notify = listener;
      return () => {};
    });
    const snapshot: LocalModelsState = { prompted: true, models: [
      { model: { runtime: { directory: 'local-stt', version: '1.13.8', requiredFiles: [], targets: [] }, id: 'local-sherpa-onnx', capability: 'stt', name: 'Sherpa', version: 'v1', sizeBytes: 100, files: [] }, phase: 'downloading', downloadedBytes: 1 },
      { model: { runtime: { directory: 'local-tts', version: '1.13.8', requiredFiles: [], targets: [] }, id: 'local-kokoro', capability: 'tts', name: 'Kokoro', version: 'v1.1-zh-fp32', sizeBytes: 100, files: [] }, phase: 'ready', downloadedBytes: 100, runtimeReady: true },
    ] };
    vi.spyOn(getLocalModelsRuntime(), 'getState').mockImplementation(() => snapshot);
    const { current, io } = await setup();
    const count = io.getLocalStatus.mock.calls.length;
    snapshot.models[0].downloadedBytes = 50;
    await act(async () => notify());
    expect(io.getLocalStatus).toHaveBeenCalledTimes(count);
    expect(current().cards.find(card => card.source === 'local')?.canSelect).toBe(true);
  });

  it('resource updates invalidate a previously ready service and reject stale probe results', async () => {
    let notify: () => void = () => {};
    vi.spyOn(getLocalModelsRuntime(), 'subscribe').mockImplementation(listener => {
      notify = listener;
      return () => {};
    });
    const snapshot: LocalModelsState = { prompted: true, models: [{ model: { runtime: { directory: 'local-tts', version: '1.13.8', requiredFiles: [], targets: [] }, id: 'local-kokoro', capability: 'tts', name: 'Kokoro', version: 'v1.1-zh-fp32', sizeBytes: 0, files: [] }, phase: 'ready', downloadedBytes: 0, runtimeReady: true }] };
    vi.spyOn(getLocalModelsRuntime(), 'getState').mockImplementation(() => snapshot);
    const { current, io } = await setup();
    expect(current().cards.find(card => card.source === 'local')?.canSelect).toBe(true);
    let finishOld: (value: { ready: boolean; resourceVersion: string }) => void = () => {};
    io.getLocalStatus.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
    snapshot.models[0].phase = 'missing';
    await act(async () => notify());
    expect(current().cards.find(card => card.source === 'local')?.canSelect).toBe(false);
    io.getLocalStatus.mockResolvedValueOnce({ ready: false, resourceVersion: 'v1.1-zh-fp32' });
    snapshot.models[0].phase = 'failed';
    await act(async () => notify());
    await act(async () => finishOld({ ready: true, resourceVersion: 'v1.1-zh-fp32' }));
    expect(current().cards.find(card => card.source === 'local')?.canSelect).toBe(false);
  });

  it('disables Local selection while its resource is being deleted even if the runtime probe is still ready', async () => {
    let notify: () => void = () => {};
    vi.spyOn(getLocalModelsRuntime(), 'subscribe').mockImplementation(listener => {
      notify = listener;
      return () => {};
    });
    const snapshot: LocalModelsState = { prompted: true, models: [{ model: { runtime: { directory: 'local-tts', version: '1.13.8', requiredFiles: [], targets: [] }, id: 'local-kokoro', capability: 'tts', name: 'Kokoro', version: 'v1.1-zh-fp32', sizeBytes: 100, files: [] }, phase: 'deleting', downloadedBytes: 100, runtimeReady: true }] };
    vi.spyOn(getLocalModelsRuntime(), 'getState').mockImplementation(() => snapshot);
    const { current } = await setup(true);
    const local = current().cards.find(card => card.source === 'local')!;
    expect(local.canSelect).toBe(false);
    await act(async () => current().onSelect(local.key));
    expect(useSettingsStore.getState().capabilitySelectionByDomain.tts).toBeUndefined();
    await act(async () => notify());
    expect(current().cards.find(card => card.source === 'local')?.canSelect).toBe(false);
  });

  it('unready Local cannot be selected and loading the panel does not create a selection', async () => {
    const { current } = await setup(false);
    const local = current().cards.find(card => card.source === 'local')!;
    expect(local).toBeDefined();
    expect(local.canSelect).toBe(false);
    await act(async () => current().onSelect(local.key));
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.tts
    ).toBeUndefined();
  });
});
