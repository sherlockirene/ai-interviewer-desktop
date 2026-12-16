import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = join(__dirname, '../../../../..');

const readSource = (relativePath: string): string =>
  readFileSync(join(repoRoot, relativePath), 'utf8');

describe('AI 能力路由结构守卫', () => {
  it('各能力 Provider 注册都复用同一个 providerId + entry 外壳', () => {
    const registrySource = readSource(
      'src/preload/ai/core/capabilityProviderRegistry.ts'
    );
    expect(registrySource).toContain(
      'export type AiCapabilityProviderRegistration'
    );

    const registrationSources = [
      'src/preload/ai/core/providerRegistry.ts',
      'src/preload/ai/request/embedding/embeddingProviderRegistry.ts',
      'src/preload/ai/request/stt/sttProviderRegistry.ts',
      'src/preload/ocr/ocrProviderRegistry.ts',
    ];
    for (const file of registrationSources) {
      expect(readSource(file), file).toContain(
        'AiCapabilityProviderRegistration'
      );
    }
  });

  it('所有能力路由都复用同一个公共路由契约', () => {
    const routePath = 'src/shared/ai/capabilityRoute.ts';
    expect(existsSync(join(repoRoot, routePath))).toBe(true);

    const sharedRoute = readSource(routePath);
    expect(sharedRoute).toContain('export type AiCapabilityRoute');
    expect(sharedRoute).toContain('export type AiCapabilitySource');
    expect(sharedRoute).toContain('domain: AiCapabilityDomain');
    expect(sharedRoute).toContain('providerId: string');
    expect(sharedRoute).toContain('selectionKey: string');

    const routeConsumers = [
      'src/preload/ai/request/aiTaskExecutionRoute.ts',
      'src/renderer/application/runtime/factories/embeddingCapabilityRoute.ts',
      'src/preload/ai/request/stt/sttExecutionTypes.ts',
    ];
    for (const file of routeConsumers) {
      expect(readSource(file)).toMatch(/CapabilityRoute/);
    }
  });

  it('所有领域路由解析器都使用同一个冻结快照实现', () => {
    const routeResolvers = [
      'src/preload/ai/request/aiTaskSelection.ts',
      'src/renderer/application/runtime/factories/sttCapabilityRoute.ts',
      'src/renderer/application/runtime/factories/embeddingCapabilityRoute.ts',
      'src/renderer/application/runtime/factories/ocrCapabilityRoute.ts',
    ];

    for (const file of routeResolvers) {
      expect(readSource(file)).toContain('freezeAiCapabilityRoute');
    }
  });

  it('Embedding 路由解析独立于 Store、Preload 桥接和 Provider 工厂', () => {
    const routePath =
      'src/renderer/application/runtime/factories/embeddingCapabilityRoute.ts';
    const route = readSource(routePath);
    const factory = readSource(
      'src/renderer/application/runtime/factories/createEmbeddingProvider.ts'
    );

    expect(route).toContain('resolveEmbeddingExecutionRoute');
    expect(route).toContain('freezeAiCapabilityRoute');
    expect(route).not.toContain('useSettingsStore');
    expect(route).not.toMatch(/\bwindow\s*(?:\.|\?\.|\[)/);
    expect(factory).toContain("from './embeddingCapabilityRoute'");
    expect(factory).not.toContain('export const resolveEmbeddingExecutionRoute');
  });

  it('LLM 选择边界只在最终交付时深拷贝冻结一次 Route', () => {
    const selection = readSource('src/preload/ai/request/aiTaskSelection.ts');

    // 中文：公共冻结器是唯一 Route 深拷贝入口，选择对象不再重复复制同一快照。
    expect(selection).toContain(
      'route: freezeAiCapabilityRoute(selection.route)'
    );
    expect(selection).not.toContain(
      'cloneAndFreezeRouteData(selection.route)'
    );
  });

  it('STT 解析器对已解析 Service 的来源兼容性只判断一次', () => {
    const sttRoute = readSource(
      'src/renderer/application/runtime/factories/sttCapabilityRoute.ts'
    );

    // 中文：相同条件不得在 try 分支和异常处理后重复校验。
    expect(sttRoute.match(/service\.supportedSources\.includes\(source\)/g))
      .toHaveLength(1);
  });

  it('STT Facade 只消费调用方传入的路由，不持有设置选择器', () => {
    const facade = readSource('src/renderer/facade/preload/sttFacade.ts');
    const runtimeHelpers = readSource(
      'src/renderer/application/runtime/factories/runtimeHelpers.ts'
    );
    const composeFacade = readSource(
      'src/renderer/facade/preload/composeFacade.ts'
    );

    expect(facade).not.toContain('useSettingsStore');
    expect(facade).not.toContain('getSelectedSttRoute');
    expect(facade).not.toContain('getSelectedSttProvider');
    expect(composeFacade).not.toContain('getSelectedSttProvider');
    expect(composeFacade).not.toContain('getSelectedSttRoute');
    expect(runtimeHelpers).toContain('getSelectedSttRouteSnapshot');
    expect(runtimeHelpers).not.toContain('getSelectedSttProviderSnapshot');

    const sttFlow = readSource(
      'src/renderer/application/flows/stt/sttEventHandlers.ts'
    );
    expect(sttFlow).not.toContain('sttFacade.startListening(');
  });

  it('STT Batch 调度层不直接持有云端计费生命周期', () => {
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );

    expect(batchClient).not.toContain('controlPlane/lifecycle');
    expect(batchClient).toContain('resolveSttExecutionService');
    expect(batchClient).toContain('service.serverExecutionFactory');
    expect(batchClient).toContain('executeSttTranscription');
    expect(batchClient).not.toContain('createTencentServerBatchClient');
  });

  it('STT Batch 工厂不直接构造具体 Provider', () => {
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );
    const runtimeRegistrations = readSource(
      'src/preload/ai/request/stt/sttProviderRuntimeRegistrations.ts'
    );

    expect(batchClient).not.toContain('new OpenAiSttProvider');
    expect(batchClient).not.toContain('new TencentAsrSentenceProvider');
    expect(batchClient).not.toContain('createOpenAiSttAdapter()');
    expect(batchClient).not.toContain('createTencentSttAdapter()');
    expect(runtimeRegistrations).toContain('createOpenAiSttAdapter()');
    expect(runtimeRegistrations).toContain('createTencentSttAdapter()');
  });
});
