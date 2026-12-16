import {LOCAL_MODEL_CATALOG} from 'shared/localModels/catalog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createOcrRuntime } from '../bootstrap/ocrRuntime';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

/** 中文：业务运行时测试显式提供已部署资源，不能用注册 Adapter 代替原生就绪。 */
vi.mock('renderer/application/runtime/bootstrap/localModelsRuntime',()=>({getLocalModelsRuntime:()=>({getState:()=>({prompted:true,models:LOCAL_MODEL_CATALOG.filter(model=>model.capability==='ocr').map(model=>({model,phase:'ready',downloadedBytes:model.sizeBytes,runtimeReady:true}))})})}));

/** 中文：冻结测试中选定的本地 OCR 能力，运行时只读正式 Selection/Binding。 */
const selectLocalOcr = (): void => {
  const binding = createCapabilityBinding({
    domain: 'ocr',
    providerId: 'local-tesseract',
    serviceId: 'ocr',
    source: 'local',
    validation: 'valid',
  });
  useSettingsStore.setState(state => ({
    capabilityBindingsById: {
      ...state.capabilityBindingsById,
      [binding.bindingId]: binding,
    },
    capabilitySelectionByDomain: {
      ...state.capabilitySelectionByDomain,
      ocr: { domain: 'ocr', bindingId: binding.bindingId },
    },
  }));
};

describe('OCR 运行时', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      App: {
        capabilities: {
          /** 中文：模拟 preload 注册的本地 OCR Provider。 */
          getSnapshot: () => ({
            providersByDomain: {
              ai: [],
              embedding: [],
              ocr: ['local-tesseract'],
            },
            sttServiceKeys: [],
          }),
        },
      },
    });
  });

  afterEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    vi.unstubAllGlobals();
  });

  it('只使用设置页选定的 OCR 路由执行识别', async () => {
    const recognize = vi.fn().mockResolvedValue({ text: 'runtime text' });
    selectLocalOcr();

    const runtime = createOcrRuntime({
      recognizeScreenshot: recognize,
    });

    await expect(
      runtime.recognizeScreenshot({
        image: new Uint8Array([1]),
        format: 'image/png',
        width: 1,
        height: 1,
        source: 'region',
      })
    ).resolves.toMatchObject({ text: 'runtime text' });
    expect(recognize).toHaveBeenCalledOnce();
    expect(recognize).toHaveBeenCalledWith(
      expect.objectContaining({
        route: expect.objectContaining({
          domain: 'ocr',
          providerId: 'local-tesseract',
          source: 'local',
        }),
      })
    );
  });

  it('设置没有可执行 OCR Provider 时返回明确配置错误', async () => {
    useSettingsStore.setState({
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ocr: undefined,
      },
    });

    const notificationCenter = new NotificationCenter();
    await expect(
      createOcrRuntime({
        recognizeScreenshot: vi.fn(),
        notificationCenter,
      }).recognizeScreenshot({
        image: new Uint8Array([1]),
        format: 'image/png',
        width: 1,
        height: 1,
        source: 'region',
      })
    ).rejects.toMatchObject({ code: 'provider_not_configured' });
    expect(notificationCenter.getState().messages[0]).toMatchObject({
      capabilityContext: { domain: 'ocr' },
      messageTranslation: { key: 'ocr.providerNotConfigured' },
      action: {
        id: 'open_settings',
        settingsTarget: { section: 'provider', domain: 'ocr' },
      },
    });
    expect(notificationCenter.getState().messages[0]?.message).toContain(
      'downloaded and deployed'
    );
  });

  it('routes a transient OCR provider error through shared retry guidance', async () => {
    selectLocalOcr();
    const notificationCenter = new NotificationCenter();
    const recognize = vi
      .fn()
      .mockRejectedValue(
        Object.assign(new Error('temporary network timeout'), {
          code: 'timeout',
        })
      );

    await expect(
      createOcrRuntime({
        recognizeScreenshot: recognize,
        notificationCenter,
      }).recognizeScreenshot({
        image: new Uint8Array([1]),
        format: 'image/png',
        width: 1,
        height: 1,
        source: 'region',
      })
    ).rejects.toMatchObject({ code: 'timeout' });

    expect(notificationCenter.getState().messages[0]).toMatchObject({
      capabilityContext: {
        domain: 'ocr',
        providerId: 'local-tesseract',
        source: 'local',
      },
    });
    expect(notificationCenter.getState().messages[0]?.action?.id).not.toBe(
      'open_settings'
    );
  });

  it('未知识别错误记录为 OCR 失败，并只生成一条安全历史', async () => {
    selectLocalOcr();
    const notificationCenter = new NotificationCenter();
    const error = new Error('private OCR provider diagnostic');
    const runtime = createOcrRuntime({
      recognizeScreenshot: vi.fn().mockRejectedValue(error),
      notificationCenter,
    });

    await expect(
      runtime.recognizeScreenshot({
        image: new Uint8Array([1]),
        format: 'image/png',
        width: 1,
        height: 1,
        source: 'region',
      })
    ).rejects.toBe(error);

    const { messages, history } = notificationCenter.getState();
    expect(messages).toHaveLength(1);
    expect(history).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      reason: 'ocr_recognition_failed',
      messageTranslation: { key: 'ocr.recognitionFailed' },
      capabilityContext: { domain: 'ocr', providerId: 'local-tesseract' },
    });
    expect(JSON.stringify(history)).not.toContain(error.message);
  });
});
