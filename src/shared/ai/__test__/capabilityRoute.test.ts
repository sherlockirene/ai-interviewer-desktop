import { describe, expect, it } from 'vitest';

import {
  createAiCapabilityRouteResolution,
  freezeAiCapabilityRoute,
  type AiCapabilityRouteResolution,
  type AiCapabilityRoute,
} from '../capabilityRoute';

type TestCapabilityRoute = AiCapabilityRoute & {
  /** 中文：模拟能力路由中由领域携带的嵌套配置。 */
  providerConfig: {
    /** 中文：模拟 Provider 配置中的嵌套请求参数。 */
    request: {
      /** 中文：模拟协议请求路径。 */
      path: string;
    };
  };
};

describe('AI 能力路由冻结契约', () => {
  it('使用统一结果封装表达路由可用和不可用', () => {
    const route: AiCapabilityRoute = {
      domain: 'ocr',
      providerId: 'local-tesseract',
      source: 'local',
      model: null,
      selectionKey: 'ocr:local-tesseract:local:',
      fallbackReason: null,
    };

    const available: AiCapabilityRouteResolution =
      createAiCapabilityRouteResolution(route, {
        code: 'provider_not_configured',
      });
    const unavailable = createAiCapabilityRouteResolution(null, {
      code: 'provider_not_configured',
    });

    expect(available).toEqual({ status: 'available', route });
    expect(unavailable).toEqual({
      status: 'unavailable',
      error: { code: 'provider_not_configured' },
    });
  });

  it('复制并深度冻结路由，避免设置对象在请求期间改写路由', () => {
    const input: TestCapabilityRoute = {
      domain: 'stt',
      providerId: 'test-provider',
      source: 'byok',
      model: 'test-model',
      selectionKey: 'stt:test-provider:byok:test-model',
      fallbackReason: null,
      providerConfig: {
        request: {
          path: '/transcribe',
        },
      },
    };

    const route = freezeAiCapabilityRoute(input);

    expect(route).not.toBe(input);
    expect(route).toEqual(input);
    expect(Object.isFrozen(route)).toBe(true);
    expect(Object.isFrozen(route.providerConfig)).toBe(true);
    expect(Object.isFrozen(route.providerConfig.request)).toBe(true);

    input.providerConfig.request.path = '/changed';

    expect(route.providerConfig.request.path).toBe('/transcribe');
  });
});
