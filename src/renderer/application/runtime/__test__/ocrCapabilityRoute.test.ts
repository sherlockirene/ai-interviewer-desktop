import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import { describe, expect, it } from 'vitest';

import {
  resolveOcrCapabilityRoute as resolveOcrCapabilityRouteResult,
  type OcrCapabilitySettingsSnapshot,
} from '../factories/ocrCapabilityRoute';

const resolveOcrCapabilityRoute = (
  /** 中文：测试使用的 OCR 设置快照。 */
  settings: OcrCapabilitySettingsSnapshot
) => {
  const result = resolveOcrCapabilityRouteResult(settings);
  return result.status === 'available' ? result.route : null;
};

const createSettings = (
  /** 中文：覆盖当前 OCR 设置的最小路由快照。 */
  overrides: Partial<OcrCapabilitySettingsSnapshot> = {}
): OcrCapabilitySettingsSnapshot => ({
  localModels:{prompted:true,models:LOCAL_MODEL_CATALOG.map(model=>({model,phase:'ready' as const,downloadedBytes:model.sizeBytes,runtimeReady:true}))},
  capabilitySelection: {
    domain: 'ocr',
    bindingId: 'ocr:local-tesseract:ocr:local::',
  },
  capabilityBinding: {
    bindingId: 'ocr:local-tesseract:ocr:local::',
    domain: 'ocr',
    providerId: 'local-tesseract',
    serviceId: 'ocr',
    source: 'local',
    validation: 'valid',
  },
  /** 中文：默认测试运行时确实注册了本地 Tesseract Provider。 */
  runtimeAvailableProviders: ['local-tesseract'],
  ...overrides,
});

describe('OCR 能力路由设置边界', () => {
  it('用统一结果封装暴露 OCR 路由不可用原因', () => {
    const result = resolveOcrCapabilityRouteResult(createSettings());

    expect(result).toMatchObject({
      status: 'available',
      route: {
        domain: 'ocr',
        providerId: 'local-tesseract',
      },
    });
  });

  it('把设置页选择的本地 Tesseract 映射为 local 路由', () => {
    expect(resolveOcrCapabilityRoute(createSettings())).toEqual({
      domain: 'ocr',
      providerId: 'local-tesseract',
      source: 'local',
      model: null,
      selectionKey: 'ocr:local-tesseract:local:',
      fallbackReason: null,
    });
  });

  it('正式 Selection 有效时不依赖旧 OCR 投影字段', () => {
    const binding = {
      bindingId: 'ocr:local-tesseract:ocr:local::',
      domain: 'ocr' as const,
      providerId: 'local-tesseract',
      serviceId: 'ocr',
      source: 'local' as const,
      validation: 'valid' as const,
    };

    const result = resolveOcrCapabilityRouteResult({
      ...createSettings({
        capabilitySelection: {
          domain: 'ocr',
          bindingId: binding.bindingId,
        },
        capabilityBinding: binding,
        runtimeAvailableProviders: ['local-tesseract'],
      }),
    });

    expect(result).toEqual({
      status: 'available',
      route: {
        domain: 'ocr',
        providerId: 'local-tesseract',
        source: 'local',
        model: null,
        selectionKey: 'ocr:local-tesseract:local:',
        fallbackReason: null,
      },
    });
  });

  it('Provider 健康状态无效时不产生可执行路由', () => {
    expect(
      resolveOcrCapabilityRoute(
        createSettings({
          capabilityBinding: {
            ...createSettings().capabilityBinding!,
            validation: 'invalid',
          },
        })
      )
    ).toBeNull();
  });

  it('没有选择 Provider 时不替执行层偷偷选择实现', () => {
    expect(
      resolveOcrCapabilityRoute(
        createSettings({ capabilitySelection: null, capabilityBinding: null })
      )
    ).toBeNull();
  });

  it('当前未接入云端 OCR 时拒绝 Server 路由并返回可识别原因', () => {
    const result = resolveOcrCapabilityRouteResult(
      createSettings({
        capabilitySelection: {
          domain: 'ocr',
          bindingId: 'ocr:cloud-ocr:ocr:server::ocr-v1',
          modelId: 'ocr-v1',
        },
        capabilityBinding: {
          bindingId: 'ocr:cloud-ocr:ocr:server::ocr-v1',
          domain: 'ocr',
          providerId: 'cloud-ocr',
          serviceId: 'ocr',
          source: 'server',
          modelId: 'ocr-v1',
          validation: 'valid',
        },
        availableProviders: ['cloud-ocr'],
        /** 中文：模拟设置目录误声明了尚未完成控制面的云端 Provider。 */
        runtimeAvailableProviders: ['cloud-ocr'],
      })
    );

    expect(result).toEqual({
      status: 'unavailable',
      error: {
        code: 'provider_not_configured',
        reason: 'ocr_source_not_supported',
      },
    });
  });

  it('设置已选 Provider 不在可用集时不创建执行路由', () => {
    expect(
      resolveOcrCapabilityRoute(
        createSettings({
          // 中文：正式选择仍是本地 OCR，但可用目录已不包含它。
          availableProviders: ['cloud-ocr'],
        })
      )
    ).toBeNull();
  });

  it('运行时没有对应 Adapter 时不创建 OCR 执行路由', () => {
    expect(
      resolveOcrCapabilityRoute(
        createSettings({
          runtimeAvailableProviders: [],
        })
      )
    ).toBeNull();
  });

  it('运行时能力快照缺失时不创建 OCR 执行路由', () => {
    expect(
      resolveOcrCapabilityRoute(
        createSettings({
          /** 中文：模拟 preload 能力目录未注入到 Renderer 的异常边界。 */
          runtimeAvailableProviders: undefined as never,
        })
      )
    ).toBeNull();
  });
});

it('rejects missing or mismatched OCR resources even when the adapter exists',()=>{
 const missing=createSettings({localModels:{prompted:true,models:[]}});
 expect(resolveOcrCapabilityRoute(missing)).toBeNull();
 const ready=createSettings();
 const models=ready.localModels!.models.map(item=>({...item,runtimeReady:false}));
 expect(resolveOcrCapabilityRoute(createSettings({localModels:{prompted:true,models}}))).toBeNull();
});
