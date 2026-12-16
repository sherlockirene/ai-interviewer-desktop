import { describe, expect, it, vi } from 'vitest';

import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';
import type { OcrCapabilityRoute } from 'shared/ocr/capabilityRoute';
import type { OcrImageInput, OcrProvider } from 'shared/ocr/types';
import {
  createOcrProviderRegistry,
  executeOcrRecognition,
} from '../ocrExecution';

const route: OcrCapabilityRoute = Object.freeze({
  /** 中文：本测试验证 OCR 请求进入公共 ocr 能力域。 */
  domain: 'ocr',
  /** 中文：本次测试选择的本地 Tesseract Provider。 */
  providerId: 'local-tesseract',
  /** 中文：本地 OCR 不进入 BYOK 或 Server 计费。 */
  source: 'local',
  /** 中文：本地 Tesseract 当前没有模型选择。 */
  model: null,
  /** 中文：本次选择的稳定关联键。 */
  selectionKey: 'ocr:local-tesseract:local:',
  /** 中文：本次路由没有发生设置层降级。 */
  fallbackReason: null,
});

const image: OcrImageInput = {
  /** 中文：测试用的最小截图字节。 */
  image: new Uint8Array([1, 2, 3]),
  /** 中文：测试截图格式。 */
  format: 'image/png',
  /** 中文：测试截图宽度。 */
  width: 1,
  /** 中文：测试截图高度。 */
  height: 1,
  /** 中文：测试截图来源。 */
  source: 'region',
};

