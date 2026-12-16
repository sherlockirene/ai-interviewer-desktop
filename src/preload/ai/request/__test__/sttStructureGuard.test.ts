import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = join(__dirname, '../../../../..');

const readSource = (relativePath: string): string =>
  readFileSync(join(repoRoot, relativePath), 'utf8');

const sourceExists = (relativePath: string): boolean =>
  existsSync(join(repoRoot, relativePath));

const collectProductionTypeScriptFiles = (relativeDir: string): string[] => {
  const absoluteDir = join(repoRoot, relativeDir);

  return readdirSync(absoluteDir).flatMap(entry => {
    if (entry === '__test__') {
      return [];
    }

    const relativePath = join(relativeDir, entry);
    const absolutePath = join(repoRoot, relativePath);

    if (statSync(absolutePath).isDirectory()) {
      return collectProductionTypeScriptFiles(relativePath);
    }

    return /\.(ts|tsx)$/.test(entry) ? [relativePath] : [];
  });
};

describe('STT Provider 装配结构守卫', () => {
  it('Main 和 Preload 生产代码不得依赖 Renderer application 类型', () => {
    const productionFiles = [
      ...collectProductionTypeScriptFiles('src/main'),
      ...collectProductionTypeScriptFiles('src/preload'),
    ];
    const rendererApplicationImport =
      /(?:from\s+|import\s*\(\s*)['"]renderer\/application\//;

    const violations = productionFiles.filter(file =>
      rendererApplicationImport.test(readSource(file))
    );

    expect(violations).toEqual([]);
  });

  it('内置 Provider 只在公共 Registry 装配一次', () => {
    const registry = readSource(
      'src/preload/ai/request/stt/sttProviderRegistry.ts'
    );
    const registrations = readSource(
      'src/preload/ai/request/stt/sttProviderRuntimeRegistrations.ts'
    );
    const packages = readSource('src/preload/ai/aiCapabilityProviderPackages.ts');
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );
    const lifecycle = readSource('src/preload/stt/controlPlane/lifecycle.ts');

    expect(packages).toContain('createBuiltinSttRuntimeRegistrations');
    expect(registrations).toContain('createOpenAiSttAdapter');
    expect(registrations).toContain('createTencentSttAdapter');
    expect(registrations).toContain('createTencentServerExecution');
    expect(registry).not.toContain('createBuiltinSttRuntimeRegistrations');
    expect(registry).not.toContain("providerId: 'openai'");
    expect(registry).not.toContain("providerId: 'tencent-asr'");
    expect(registry).not.toContain("providerId: 'macos'");
    expect(batchClient).not.toContain('createSttProviderRegistry');
    expect(batchClient).not.toContain('createOpenAiSttAdapter');
    expect(batchClient).not.toContain('createTencentSttAdapter');
    expect(lifecycle).not.toContain('createSttProviderRegistry');
    expect(lifecycle).not.toContain('createTencentSttAdapter');
  });

  it('Provider 注册列表由共享能力定义派生，不复制第二份 Provider 清单', () => {
    const builtinDefinitions = readSource(
      'src/preload/ai/request/stt/sttBuiltinProviderDefinitions.ts'
    );

    expect(builtinDefinitions).toContain('STT_PROVIDER_CAPABILITIES');
    expect(builtinDefinitions).toContain(
      'Object.entries(STT_PROVIDER_CAPABILITIES)'
    );
  });

  it('流式运行时不重复拥有 STT final 投影责任', () => {
    const execution = readSource(
      'src/preload/ai/request/stt/sttSessionExecution.ts'
    );
    const streamingRuntime = readSource(
      'src/preload/stt/orchestration/streaming/streamingSessionRuntime.ts'
    );

    // 中文：final 去重和 stop 补发只能由 STT Session 执行边界统一负责。
    expect(execution).toContain('latestFinalSegmentId');
    expect(execution).toContain('finalEventWithoutIdentityDelivered');
    expect(streamingRuntime).not.toContain('latestSegmentIdentity');
    expect(streamingRuntime).not.toContain('latestFinalSegmentId');
    expect(streamingRuntime).not.toContain(
      'finalEventWithoutIdentityDelivered'
    );
    expect(streamingRuntime).not.toContain(
      'finalForLatestSegmentAlreadyDelivered'
    );
  });

  it('公共 Egress 解析不声明或重建厂商专属凭证', () => {
    const authorize = readSource(
      'src/preload/ai/egress/aiEgressAuthorize.ts'
    );

    // 中文：公共授权层只透传不透明凭证，Provider Adapter 自行解释内容。
    expect(authorize).toContain('credentials?: Record<string, unknown>;');
    expect(authorize).not.toContain('TencentTempCredential');
    expect(authorize).not.toContain('parseTencentTempCredential');
    expect(authorize).not.toContain("=== 'tencent_tc3_temp'");
  });

  it('生产 STT API 只暴露带路由的启动入口，不保留无路由选择旁路', () => {
    const api = readSource('src/preload/stt/api/sttApi.ts');
    const preloadContract = readSource(
      'src/renderer/facade/preload/calls/preloadInterviewFacade.calls.ts'
    );

    expect(api).not.toMatch(/\n\s+getProvider:/);
    expect(api).not.toMatch(/\n\s+setProvider:/);
    expect(api).not.toMatch(/\n\s+startListening,$/m);
    expect(preloadContract).not.toMatch(
      /\n\s+startListening\?: \(config\?: SttListenConfig\)/
    );
    expect(preloadContract).not.toMatch(/\n\s+setProvider\?:/);
    expect(preloadContract).not.toMatch(/\n\s+getProvider\?:/);
  });

  it('权限操作只通过全局 AuthorizationCenter，不从 STT Adapter 边界暴露', () => {
    const api = readSource('src/preload/stt/api/sttApi.ts');
    const bridge = readSource('src/preload/stt/api/sttIpcBridge.ts');
    const providerAdapter = readSource(
      'src/preload/ai/request/stt/sttProviderAdapter.ts'
    );
    const macosAdapter = readSource(
      'src/preload/ai/request/stt/macosSttAdapter.ts'
    );

    // 中文：STT 公共执行链只消费授权结果，不能再暴露第二个授权副作用入口。
    expect(api).not.toMatch(/\n\s+getMacosAuthorizationStatus:/);
    expect(api).not.toMatch(/\n\s+requestMacosAuthorization:/);
    expect(bridge).not.toMatch(/export const getMacosAuthStatus/);
    expect(bridge).not.toMatch(/export const requestMacosAuthorization/);
    expect(providerAdapter).not.toMatch(/\n\s+getAuthStatus\?:/);
    expect(providerAdapter).not.toMatch(/\n\s+requestAuthorization\?:/);
    expect(macosAdapter).not.toMatch(/\n\s+getAuthStatus:/);
    expect(macosAdapter).not.toMatch(/\n\s+requestAuthorization:/);
  });

  it('STT 辅助能力没有 Route 时不得隐式选择 macOS', () => {
    const api = readSource('src/preload/stt/api/sttApi.ts');
    const mainDevices = readSource(
      'src/renderer/features/interview/hooks/main/mainState.devices.ts'
    );
    const practiceSpeech = readSource(
      'src/renderer/application/domain/reviewPlan/PracticeSpeechService.ts'
    );

    // 中文：设备和配置辅助调用也必须沿用设置边界的显式 Service 路由。
    expect(api).not.toContain("route?.providerId ?? 'macos'");
    expect(api).not.toContain("route?.serviceId ?? 'macos-native'");
    expect(api).not.toContain("let providerName = 'macos'");
    // 中文：设备枚举属于中性的音频来源能力，不应再读取 Provider/Service 路由。
    expect(mainDevices).toContain('listInputDevices');
    expect(mainDevices).not.toContain('listSttDevices');
    expect(practiceSpeech).toContain('this.deps.listAudioDevices()');
    expect(practiceSpeech).not.toContain('this.deps.listSttDevices(route)');
  });

  it('生产路由工厂不保留无调用的 Provider 回退入口', () => {
    const routeFactory = readSource(
      'src/renderer/application/runtime/factories/sttCapabilityRoute.ts'
    );

    // 中文：请求失败后不得通过残留的按 Provider 工厂重新选择路由。
    expect(routeFactory).not.toContain('getSttCapabilityRouteForProvider');
  });

  it('云端 Batch 客户端必须只接受显式冻结路由', () => {
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );

    expect(batchClient).toContain('executionRoute: SttCapabilityRoute<string>;');
    expect(batchClient).not.toContain('const resolveRoute =');
    expect(batchClient).not.toContain('config.providerId');
    expect(batchClient).not.toContain('config.tencentExecutionMode');
  });

  it('Batch Client 和 Controller 不得隐式回退到默认 Registry', () => {
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );
    const batchController = readSource(
      'src/preload/stt/orchestration/batch/controller/batchController.ts'
    );
    const registry = readSource(
      'src/preload/ai/request/stt/sttProviderRegistry.ts'
    );

    // 中文：Registry 只能由运行时装配根创建并注入，禁止第二个默认入口。
    expect(batchClient).not.toContain('defaultSttProviderRegistry');
    expect(batchController).not.toContain('defaultSttProviderRegistry');
    expect(registry).not.toContain('defaultSttProviderRegistry');
    expect(batchClient).toContain('registry: SttServiceResolver;');
    expect(batchController).toContain('registry: SttServiceResolver;');
  });

  it('文件转写请求只以 route 作为 Provider 选择来源', () => {
    const fileContract = readSource('src/shared/stt/fileTranscription.ts');

    expect(fileContract).toContain('route: SttCapabilityRoute<TProviderId>;');
    expect(fileContract).not.toMatch(/\n\s+providerId: SttProviderId;/);
  });

  it('普通 unary 文件转写不保留 Provider 专属保存音频旁路', () => {
    const productionFiles = [
      'src/preload/stt/api/sttApi.ts',
      'src/preload/stt/runtime/replay/boundAudioFileTranscription.ts',
      'src/preload/ai/request/stt/sttProviderRegistry.ts',
    ];
    const removedSymbols = [
      'createCloudSttStoredAudioProviderAdapter',
      'createCloudStoredAudioAdapter',
      'BoundAudioCloudStoredAudioProviderDeps',
    ];

    for (const file of productionFiles) {
      const source = readSource(file);
      for (const symbol of removedSymbols) {
        expect(source, `${file} still contains ${symbol}`).not.toContain(
          symbol
        );
      }
    }
  });

  it('保存音频 Provider 文件协议必须通过 Service Adapter 接入公共交付边界', () => {
    const providerAdapter = readSource(
      'src/preload/ai/request/stt/sttProviderAdapter.ts'
    );
    const providerRegistry = readSource(
      'src/preload/ai/request/stt/sttProviderRegistry.ts'
    );
    const boundRuntime = readSource(
      'src/preload/stt/runtime/replay/boundAudioFileTranscription.ts'
    );
    const macosAdapter = readSource(
      'src/preload/ai/request/stt/macosSttAdapter.ts'
    );
    const nativeFile = readSource(
      'src/main/stt/native/macos-addon/swift/MacSpeechFileTranscriber.swift'
    );
    const buildScript = readSource(
      'src/main/stt/native/macos-addon/scripts/build-swift-core.sh'
    );

    // 中文：文件协议是 Service 的可选适配器，不是业务层 Provider ID 分支。
    expect(providerAdapter).toContain('SttStoredAudioProviderAdapter');
    expect(providerRegistry).toContain('storedAudioAdapter');
    expect(boundRuntime).toContain('service.storedAudioAdapter');
    expect(boundRuntime).toContain('createStreamingSession');
    // 中文：macOS 文件协议只负责协议转换，最终仍从同一个 bound runtime 交付结果。
    expect(macosAdapter).toContain(
      'createMacosSttStoredAudioProviderAdapter'
    );
    expect(nativeFile).toContain('SFSpeechURLRecognitionRequest');
    expect(buildScript).toContain('MacSpeechFileTranscriber.swift');
  });

  it('Provider Adapter 不得拥有产品级音频证据职责', () => {
    const providerFiles = [
      ...collectProductionTypeScriptFiles('src/preload/ai/request/stt'),
      ...collectProductionTypeScriptFiles('src/lib/stt/providers'),
    ];
    const forbiddenDependencies = [
      /AudioEvidenceCaptureSession/,
      /(?:Node)?AudioFileWriter/,
      /ReplayEvidenceProcessor/,
      /createSpeechAudioProcessingEngine/,
      /(?:Node|InMemory)Pcm16SampleStore/,
    ];

    const violations = providerFiles.filter(file => {
      const source = readSource(file);
      return forbiddenDependencies.some(pattern => pattern.test(source));
    });

    // 中文：Provider 只负责厂商协议，不得重新拥有产品录音、VAD 或证据写入职责。
    expect(violations).toEqual([]);
  });

  it('本地录音和 STT 宿主必须复用统一的 replay evidence 策略工厂', () => {
    const recordingSession = readSource(
      'src/lib/audio/recording/AudioRecordingSession.ts'
    );
    const sttFactory = readSource(
      'src/preload/stt/runtime/replay/replayEvidenceProcessingFactory.ts'
    );

    expect(recordingSession).toContain('createReplayEvidencePolicy');
    expect(sttFactory).toContain('createReplayEvidencePolicy');
  });

  it('权限声明只保留实际使用的 Service/Source 合同，不保留未接线的 Route 包装', () => {
    const audioAccess = readSource('src/shared/stt/audioAccess.ts');

    expect(audioAccess).not.toContain('SttRoutePermissionInput');
    expect(audioAccess).not.toContain('SttRoutePermissionRequirement');
    expect(audioAccess).not.toContain('resolveSttRoutePermissionRequirement');
  });

  it('复盘保存音频入口必须显式声明执行意图', () => {
    const service = readSource(
      'src/renderer/application/domain/replay/audio/BoundAudioTranscriptionService.ts'
    );
    const runtime = readSource(
      'src/renderer/application/runtime/bootstrap/interviewReplayRuntime.ts'
    );

    expect(service).toContain('STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT');
    expect(service).toContain(
      'this.deps.getRoute(STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT)'
    );
    expect(service).not.toMatch(/this\.deps\.getRoute\(\)/);
    expect(runtime).toContain(
      'getRoute: requirement => getSelectedSttCapabilityRoute(requirement)'
    );
    expect(runtime).not.toContain('getSelectedSttCapabilityRoute(STT_REPLAY');
  });

  it('STT 展示层不得按 Provider 默认 Service 推断能力', () => {
    const controls = readSource(
      'src/renderer/features/stt/hooks/useSttControlsState.ts'
    );
    const settingsSections = readSource(
      'src/renderer/features/settings/ui/SettingsPage/SettingsPageSections.tsx'
    );
    const capabilities = readSource('src/shared/stt/providerCapabilities.ts');

    expect(controls).not.toContain('getDefaultSttServiceCapability');
    expect(settingsSections).not.toContain('getDefaultSttServiceCapability');
    expect(capabilities).not.toContain(
      'export const getDefaultSttServiceCapability'
    );
  });

  it('canonical 设置 Store 不得继续声明 STT 旧镜像字段和旧写入 Action', () => {
    const defaults = readSource('src/renderer/store/settings/settingsStoreDefaults.ts');
    const stateActions = readSource('src/renderer/store/settings/settingsStore.actions.ts');
    const sttActions = readSource(
      'src/renderer/store/settings/actions/sttSettingsActions.ts'
    );
    const persist = readSource('src/renderer/store/settings/settingsStorePersist.ts');

    expect(defaults).not.toMatch(/\n\s+sttProvider:/);
    expect(defaults).not.toMatch(/\n\s+sttProviderSource:/);
    expect(defaults).not.toMatch(/\n\s+sttAvailableProviders:/);
    expect(stateActions).not.toContain('legacyMirrorPatch');
    expect(stateActions).not.toContain('legacySourceMirrorPatch');
    expect(sttActions).not.toContain('setSttProvider');
    expect(sttActions).not.toContain('setSttProviderSource');
    expect(sttActions).not.toContain('setSttAvailableProviders');
    expect(persist).not.toMatch(/\n\s+sttAvailableProviders:/);
  });

  it('STT 来源不再通过重复的 tencentExecutionMode 字段传递', () => {
    const productionFiles = [
      'src/shared/stt/types.ts',
      'src/renderer/application/state/interviewState.ts',
      'src/renderer/application/flows/stt/sttFlowSteps.ts',
      'src/renderer/application/flows/stt/sttEventHandlers.ts',
      'src/renderer/facade/preload/payloads/preloadInterviewFacade.payloads.ts',
    ];

    for (const file of productionFiles) {
      expect(readSource(file), file).not.toContain('tencentExecutionMode');
    }
  });

  it('结果归一化和流式转发不再依赖旧 Service 壳', () => {
    const openAiAdapter = readSource(
      'src/preload/ai/request/stt/openAiSttAdapter.ts'
    );
    const tencentAdapter = readSource(
      'src/preload/ai/request/stt/tencentSttAdapter.ts'
    );
    const streamingFacade = readSource(
      'src/renderer/facade/preload/sttEventSubscriptionFacade.ts'
    );

    expect(sourceExists('src/lib/stt/SttService.ts')).toBe(false);
    expect(sourceExists('src/lib/stt/SttStreamingService.ts')).toBe(false);
    expect(openAiAdapter).toContain('sttResultNormalizer');
    expect(tencentAdapter).toContain('sttResultNormalizer');
    expect(openAiAdapter).not.toContain('lib/stt/SttService');
    expect(tencentAdapter).not.toContain('lib/stt/SttService');
    expect(streamingFacade).not.toContain('SttStreamingService');
  });

  it('生产事件桥不再暴露第二套 macOS 文本交付入口', () => {
    const handlers = readSource('src/preload/stt/api/sttEventHandlers.ts');
    const stateSync = readSource('src/preload/stt/api/sttStateSync.ts');
    const facadeEvents = readSource(
      'src/renderer/facade/preload/mappers/preloadInterviewFacade.events.ts'
    );

    expect(handlers).not.toContain('handleMacosPartial');
    expect(handlers).not.toContain('handleMacosFinal');
    expect(stateSync).not.toContain('handleMacos');
    expect(facadeEvents).not.toContain('legacyBridge');
  });

  it('业务交付和流式展示都只能消费统一事件桥', () => {
    const mainEffects = readSource(
      'src/renderer/features/interview/hooks/main/mainState.effects.ts'
    );
    const streamingFacade = readSource(
      'src/renderer/facade/preload/sttEventSubscriptionFacade.ts'
    );

    expect(mainEffects).not.toContain("providerMeta?.providerId === 'macos'");
    expect(mainEffects).not.toContain('macosEvent');
    expect(streamingFacade).not.toContain('getAppSttApi');
    expect(streamingFacade).not.toContain('sttApi.onPartial');
    expect(streamingFacade).not.toContain('sttApi.onFinal');
    expect(streamingFacade).not.toContain('sttApi.onError');
  });

  it('Renderer 只保留事件订阅协议，不再伪装成 Provider 执行器', () => {
    const sharedTypes = readSource('src/shared/stt/types.ts');
    const facadeContract = readSource(
      'src/renderer/facade/domain/InterviewFacade.ts'
    );
    const streamingFacade = readSource(
      'src/renderer/facade/preload/sttEventSubscriptionFacade.ts'
    );
    const streamingFlow = readSource(
      'src/renderer/application/flows/shared/streamingFlow.ts'
    );
    const composeFacade = readSource(
      'src/renderer/facade/preload/composeFacade.ts'
    );

    expect(facadeContract).toContain('SttEventSubscriptionFacade');
    expect(streamingFacade).toContain('PreloadSttEventSubscriptionFacade');
    expect(streamingFlow).toContain('SttEventSubscriptionSession');
    expect(composeFacade).toContain('sttEventSubscriptionFacade');
    expect(sharedTypes).not.toContain('SttStreamAudioChunk');
    expect(sharedTypes).not.toContain('SttStreamChunk');
    expect(sharedTypes).not.toContain('streamTranscribe');
    expect(sharedTypes).not.toContain('SttStreamingProvider');
    expect(sharedTypes).not.toContain('SttStreamingSession');
    expect(facadeContract).not.toContain('SttStreamingFacade');
    expect(streamingFacade).not.toContain('PreloadSttStreamingProvider');
    expect(composeFacade).not.toMatch(/\bsttStreamingFacade\s*:/);
    expect(
      sourceExists('src/lib/stt/providers/MockStreamingSttProvider.ts')
    ).toBe(false);
    expect(
      sourceExists('src/renderer/facade/preload/sttEventSubscriptionFacade.ts')
    ).toBe(true);
    expect(
      sourceExists('src/renderer/facade/preload/sttStreamingFacade.ts')
    ).toBe(false);
  });

  it('macOS 长时会话必须由 Registry 选择本地适配器', () => {
    const api = readSource(
      'src/preload/stt/api/sttListeningCoordinator.ts'
    );
    const runtimeRegistry = readSource(
      'src/preload/stt/api/sttRuntimeRegistry.ts'
    );
    const packageSource = readSource(
      'src/preload/ai/aiCapabilityProviderPackages.ts'
    );
    const macosAdapter = readSource(
      'src/preload/ai/request/stt/macosSttAdapter.ts'
    );
    const liveSession = readSource(
      'src/preload/stt/api/sttLiveSessionController.ts'
    );

    // 中文：macOS 适配器由唯一运行时 Registry 装配，STT API 只消费 Registry。
    expect(packageSource).toContain('createMacosSttSessionProviderAdapter');
    expect(runtimeRegistry).not.toContain(
      'createMacosSttSessionProviderAdapter'
    );
    expect(api).toContain('liveSessionController.resolveLocalBinding(');
    expect(liveSession).toContain('options.providerRegistry.resolve({');
    expect(api).not.toContain('createMacosSttSessionProviderAdapter');
    expect(api).not.toContain('macosSttAdapter.startListening(');
    expect(api).not.toContain('macosSttAdapter.stopListening()');
    expect(macosAdapter).toContain('SttLocalSessionBinding');
  });

  it('本地长时会话的公开停止必须经过通用会话执行器', () => {
    const api = readSource(
      'src/preload/stt/api/sttListeningCoordinator.ts'
    );
    const streamingRuntime = readSource(
      'src/preload/stt/orchestration/streaming/streamingSessionRuntime.ts'
    );
    const liveSession = readSource(
      'src/preload/stt/api/sttLiveSessionController.ts'
    );

    // 中文：公开停止由会话状态所有者委托公共运行时，不恢复旧协调器旁路。
    expect(api).toContain('await liveSessionController.stopSession(');
    expect(liveSession).toContain('await active.runtime.stop()');
    expect(streamingRuntime).toContain('executeSttSession');
    expect(api).not.toContain('await localSessionProvider.stopListening()');
  });

  it('本地 Provider 事件不能由 sttApi 直接绑定 macOS IPC', () => {
    const api = readSource(
      'src/preload/stt/api/sttListeningCoordinator.ts'
    );

    expect(api).not.toContain('bindMacosSessionEvents');
    expect(api).not.toContain('handleMacosTranscript');
    expect(api).not.toContain('handleMacosErrorEnvelope');
    expect(api).not.toContain('subscribeProviderEvents');
    // 中文：本地事件通过公共运行时回调交付，API 不直接绑定原生事件。
    expect(api).toContain('onEvent: deliverSessionEvent');
  });

  it('STT 业务编排不再依赖专用 Session Executor', () => {
    const batchController = readSource(
      'src/preload/stt/orchestration/batch/controller/batchController.ts'
    );
    const fileRuntime = readSource(
      'src/preload/stt/runtime/replay/boundAudioFileTranscription.ts'
    );
    const genericScope = readSource(
      'src/preload/ai/request/aiCapabilityExecutionScope.ts'
    );

    expect(sourceExists('src/preload/ai/request/stt/sttSessionExecutor.ts')).toBe(
      false
    );
    expect(batchController).not.toContain('sttSessionExecutor');
    expect(fileRuntime).not.toContain('sttSessionExecutor');
    expect(genericScope).toContain(
      'does not own Provider or metering lifecycle'
    );
    expect(genericScope).not.toContain('Metered');
  });

  it('macOS 累计文本投影必须位于本地 Adapter 事件边界', () => {
    const facadeEvents = readSource(
      'src/renderer/facade/preload/mappers/preloadInterviewFacade.events.ts'
    );
    const macosAdapter = readSource(
      'src/preload/ai/request/stt/macosSttAdapter.ts'
    );
    const projector = readSource(
      'src/preload/ai/request/stt/sttTextProjector.ts'
    );

    expect(facadeEvents).not.toContain('createMacosTranscriptProjection');
    expect(facadeEvents).not.toContain(
      "event.providerMeta?.providerId === 'macos'"
    );
    expect(facadeEvents).not.toContain('createNormalizedSttEventBridge');
    expect(facadeEvents).not.toContain('textNormalization');
    expect(facadeEvents).not.toContain('isCumulative');
    expect(projector).toContain('createSttTextProjector');
    expect(macosAdapter).toContain('eventProjector');
    expect(macosAdapter).toContain('createMacosTranscriptProjection');
    expect(
      sourceExists('src/preload/ai/request/stt/macosTranscriptProjection.ts')
    ).toBe(true);
    expect(
      sourceExists('src/renderer/facade/stt/macosTranscriptProjection.ts')
    ).toBe(false);
    expect(
      sourceExists('src/renderer/facade/stt/macosTranscriptNormalizer.ts')
    ).toBe(false);
    expect(
      sourceExists('src/renderer/facade/stt/sttEventNormalizer.ts')
    ).toBe(false);
    expect(
      sourceExists('src/renderer/facade/stt/sttNormalizationUtils.ts')
    ).toBe(false);
    expect(
      sourceExists(
        'src/renderer/application/controllers/sttSession/eventReducer.ts'
      )
    ).toBe(false);
  });

  it('Renderer Controller 只消费已投影文本，不再保留 Provider 累计基线', () => {
    const controller = readSource(
      'src/renderer/application/controllers/SttSessionController.ts'
    );

    expect(controller).not.toContain('normalizePartialState');
    expect(controller).not.toContain('normalizeStreamingText');
    expect(controller).not.toContain('resolveFinalCommitText');
    expect(controller).not.toContain('lastProviderFinalText');
    expect(controller).not.toContain('lastProviderPartialText');
    expect(controller).not.toContain('partialBuffer');
    expect(controller).toContain('options.replace');
  });

  it('原生事件桥只校验会话身份，不重复按 Provider 分派', () => {
    const api = readSource('src/preload/stt/api/sttApi.ts');

    expect(api).not.toContain("activeContext.route.providerId === 'macos'");
    expect(api).not.toContain("activeContext.route.source === 'local'");
  });

  it('公共 STT 执行接线不得携带厂商专用配置', () => {
    const commonFiles = [
      'src/shared/stt/types.ts',
      'src/preload/stt/api/sttApi.ts',
      'src/preload/stt/orchestration/batch/infra/client.ts',
      'src/preload/stt/orchestration/batch/controller/batchController.ts',
      'src/renderer/application/flows/stt/sttFlowSteps.ts',
    ];
    const forbiddenProviderConfig = [
      /\btencentsttconfig\b/,
      /\btencentsecretid\b/,
      /\btencentsecretkey\b/,
      /\btencentbyokcredential\b/,
      /\btencentoperation\b/,
      /\bsettencentcredentials\b/,
    ];

    for (const file of commonFiles) {
      const source = readSource(file).toLowerCase();
      for (const token of forbiddenProviderConfig) {
        expect(source, `${file} contains ${token}`).not.toMatch(token);
      }
    }
  });

  it('公共执行路由和 Batch 配置不暴露 Provider 协议连接字段', () => {
    const executionTypes = readSource(
      'src/preload/ai/request/stt/sttExecutionTypes.ts'
    );
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );
    const batchController = readSource(
      'src/preload/stt/orchestration/batch/controller/batchController.ts'
    );

    for (const source of [executionTypes, batchClient, batchController]) {
      expect(source).not.toMatch(/\bapiKey\??\s*:/);
      expect(source).not.toMatch(/\bapiBaseUrl\??\s*:/);
      expect(source).not.toMatch(/\bbaseUrl\??\s*:/);
    }
  });

  it('STT 请求失败不再保留运行时 Provider 回退入口', () => {
    const eventHandlers = readSource(
      'src/renderer/application/flows/stt/sttEventHandlers.ts'
    );
    const errorHandler = readSource(
      'src/renderer/application/flows/stt/sttErrorHandler.ts'
    );

    // 中文：请求开始后只处理冻结路由的错误，不再次选路或持久化 Provider。
    expect(
      sourceExists('src/renderer/application/flows/stt/sttFallbackStrategy.ts')
    ).toBe(false);
    for (const source of [eventHandlers, errorHandler]) {
      expect(source).not.toContain('persistSttProviderSelection');
      expect(source).not.toContain('resolveServerProviderCandidates');
    }
  });

  it('公共 STT API 和 Batch Controller 不持有 OpenAI 默认模型', () => {
    const api = readSource('src/preload/stt/api/sttApi.ts');
    const batchController = readSource(
      'src/preload/stt/orchestration/batch/controller/batchController.ts'
    );
    const resolver = readSource('src/preload/stt/config/resolver.ts');

    for (const source of [api, batchController, resolver]) {
      expect(source).not.toContain('OPENAI_STT_MODEL');
      expect(source).not.toContain('DEFAULT_STT_MODEL');
    }
  });

  it('Batch 和执行路由不保留第二条运行时模型输入通道', () => {
    const executionTypes = readSource(
      'src/preload/ai/request/stt/sttExecutionTypes.ts'
    );
    const batchClient = readSource(
      'src/preload/stt/orchestration/batch/infra/client.ts'
    );
    const batchController = readSource(
      'src/preload/stt/orchestration/batch/controller/batchController.ts'
    );

    expect(executionTypes).not.toMatch(
      /export type SttExecutionRouteOptions = \{[\s\S]*?model\??:/
    );
    expect(batchClient).not.toMatch(/\n\s+model\??:\s*string;/);
    expect(batchClient).not.toContain('config.model');
    expect(batchController).not.toContain('clientConfig.model');
  });

  it('Batch 调度器只消费运行时 Registry 能力，不直接读取静态能力表', () => {
    const scheduler = readSource(
      'src/preload/stt/orchestration/batch/infra/scheduler.ts'
    );
    const batchController = readSource(
      'src/preload/stt/orchestration/batch/controller/batchController.ts'
    );

    expect(scheduler).not.toContain('getSttProviderCapability');
    expect(scheduler).toContain('getMaxAudioBytes');
    expect(batchController).toContain('runtimeProviderRegistry.resolve({');
  });

  it('Provider 能力表不再保存运行时默认模式或 Provider 级重复限制', () => {
    const capabilities = readSource('src/shared/stt/providerCapabilities.ts');
    const providerType =
      capabilities.match(
        /export type SttProviderCapability = \{([\s\S]*?)\n\};/
      )?.[1] ?? '';

    expect(capabilities).not.toContain('defaultSessionMode');
    expect(capabilities).not.toContain('getSttSessionMode');
    expect(capabilities).not.toContain('supportsSttSessionMode');
    expect(providerType).not.toContain('supportedModes');
    expect(providerType).not.toContain('textNormalization');
    expect(providerType).not.toContain('maxWindowSec');
  });

  it('路由解析只吞掉明确的不可用错误，不能把配置歧义折叠为 null', () => {
    const resolver = readSource(
      'src/renderer/application/runtime/factories/sttCapabilityRoute.ts'
    );

    expect(resolver).toContain('SttServiceCapabilityResolutionError');
    expect(resolver).toContain("error.code === 'unsupported_service'");
    expect(resolver).toContain('// 中文：配置歧义或未知解析异常必须交给上层错误边界');
    expect(resolver).not.toMatch(/catch \{\s*return null/);
  });

  it('开发 Mock 只进入非生产能力目录，设置校验不复制 Mock Provider 分支', () => {
    const capabilities = readSource('src/shared/stt/providerCapabilities.ts');
    const validationDerived = readSource(
      'src/renderer/features/settings/utils/sttValidationDerived.ts'
    );
    const settingsValidation = readSource(
      'src/renderer/features/settings/hooks/core/validation/useSettingsValidation.ts'
    );
    const sttValidation = readSource(
      'src/renderer/features/settings/hooks/validation/useSttValidation.ts'
    );

    expect(capabilities).toContain("import.meta.env.MODE !== 'production'");
    for (const source of [
      validationDerived,
      settingsValidation,
      sttValidation,
    ]) {
      expect(source).not.toContain('aliyun-stt-mock');
    }
  });
});
