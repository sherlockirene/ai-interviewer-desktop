import { compareAudioInputDevices } from 'lib/audio/devices/audioDeviceIdentity';
import { selectSearchableKnowledgeBaseIds } from 'lib/memory/knowledgeBase';
// Interview runtime singleton wiring application service and settings sync.
import { InterviewApplicationService } from 'renderer/application/domain/interview/InterviewApplicationService';
import type {
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from 'renderer/application/domain/replay/audioBindings';
import { InterviewReplayRecorder } from 'renderer/application/domain/replay/core/write/InterviewReplayRecorder';
import {
  getAuthRuntime,
  resetAuthRuntimeForStories,
} from 'renderer/application/runtime/bootstrap/authRuntime';
import {
  getClientConfigRuntime,
  resetClientConfigRuntimeForStories,
} from 'renderer/application/runtime/bootstrap/clientConfigRuntime';
import {
  getInterviewReplayRuntime,
  updateInterviewReplayRuntimeMemoryDeps,
} from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { getLocalAudioBindingTarget } from 'renderer/application/runtime/bootstrap/localAudioBindingTarget';
import { createCurrentMemoryRuntimeSnapshot } from 'renderer/application/runtime/bootstrap/memoryRuntimeCoordinator';
import { resetMemoryWriteService } from 'renderer/application/runtime/bootstrap/memoryWriteRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { resetEmbeddingProvider } from 'renderer/application/runtime/factories/createEmbeddingProvider';
import {
  createRuntimeInterviewFacade,
  getSelectedSttRouteSnapshot,
  getWindowLogger,
} from 'renderer/application/runtime/factories/runtimeHelpers';
import { createPreloadInterviewReplayFacade } from 'renderer/facade/preload/PreloadInterviewReplayFacade';
import type { SttUnifiedEventBridge } from 'renderer/facade/stt/sttProviderTypes';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { resolveCapabilitySelectionBinding } from 'shared/capabilities/capabilitySelection';
import { buildInterviewPromptContext } from 'shared/interview-context/promptContext';
import type { InterviewContext } from 'shared/interview-context/types';

type SttStreamingMode =
  | 'batch_only'
  | 'streaming_only'
  | 'streaming_with_batch_fallback';
type AiTriggerStrategy = 'manual_only' | 'auto_on_final';

type InterviewRuntime = {
  service: InterviewApplicationService;
  sttStreamingMode: SttStreamingMode;
  aiTriggerStrategy: AiTriggerStrategy;
  sttEvents: SttUnifiedEventBridge;
};

const resolveEnvFlag = (key: string): boolean => {
  if (import.meta.env[key] === 'true') {
    return true;
  }
  const env = (globalThis as { process?: { env?: Record<string, string> } })
    .process?.env;
  return env?.[key] === 'true';
};

const resolveSttStreamingMode = (): SttStreamingMode => {
  const isStreamingEnabled =
    resolveEnvFlag('VITE_STT_STREAMING') || resolveEnvFlag('STT_STREAMING');

  return isStreamingEnabled ? 'streaming_only' : 'batch_only';
};

const resolveAiTriggerStrategy = (): AiTriggerStrategy => {
  const isAutoEnabled =
    resolveEnvFlag('VITE_AI_AUTO_TRIGGER') || resolveEnvFlag('AI_AUTO_TRIGGER');

  return isAutoEnabled ? 'auto_on_final' : 'manual_only';
};

let runtimeInstance: InterviewRuntime | null = null;
let unsubscribeSettings: (() => void) | null = null;

const applySettingsToRuntime = (runtime: InterviewRuntime) => {
  const settings = useSettingsStore.getState();
  runtime.service.setSttAutoCommitConfig({
    silenceMs: settings.sttAutoCommitSilenceMs,
    minChars: settings.sttAutoCommitMinChars,
    sentenceWindowSec: settings.sttSentenceWindowSec,
    sentenceTrimLeadingSilence: settings.sttSentenceTrimLeadingSilence,
    sentenceMinSpeechMs: settings.sttSentenceMinSpeechMs,
    vadEngine: settings.sttVadEngine,
    vadCompactEnabled: settings.sttVadCompactEnabled,
    sttTuningConfig: settings.sttTuningConfig,
  });
  runtime.service.setQuestionFormatStrategy(settings.questionFormatStrategy);
  runtime.service.setAiRequestTimeoutMs(settings.aiRequestTimeoutMs);
  const embeddingSelection = settings.capabilitySelectionByDomain.embedding;
  const embeddingBinding = resolveCapabilitySelectionBinding(
    embeddingSelection,
    Object.values(settings.capabilityBindingsById)
  );
  const currentProvider = embeddingBinding?.providerId ?? null;
  const currentModel =
    embeddingSelection?.modelId ?? embeddingBinding?.modelId ?? '';
  runtime.service.setMemoryConfig({
    shortTermEnabled: settings.shortTermMemoryEnabled,
    longTermEnabled: settings.longTermMemoryEnabled,
    shortTermN: settings.shortTermMemoryCount,
    longTermTopK: settings.longTermMemoryTopK,
    knowledgeBaseIds: selectSearchableKnowledgeBaseIds(
      settings.knowledgeBases,
      {
        providerId: currentProvider,
        model: currentModel,
      }
    ),
  });
};

const startSettingsSync = (runtime: InterviewRuntime) => {
  if (unsubscribeSettings) {
    return;
  }
  applySettingsToRuntime(runtime);
  unsubscribeSettings = useSettingsStore.subscribe((state, prevState) => {
    const selectedEmbeddingSelection =
      state.capabilitySelectionByDomain.embedding;
    const previousSelectedEmbeddingSelection =
      prevState.capabilitySelectionByDomain.embedding;
    const selectedEmbeddingBinding = selectedEmbeddingSelection
      ? state.capabilityBindingsById[selectedEmbeddingSelection.bindingId]
      : undefined;
    const previousSelectedEmbeddingBinding = previousSelectedEmbeddingSelection
      ? prevState.capabilityBindingsById[
          previousSelectedEmbeddingSelection.bindingId
        ]
      : undefined;
    const selectedEmbeddingProvider = selectedEmbeddingBinding?.providerId;
    const previousSelectedEmbeddingProvider =
      previousSelectedEmbeddingBinding?.providerId;
    const embeddingConfig =
      state.providerConfigs[selectedEmbeddingProvider ?? ''];
    const previousEmbeddingConfig =
      prevState.providerConfigs[previousSelectedEmbeddingProvider ?? ''];
    const embeddingHealth =
      state.providerHealthByDomain.embedding[selectedEmbeddingProvider ?? ''];
    const previousEmbeddingHealth =
      prevState.providerHealthByDomain.embedding[
        previousSelectedEmbeddingProvider ?? ''
      ];
    const selectedSttSelection = state.capabilitySelectionByDomain.stt;
    const previousSelectedSttSelection =
      prevState.capabilitySelectionByDomain.stt;
    /** 中文：STT 路由变化监听正式选中的 Binding，不依赖旧 Provider 镜像。 */
    const selectedSttBinding = resolveCapabilitySelectionBinding(
      selectedSttSelection,
      Object.values(state.capabilityBindingsById)
    );
    const previousSelectedSttBinding = resolveCapabilitySelectionBinding(
      previousSelectedSttSelection,
      Object.values(prevState.capabilityBindingsById)
    );
    // Reset embedding provider cache and MemoryWriteService when embedding settings change,
    // so that subsequent calls pick up the newly configured provider.
    if (
      state.capabilitySelectionByDomain.embedding !==
        prevState.capabilitySelectionByDomain.embedding ||
      state.capabilityBindingsById !== prevState.capabilityBindingsById ||
      embeddingConfig?.baseUrl !== previousEmbeddingConfig?.baseUrl ||
      state.ollamaServerBaseUrl !== prevState.ollamaServerBaseUrl ||
      embeddingHealth?.status !== previousEmbeddingHealth?.status
    ) {
      resetEmbeddingProvider();
      resetMemoryWriteService();
      // Rebuild memory deps so the read/search path picks up the new embedding provider.
      // Without this, the coordinator keeps the startup memory dependency and KB/RAG content
      // never reaches AI prompts.
      const { deps: newDeps } = createCurrentMemoryRuntimeSnapshot();
      runtime.service.updateMemoryDeps(
        newDeps.memoryProvider,
        newDeps.contextAssembler
      );
      updateInterviewReplayRuntimeMemoryDeps(
        newDeps.memoryProvider,
        newDeps.contextAssembler
      );
    }

    if (
      state.sttAutoCommitSilenceMs === prevState.sttAutoCommitSilenceMs &&
      state.sttAutoCommitMinChars === prevState.sttAutoCommitMinChars &&
      selectedSttSelection === previousSelectedSttSelection &&
      selectedSttBinding === previousSelectedSttBinding &&
      state.sttSentenceWindowSec === prevState.sttSentenceWindowSec &&
      state.sttSentenceTrimLeadingSilence ===
        prevState.sttSentenceTrimLeadingSilence &&
      state.sttSentenceMinSpeechMs === prevState.sttSentenceMinSpeechMs &&
      state.sttVadEngine === prevState.sttVadEngine &&
      state.sttVadCompactEnabled === prevState.sttVadCompactEnabled &&
      state.sttTuningConfig === prevState.sttTuningConfig &&
      state.providerSourceByDomain === prevState.providerSourceByDomain &&
      state.tencentAsrSecretId === prevState.tencentAsrSecretId &&
      state.tencentAsrSecretKey === prevState.tencentAsrSecretKey &&
      state.questionFormatStrategy === prevState.questionFormatStrategy &&
      state.aiRequestTimeoutMs === prevState.aiRequestTimeoutMs &&
      state.shortTermMemoryEnabled === prevState.shortTermMemoryEnabled &&
      state.longTermMemoryEnabled === prevState.longTermMemoryEnabled &&
      state.shortTermMemoryCount === prevState.shortTermMemoryCount &&
      state.longTermMemoryTopK === prevState.longTermMemoryTopK &&
      state.knowledgeBases === prevState.knowledgeBases
    ) {
      return;
    }
    applySettingsToRuntime(runtime);
  });
};

const createGetInterviewContext = () => {
  return () => {
    const settings = useSettingsStore.getState();
    const selectedSession =
      getInterviewReplayRuntime().service.getViewState().selectedSession;
    const metadata = selectedSession?.metadata as
      | { interviewContext?: InterviewContext }
      | undefined;
    const context = metadata?.interviewContext;
    const promptContext =
      buildInterviewPromptContext(context?.resume, context?.jobDescription) ||
      undefined;
    return {
      enabled: settings.interviewContextEnabled,
      promptContext,
    };
  };
};

const storeFinalizedStopAudioSegment = async (input: {
  /** STT Stop 时封存的音频；仅发送时确认归属，停止尾段统一留待绑定。 */
  segment: LocalAudioSegmentInput | CapturedAudioSegmentInput;
  /** 音频的物理来源，用于后续恢复到正确语义槽位。 */
  audioParty: 'local' | 'remote';
}) => {
  const replayService = getInterviewReplayRuntime().service;
  const replayViewState = replayService.getViewState();
  const interviewViewState = runtimeInstance?.service.getViewState();
  const bindingTarget = getLocalAudioBindingTarget();
  const sessionId =
    bindingTarget.sessionId ??
    replayViewState.selectedSessionId ??
    replayViewState.selectedSession?.id ??
    null;
  if (!sessionId) {
    return;
  }
  await replayService.bindAudioSegment({
    sessionId,
    activeCardId: null,
    mode:
      bindingTarget.mode ?? interviewViewState?.interviewMode ?? 'interviewee',
    segment: { ...input.segment, audioParty: input.audioParty },
  });
};

const bindFinalizedLocalAudioSegment = async (
  segment: LocalAudioSegmentInput
) => storeFinalizedStopAudioSegment({ segment, audioParty: 'local' });

const bindFinalizedRemoteAudioSegment = async (
  segment: CapturedAudioSegmentInput
) => storeFinalizedStopAudioSegment({ segment, audioParty: 'remote' });

export const getInterviewRuntime = (): InterviewRuntime => {
  if (runtimeInstance) {
    return runtimeInstance;
  }
  // Ensure auth session runtime is initialized on app startup.
  getAuthRuntime();
  getClientConfigRuntime();
  const sttStreamingMode = resolveSttStreamingMode();
  const aiTriggerStrategy = resolveAiTriggerStrategy();
  const {
    sttFacade,
    aiFacade,
    sttEvents,
    sttEventSubscriptionFacade,
    localAudioCapture,
  } = createRuntimeInterviewFacade();
  const runtimeLogger = getWindowLogger();
  const { deps: memoryRuntimeDeps } = createCurrentMemoryRuntimeSnapshot();
  const { memoryProvider, contextAssembler } = memoryRuntimeDeps;
  updateInterviewReplayRuntimeMemoryDeps(memoryProvider, contextAssembler);
  const replayFacade = createPreloadInterviewReplayFacade();
  const replayRecorder = new InterviewReplayRecorder({
    facade: replayFacade,
    logger: runtimeLogger,
  });
  const service = new InterviewApplicationService({
    sttFacade,
    aiFacade,
    options: {
      getSttRoute: getSelectedSttRouteSnapshot,
      sttEventSubscriptionFacade,
      localAudioCapture,
      getLocalAudioCaptureConfig: () => {
        const settings = useSettingsStore.getState();
        return {
          enabled: settings.localAudioCaptureEnabled,
          deviceId: settings.localAudioDeviceId,
          remoteDeviceId: settings.selectedAudioDeviceId,
          checkConflict: async () => {
            if (!window.App?.audioDevices?.listInputDevices)
              return 'unknown' as const;
            const devices = await window.App.audioDevices.listInputDevices();
            return compareAudioInputDevices(
              settings.selectedAudioDeviceId ?? 'system',
              settings.localAudioDeviceId,
              devices
            );
          },
        };
      },
      onLocalAudioSegmentFinalized: bindFinalizedLocalAudioSegment,
      onRemoteAudioSegmentFinalized: bindFinalizedRemoteAudioSegment,
      sttStreamingMode,
      aiTriggerStrategy,
      contextAssembler,
      memoryProvider,
      replayRecorder,
      notificationCenter: getNotificationRuntime().center,
      getInterviewContext: createGetInterviewContext(),
    },
  });
  runtimeInstance = {
    service,
    sttStreamingMode,
    aiTriggerStrategy,
    sttEvents,
  };
  startSettingsSync(runtimeInstance);
  return runtimeInstance;
};

/**
 * Resets the cached interview runtime for story isolation.
 */
export const resetInterviewRuntimeForStories = (): void => {
  if (unsubscribeSettings) {
    unsubscribeSettings();
    unsubscribeSettings = null;
  }
  resetAuthRuntimeForStories();
  resetClientConfigRuntimeForStories();
  runtimeInstance = null;
};
