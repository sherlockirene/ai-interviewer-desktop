import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const aiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = resolve(aiRoot, '../../..');

const readAiSource = (relativePath: string): string =>
  readFileSync(resolve(aiRoot, relativePath), 'utf8');

const readSource = (relativePath: string): string =>
  readFileSync(resolve(sourceRoot, relativePath), 'utf8');

const legacyWaitName = ['executeAiTask', 'AndWait'].join('');
const legacyStreamName = ['startAiTask', 'Stream'].join('');
const legacyStreamTypePrefix = ['StartAiTask', 'Stream'].join('');
const legacyTaskWaitName = ['executeTask', 'AndWait'].join('');
const legacyTaskStreamName = ['startTask', 'Stream'].join('');
const legacyRunHandlerName = ['runTask', 'AndHandle'].join('');
const legacyRunName = 'runTask';
const legacyTimedStreamName = ['startTimedAiTask', 'Stream'].join('');

describe('AI runtime composition structure', () => {
  it('要求正式 AI API 由装配根注入两类 Provider Registry', () => {
    const source = readAiSource('aiAPI.ts');

    expect(source).toContain('providerRegistry: AiProviderRegistry;');
    expect(source).toContain(
      'embeddingProviderRegistry: EmbeddingProviderRegistry;'
    );
    expect(source).not.toContain('createAiProviderRegistry');
    expect(source).not.toContain('createEmbeddingProviderRegistry');
    expect(source).not.toContain('?? createAiProviderRegistry()');
    expect(source).not.toContain('?? createEmbeddingProviderRegistry()');
  });

  it('禁止生产代码依赖旧 Provider 工厂旁路', () => {
    const productionSources = [
      'aiAPI.ts',
      'aiValidationApi.ts',
      'request/aiTaskSelection.ts',
      'request/aiTaskProviderCall.ts',
      'request/aiTaskMeteredControlPlane.ts',
      'request/aiTaskFinalize.ts',
    ]
      .map(readAiSource)
      .join('\n');

    // 中文：选择阶段绑定 Registry，执行阶段只消费冻结能力，不再重新走工厂。
    expect(productionSources).not.toContain('aiProviderFactory');
    expect(productionSources).not.toContain('resolveRuntimeProvider(');
  });

  it('要求校验门面直接使用装配根 Registry，不依赖旧 Provider 工厂', () => {
    const source = readAiSource('aiValidationApi.ts');

    // 中文：校验只复用装配根的类型守卫，不能重新引入执行工厂旁路。
    expect(source).toContain('providerRegistry.isRuntimeProvider(providerId)');
    expect(source).not.toContain('aiProviderFactory');
  });

  it('LLM 运行时只暴露统一 Capability Registry，不保留旧 Map 工厂', () => {
    const source = readSource('src/preload/ai/core/providerRegistry.ts');

    // 中文：运行时 Registry 只能通过统一的 domain/list/has/resolve 外壳提供。
    expect(source).toContain('createAiCapabilityRegistry');
    expect(source).not.toContain('ProviderRegistryMap');
    expect(source).not.toContain('createProviderRegistry');
  });

  it('要求选择层只消费装配根注入的 Registry', () => {
    const source = readAiSource('request/aiTaskSelection.ts');

    expect(source).not.toContain('createAiProviderRegistry');
    expect(source).not.toContain('providerRegistry?:');
    expect(source).toContain('providerRegistry: AiProviderRegistry;');
  });

  it('所有内置能力由统一 ProviderPackage 组装，领域 Registry 不再创建默认项', () => {
    const embeddingRegistry = readAiSource(
      'request/embedding/embeddingProviderRegistry.ts'
    );
    const ocrRegistry = readSource('src/preload/ocr/ocrProviderRegistry.ts');
    const packages = readAiSource('aiCapabilityProviderPackages.ts');

    expect(packages).toContain('createBuiltinEmbeddingProviderRegistrations');
    expect(packages).toContain('createBuiltinSttRuntimeRegistrations');
    expect(packages).toContain('MainProcessOcrProvider');
    expect(packages).toContain('createBuiltinAiProviderRegistrations');
    expect(packages).not.toContain('resolveProviderRegistryItem');
    expect(embeddingRegistry).not.toContain(
      'createBuiltinEmbeddingProviderRegistrations'
    );
    expect(embeddingRegistry).not.toContain('createOllamaEmbeddingAdapter');
    expect(embeddingRegistry).not.toContain(
      'createOpenAiCompatibleEmbeddingAdapter'
    );
    expect(embeddingRegistry).not.toContain("['ollama',");
    expect(embeddingRegistry).not.toContain("['openai',");
    expect(embeddingRegistry).not.toContain("['aliyun',");

    expect(ocrRegistry).not.toContain('createBuiltinOcrProviderRegistrations');
    expect(ocrRegistry).not.toContain('MainProcessOcrProvider');
    expect(ocrRegistry).not.toContain("['local-tesseract', new TesseractOcrProvider()]");
  });

  it('要求统一文本 API 使用对称的等待与流式名称', () => {
    const source = readAiSource('aiRuntimeApi.ts');

    expect(source).toContain('executeAiTask:');
    expect(source).toContain('streamAiTask:');
    expect(source).not.toContain(legacyWaitName);
    expect(source).not.toContain(legacyStreamName);
  });

  it('禁止生产 transport 边界残留历史入口名称', () => {
    const sources = [
      'src/preload/ai/aiRuntimeApi.ts',
      'src/renderer/facade/domain/InterviewFacade.ts',
      'src/renderer/facade/preload/aiFacade.ts',
      'src/renderer/facade/preload/calls/preloadInterviewFacade.calls.ts',
      'src/renderer/application/flows/ai/aiTaskTransport.ts',
      'src/renderer/application/flows/ai/aiRequestExecution.ts',
      'src/renderer/application/flows/ai/executeAiTask.ts',
      'src/renderer/application/flows/ai/aiTaskStreamExecution.ts',
    ].map(readSource);
    const productionTransportSource = sources.join('\n');

    expect(productionTransportSource).not.toContain(legacyWaitName);
    expect(productionTransportSource).not.toContain(legacyStreamName);
    expect(productionTransportSource).not.toContain(legacyStreamTypePrefix);
    expect(productionTransportSource).toContain('StreamAiTaskWithDepsInput');
  });

  it('要求编排、交付和计时内部入口使用对称的执行与流式名称', () => {
    const orchestratorSource = readSource(
      'src/renderer/application/flows/ai/aiRequestExecution.ts'
    );
    const sources = [
      orchestratorSource,
      readSource('src/renderer/application/flows/ai/aiTaskDeliveryExecutor.ts'),
      readSource('src/renderer/application/flows/ai/aiTaskBusinessAdapter.ts'),
      readSource('src/renderer/application/flows/ai/aiTaskTransport.ts'),
    ];
    const productionExecutionSource = sources.join('\n');

    expect(orchestratorSource).toContain('public async executeWaitTask<');
    expect(orchestratorSource).toContain('public executeStreamTask<');
    expect(orchestratorSource).not.toContain('public async executeTask<');
    expect(orchestratorSource).not.toContain('public streamTask<');
    expect(productionExecutionSource).toContain(
      'public async executeWaitTask<'
    );
    expect(productionExecutionSource).toContain(
      'public async executeWaitTaskWithDelivery<'
    );
    expect(productionExecutionSource).toContain('public executeStreamTask<');
    expect(productionExecutionSource).toContain('startAiTransportStream');
    expect(productionExecutionSource).not.toContain(legacyTaskWaitName);
    expect(productionExecutionSource).not.toContain(legacyTaskStreamName);
    expect(productionExecutionSource).not.toContain(legacyRunHandlerName);
    expect(productionExecutionSource).not.toContain(legacyRunName);
    expect(productionExecutionSource).not.toContain(legacyTimedStreamName);
  });
});
