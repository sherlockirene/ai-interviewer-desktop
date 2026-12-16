import { describe, expect, it } from 'vitest';

import {
  freezeAiCapabilityRoute,
  type AiCapabilityRoute,
} from 'shared/ai/capabilityRoute';

/** 中文：四个能力域共用的设置选择结果样例；业务字段不进入公共 Route。 */
const CAPABILITY_ROUTE_CASES: ReadonlyArray<{
  /** 中文：用于说明本条路由属于哪个能力域。 */
  name: string;
  /** 中文：设置边界交给执行边界的冻结路由。 */
  route: AiCapabilityRoute;
}> = [
  {
    name: 'LLM',
    route: {
      domain: 'ai',
      providerId: 'ollama',
      source: 'byok',
      model: 'llama3.1',
      selectionKey: 'ai:ollama:byok:llama3.1',
      fallbackReason: null,
    },
  },
  {
    name: 'Embedding',
    route: {
      domain: 'embedding',
      providerId: 'ollama',
      source: 'byok',
      model: 'embeddinggemma',
      selectionKey: 'embedding:ollama:byok:embeddinggemma',
      fallbackReason: null,
    },
  },
  {
    name: 'STT',
    route: {
      domain: 'stt',
      providerId: 'macos',
      source: 'local',
      model: null,
      selectionKey: 'stt:macos:local:',
      fallbackReason: null,
    },
  },
  {
    name: 'OCR',
    route: {
      domain: 'ocr',
      providerId: 'local-tesseract',
      source: 'local',
      model: null,
      selectionKey: 'ocr:local-tesseract:local:',
      fallbackReason: null,
    },
  },
];

describe('AI 能力选择与执行边界', () => {
  it.each(CAPABILITY_ROUTE_CASES)(
    '$name 只把冻结 Route 交给公共执行层',
    ({ route }) => {
      /** 中文：复制冻结后的 Route，避免执行期间回读或改写设置对象。 */
      const frozenRoute = freezeAiCapabilityRoute(route);

      expect(frozenRoute).not.toBe(route);
      expect(frozenRoute).toEqual(route);
      expect(Object.isFrozen(frozenRoute)).toBe(true);
    }
  );

  it('Route 的来源是单一不可变值，不携带 Provider 或业务选择旁路', () => {
    const route = freezeAiCapabilityRoute(CAPABILITY_ROUTE_CASES[0].route);

    /** 中文：公共 Route 只保留最终 source，不允许存在 requested/effective 双决策字段。 */
    expect(route).toHaveProperty('source');
    expect(route).not.toHaveProperty('providerSourceRequested');
    expect(route).not.toHaveProperty('providerSourceEffective');
    expect(route).not.toHaveProperty('useServerControlPlane');
  });
});
