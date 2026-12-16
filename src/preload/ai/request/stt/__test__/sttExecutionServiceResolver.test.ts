import { describe, expect, it, vi } from 'vitest';
import type { SttExecutionRouteReference } from '../sttExecutionServiceResolver';
import {
  resolveSttExecutionService,
} from '../sttExecutionServiceResolver';
import type {
  SttServiceDefinition,
  SttServiceResolver,
} from '../sttProviderRegistry';

const service = {
  providerId: 'macos',
  serviceId: 'macos-native',
  executionKind: 'local_session',
  supportedSources: ['local'],
  serverBillingKind: null,
  capability: {
    serviceId: 'macos-native',
    executionKind: 'local_session',
    supportedSources: ['local'],
    serverBillingKind: null,
    supportedModes: ['continuous_stream'],
    runtimeBinding: 'required',
    textNormalization: 'cumulative',
  },
} as unknown as SttServiceDefinition;

const route: SttExecutionRouteReference = {
  providerId: 'MACOS',
  serviceId: 'macos-native',
  source: 'local',
  executionKind: 'local_session',
};

describe('sttExecutionServiceResolver', () => {
  it('按冻结 Route 解析 Provider Service，并归一化 Provider 标识', () => {
    const resolve = vi.fn(() => service);
    const registry: SttServiceResolver = { resolve };

    expect(resolveSttExecutionService(route, registry)).toBe(service);
    expect(resolve).toHaveBeenCalledWith({
      providerId: 'macos',
      serviceId: 'macos-native',
    });
  });

  it('来源不受支持时在 Service 边界失败', () => {
    const registry: SttServiceResolver = {
      resolve: () => service,
    };

    let thrown: unknown;
    try {
      resolveSttExecutionService({ ...route, source: 'server' }, registry);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({
      code: 'provider_not_configured',
      reason: 'stt_execution_source_unsupported',
    });
  });
});
