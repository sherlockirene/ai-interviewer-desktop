// @vitest-environment jsdom
/** 中文：首启只发消息通知，主路由常驻；用户主动操作才打开模型选择器。 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import type { LocalModelsState } from 'shared/localModels/types';
import { createLocalModelsClient } from 'renderer/application/domain/localModels/localModelsClient';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { LocalModelsPresentationContext } from '../LocalModelsPresentationContext';

const fixture = vi.hoisted(() => ({
  runtime: null as unknown,
  action: vi.fn(),
  dismiss: vi.fn(),
  notify: vi.fn(() => ({ id: 'first-run-notice' })),
  dismissNotice: vi.fn(),
}));
const ocrFixture = vi.hoisted(() => ({ state: 'available' as 'available' | 'unavailable' | 'checking' }));
vi.mock('../useOcrAvailability', () => ({ useOcrAvailability: () => ocrFixture.state }));

vi.mock('renderer/application/runtime/bootstrap/localModelsRuntime', () => ({
  getLocalModelsRuntime: () => fixture.runtime,
}));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => ({
    center: {
      notify: fixture.notify,
      dismiss: vi.fn(),
      dismissByDedupeKey: fixture.dismissNotice,
    },
  }),
}));

import { LocalModelsShell } from '../LocalModelsShell.container';

let currentState: LocalModelsState;
let publishState: ((state: LocalModelsState) => void) | undefined;

function OpenModelPicker() {
  const presentation = useContext(LocalModelsPresentationContext) as
    | { onOpenPrompt?: () => void }
    | null;
  return (
    <button type="button" onClick={() => presentation?.onOpenPrompt?.()}>
      Open model picker
    </button>
  );
}

function DeleteLocalModel() {
  const presentation = useContext(LocalModelsPresentationContext);
  return (
    <button
      type="button"
      onClick={() => presentation?.onAction?.('local-kokoro', 'delete')}
    >
      Delete Kokoro
    </button>
  );
}

beforeEach(() => {
  ocrFixture.state = 'available';
  publishState = undefined;
  currentState = {
    prompted: false,
    models: LOCAL_MODEL_CATALOG.map(model => ({
      model,
      phase: 'missing',
      downloadedBytes: 0,
    })),
  };
  fixture.action = vi.fn();
  fixture.dismiss = vi.fn(async () => {
    currentState = { ...currentState, prompted: true };
  });
  fixture.notify.mockClear();
  fixture.dismissNotice.mockClear();
  fixture.runtime = createLocalModelsClient({
    getState: async () => currentState,
    subscribe: listener => {
      publishState = listener;
      return () => {
        publishState = undefined;
      };
    },
    action: fixture.action,
    dismissPrompt: fixture.dismiss,
  });
});

afterEach(() => {
  cleanup();
  useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
});

describe('LocalModelsShell 首启引导', () => {
  it('OCR 不可用时发送可跳转设置的通知，恢复后关闭通知', () => {
    ocrFixture.state = 'unavailable';
    const view = render(<LocalModelsShell><span>content</span></LocalModelsShell>);
    expect(fixture.notify).toHaveBeenCalledWith(expect.objectContaining({ capabilityContext: expect.objectContaining({ domain: 'ocr' }), action: expect.objectContaining({ settingsTarget: { section: 'provider', domain: 'ocr' } }) }));
    ocrFixture.state = 'available';
    view.rerender(<LocalModelsShell><span>content</span></LocalModelsShell>);
    expect(fixture.dismissNotice).toHaveBeenCalledWith('product:provider_not_configured:ocr:provider_not_configured');
  });
  it('删除已选中的本地模型后清空正式能力选择', async () => {
    const binding = createCapabilityBinding({
      domain: 'tts',
      providerId: 'local-kokoro',
      serviceId: 'kokoro-v1_1',
      source: 'local',
      modelId: 'kokoro-v1_1',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);
    currentState = {
      prompted: true,
      models: [
        {
          model: LOCAL_MODEL_CATALOG[0]!,
          phase: 'ready',
          downloadedBytes: LOCAL_MODEL_CATALOG[0]!.sizeBytes,
        },
      ],
    };
    fixture.action.mockImplementation(async (id, action) => {
      if (id === 'local-kokoro' && action === 'delete') {
        currentState = {
          ...currentState,
          models: currentState.models.map(item =>
            item.model.id === id
              ? { ...item, phase: 'missing', downloadedBytes: 0 }
              : item
          ),
        };
      }
    });

    render(
      <LocalModelsShell>
        <DeleteLocalModel />
      </LocalModelsShell>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Kokoro' }));

    await waitFor(() =>
      expect(
        useSettingsStore.getState().capabilitySelectionByDomain.tts
      ).toBeUndefined()
    );
    expect(fixture.action).toHaveBeenCalledWith('local-kokoro', 'delete');
  });

  it('删除失败但资源已部分移除时清空失效的正式能力选择', async () => {
    const binding = createCapabilityBinding({
      domain: 'tts',
      providerId: 'local-kokoro',
      serviceId: 'kokoro-v1_1',
      source: 'local',
      modelId: 'kokoro-v1_1',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);
    currentState = {
      prompted: true,
      models: [
        {
          model: LOCAL_MODEL_CATALOG[0]!,
          phase: 'ready',
          downloadedBytes: LOCAL_MODEL_CATALOG[0]!.sizeBytes,
        },
      ],
    };
    fixture.action.mockImplementationOnce(async (_id, action) => {
      if (action !== 'delete') return;
      currentState = {
        ...currentState,
        models: currentState.models.map(item =>
          item.model.id === 'local-kokoro'
            ? { ...item, phase: 'missing', downloadedBytes: 0 }
            : item
        ),
      };
      publishState?.(currentState);
      throw new Error('resource removal partially failed');
    });

    render(
      <LocalModelsShell>
        <DeleteLocalModel />
      </LocalModelsShell>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Kokoro' }));

    await waitFor(() =>
      expect(
        useSettingsStore.getState().capabilitySelectionByDomain.tts
      ).toBeUndefined()
    );
    expect(fixture.notify).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'local_model_delete_failed' })
    );
  });

  it('保留主界面并把首次提示交给现有通知中心，不自动打开模态框', async () => {
    render(
      <LocalModelsShell>
        <main>route-ready</main>
      </LocalModelsShell>
    );

    expect(await screen.findByText('route-ready')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() =>
      expect(fixture.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'info',
          code: 'local_models_first_run',
          action: expect.objectContaining({ id: 'open_local_models' }),
        })
      )
    );
  });

  it('收到通知动作后才打开模型选择器并收起首启通知', async () => {
    render(
      <LocalModelsShell>
        <OpenModelPicker />
      </LocalModelsShell>
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Open model picker' }));
    await screen.findByRole('dialog');
    expect(fixture.dismissNotice).toHaveBeenCalledWith('local-models-first-run');
  });

  it('首启按功能分组选择，截图识字默认 PP-OCR 且可切换 Tesseract', async () => {
    render(
      <LocalModelsShell>
        <OpenModelPicker />
      </LocalModelsShell>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Open model picker' }));
    await screen.findByRole('dialog');

    expect(fixture.action).not.toHaveBeenCalled();
    const choices = screen.getAllByRole('checkbox');
    expect(choices).toHaveLength(3);
    expect(choices.every(choice => !(choice as HTMLInputElement).checked)).toBe(true);
    const ocrChoice = screen.getByRole('checkbox', {
      name: /截图识字|Screenshot text recognition/,
    });
    fireEvent.click(ocrChoice);

    const ocrModel = screen.getByRole('combobox', {
      name: /截图识字模型|Screenshot text recognition model/,
    });
    expect((ocrModel as HTMLSelectElement).value).toBe('local-ppocr');
    expect(ocrModel.querySelectorAll('option')).toHaveLength(2);
    fireEvent.change(ocrModel, { target: { value: 'local-tesseract' } });
    fireEvent.click(screen.getByRole('button', { name: /下载所选模型|Download selected models/ }));

    await waitFor(() =>
      expect(fixture.action).toHaveBeenCalledWith('local-tesseract', 'download')
    );
    expect(fixture.action).toHaveBeenCalledTimes(1);
    expect(fixture.dismiss).toHaveBeenCalledOnce();
  });

  it('下载请求失败时保留选择器，允许用户重试', async () => {
    fixture.action.mockRejectedValueOnce(new Error('network unavailable'));
    render(
      <LocalModelsShell>
        <OpenModelPicker />
      </LocalModelsShell>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Open model picker' }));
    await screen.findByRole('dialog');
    fireEvent.click(
      screen.getByRole('checkbox', { name: /题目朗读|Read questions aloud/ })
    );
    fireEvent.click(screen.getByRole('button', { name: /下载所选模型|Download selected models/ }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(fixture.dismiss).not.toHaveBeenCalled();
  });

  it('关闭选择器后持久化跳过，重新挂载时不再发送首启提示', async () => {
    const view = render(
      <LocalModelsShell>
        <OpenModelPicker />
      </LocalModelsShell>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Open model picker' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getAllByRole('button', { name: /暂不下载|Not now/ }).at(-1)!);
    await waitFor(() => expect(fixture.dismiss).toHaveBeenCalledOnce());
    view.unmount();

    fixture.notify.mockClear();
    await act(async () => {
      render(
        <LocalModelsShell>
          <OpenModelPicker />
        </LocalModelsShell>
      );
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fixture.notify).not.toHaveBeenCalled();
  });

  it('将共享下载快照传给状态栏内联指示，不渲染固定全宽栏', async () => {
    currentState = {
      prompted: true,
      models: [
        {
          model: LOCAL_MODEL_CATALOG[0]!,
          phase: 'downloading',
          downloadedBytes: 150000000,
        },
      ],
    };
    const [{ LocalModelDownloadStatus }, { StatusBar }] = await Promise.all([
      import('../LocalModelDownloadStatus.container'),
      import('renderer/shared/ui/StatusBar/StatusBar'),
    ]);
    render(
      <LocalModelsShell>
        <StatusBar
          micState="idle"
          sttState="idle"
          longTermMemoryState="on"
          afterLongTermMemoryStatus={<LocalModelDownloadStatus />}
        />
      </LocalModelsShell>
    );

    const indicator = await screen.findByTestId('local-model-download-indicator');
    const longTermMemoryStatus = screen.getByText('Long-term memory available');
    expect(
      longTermMemoryStatus.compareDocumentPosition(indicator) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.queryByTestId('local-model-download-full-width')).toBeNull();
  });

  it('不在首启提示中推荐当前平台没有运行库的模型', async () => {
    currentState = {
      prompted: false,
      models: [
        {
          model: LOCAL_MODEL_CATALOG[3]!,
          phase: 'missing',
          downloadedBytes: 0,
          runtimeReady: false,
        },
      ],
    };
    render(
      <LocalModelsShell>
        <main>route-ready</main>
      </LocalModelsShell>
    );

    await waitFor(() => expect(fixture.dismiss).toHaveBeenCalled());
    expect(screen.getByText('route-ready')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fixture.notify).not.toHaveBeenCalled();
  });
});