describe('OCR 公共能力执行', () => {
  it('新增 OCR Provider 只需追加注册描述和 Provider 实现', () => {
    const provider: OcrProvider = {
      recognize: vi.fn(),
    };
    const registry = createOcrProviderRegistry({
      providerRegistrations: [
        {
          /** 中文：新增 OCR Provider 的稳定能力标识。 */
          providerId: 'test-ocr',
          entry: {
            /** 中文：新增 OCR Provider 的领域实现。 */
            provider,
          },
        },
      ],
    });

    expect(registry.list()).toContain('test-ocr');
    expect(registry.resolve('test-ocr')).toBe(provider);
  });

  it('重复 OCR Provider 注册在装配阶段显式失败', () => {
    const provider: OcrProvider = {
      recognize: vi.fn(),
    };

    expect(() =>
      createOcrProviderRegistry({
        providerRegistrations: [
          {
            /** 中文：故意与内置 Provider 使用相同标识。 */
            providerId: 'local-tesseract',
            entry: {
              /** 中文：重复注册不能覆盖本地默认实现。 */
              provider,
            },
          },
          {
            /** 中文：第二个同 ID 注册项用于验证显式装配去重。 */
            providerId: 'local-tesseract',
            entry: {
              /** 中文：同 ID 的第二个 Provider 也不能覆盖首个注册项。 */
              provider,
            },
          },
        ],
      })
    ).toThrow('Duplicate OCR provider registration: local-tesseract');
  });

  it('通过公共生命周期执行 Provider，并返回统一传输结果', async () => {
    const provider: OcrProvider = {
      recognize: vi.fn().mockResolvedValue({
        blocks: [{ text: 'recognized' }],
      }),
    };
    const testRoute: OcrCapabilityRoute = {
      ...route,
      /** 中文：本测试用注册描述替代默认 Provider，验证 Registry 扩展入口。 */
      providerId: 'test-ocr',
      selectionKey: 'ocr:test-ocr:local:',
    };
    const lifecycleStates: string[] = [];
    const usageEvents: AiCapabilityUsageEvent[] = [];

    const result = await executeOcrRecognition(
      {
        /** 中文：设置层已经冻结的 OCR 路由。 */
        route: testRoute,
        /** 中文：本次 OCR 识别输入。 */
        input: image,
        /** 中文：公共生命周期使用的请求关联键。 */
        requestKey: 'ocr-request-1',
        /** 中文：同一会话内的请求作用域。 */
        scopeKey: 'interview-session-1',
      },
      {
        /** 中文：测试注入的 Provider 注册表，不读取设置 Store。 */
        registry: createOcrProviderRegistry({
          providerRegistrations: [
            {
              /** 中文：测试 Provider 的实现绑定。 */
              providerId: 'test-ocr',
              entry: {
                /** 中文：测试使用的 OCR Provider。 */
                provider,
              },
            },
          ],
        }),
        /** 中文：验证开始和终态都由公共执行核心发出。 */
        onLifecycleEvent: event => lifecycleStates.push(event.state),
        /** 中文：本地 OCR 无可靠 Provider 用量时交付明确 request=0。 */
        onUsageEvent: event => usageEvents.push(event),
      }
    );

    expect(provider.recognize).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      value: { text: 'recognized', blocks: [{ text: 'recognized' }] },
      providerId: 'test-ocr',
      source: 'local',
      requestKey: 'ocr-request-1',
      scopeKey: 'interview-session-1',
    });
    expect(lifecycleStates).toEqual(['started', 'succeeded']);
    expect(usageEvents).toEqual([
      expect.objectContaining({
        domain: 'ocr',
        operation: 'recognize_screenshot',
        providerId: 'test-ocr',
        source: 'local',
        phase: 'active',
        state: 'started',
        usageSource: 'zero',
        usage: { unit: 'request', quantity: 0 },
      }),
      expect.objectContaining({
        domain: 'ocr',
        operation: 'recognize_screenshot',
        providerId: 'test-ocr',
        source: 'local',
        phase: 'terminal',
        state: 'succeeded',
        usageSource: 'zero',
        usage: { unit: 'request', quantity: 0 },
      }),
    ]);
  });

  it('路由指定的 Provider 未注册时显式失败，不偷偷切换实现', async () => {
    await expect(
      executeOcrRecognition({
        /** 中文：使用一个未注册的 Provider 验证选择边界。 */
        route: {
          ...route,
          providerId: 'missing-ocr-provider',
        },
        /** 中文：本次识别输入。 */
        input: image,
        /** 中文：本次请求的公共关联键。 */
        requestKey: 'ocr-request-missing-provider',
      }, { registry: createOcrProviderRegistry({ providerRegistrations: [] }) })
    ).rejects.toMatchObject({ code: 'provider_not_configured' });
  });

  it('未实现的非本地 OCR 来源在公共执行前失败，不触发 Provider 或用量事件', async () => {
    const provider: OcrProvider = {
      recognize: vi.fn(),
    };
    const onLifecycleEvent = vi.fn();
    const onUsageEvent = vi.fn();
    const serverRoute: OcrCapabilityRoute = {
      ...route,
      /** 中文：当前 OCR 没有 Server 控制面和计费适配器。 */
      source: 'server',
      selectionKey: 'ocr:local-tesseract:server:',
    };

    await expect(
      executeOcrRecognition(
        {
          /** 中文：模拟被设置层错误声明的 Server OCR 路由。 */
          route: serverRoute,
          /** 中文：本次 OCR 识别输入。 */
          input: image,
          /** 中文：本次请求的公共关联键。 */
          requestKey: 'ocr-request-unsupported-source',
        },
        {
          /** 中文：即使 Registry 有实现，未支持来源也不能进入执行。 */
          registry: createOcrProviderRegistry({
            providerRegistrations: [
              {
                /** 中文：使用本地 Provider 标识验证来源边界优先级。 */
                providerId: 'local-tesseract',
                entry: {
                  /** 中文：该替身不应被调用。 */
                  provider,
                },
              },
            ],
          }),
          /** 中文：非法路由应在公共生命周期开始前被拦截。 */
          onLifecycleEvent,
          /** 中文：非法路由不应产生任何计费/用量事件。 */
          onUsageEvent,
        }
      )
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'ocr_source_not_supported',
    });

    expect(provider.recognize).not.toHaveBeenCalled();
    expect(onLifecycleEvent).not.toHaveBeenCalled();
    expect(onUsageEvent).not.toHaveBeenCalled();
  });

  it('Registry 解析异常时返回统一 OCR 配置错误', async () => {
    const registry = {
      /** 中文：测试替身所属的 OCR 能力域。 */
      domain: 'ocr' as const,
      /** 中文：测试替身没有注册任何可执行 Provider。 */
      list: () => [],
      /** 中文：测试替身始终拒绝未知 Provider。 */
      has: () => false,
      /** 中文：模拟 Registry 内部解析异常而非业务 Provider 错误。 */
      resolve: () => {
        throw new Error('registry_resolution_failed');
      },
    } as never;

    await expect(
      executeOcrRecognition(
        {
          /** 中文：使用已冻结但未能绑定实现的 OCR 路由。 */
          route: {
            ...route,
            providerId: 'registry-failure-provider',
          },
          /** 中文：本次识别仍提供最小截图输入。 */
          input: image,
          /** 中文：本次请求的公共关联键。 */
          requestKey: 'ocr-request-registry-failure',
        },
        { registry }
      )
    ).rejects.toMatchObject({
      /** 中文：Registry 装配失败必须使用公共 Provider 配置错误码。 */
      code: 'provider_not_configured',
      /** 中文：错误原因明确指向 OCR 运行时 Provider 未注册。 */
      reason: 'ocr_provider_not_registered',
    });
  });
});
