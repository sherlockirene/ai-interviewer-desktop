import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { ReplayAiRuntime } from 'renderer/application/domain/replay/core/ai/replayAiRuntime';
import { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import { getInterviewRuntime } from 'renderer/application/runtime/bootstrap/interviewRuntime';
import { createCurrentMemoryRuntimeSnapshot } from 'renderer/application/runtime/bootstrap/memoryRuntimeCoordinator';
import { getMemoryWriteService } from 'renderer/application/runtime/bootstrap/memoryWriteRuntime';
import {
  createRuntimeInterviewFacade,
  getWindowLogger,
} from 'renderer/application/runtime/factories/runtimeHelpers';
import {
  getAiRequestTimeoutMsSnapshot,
  getMemoryConfigSnapshot,
} from 'renderer/application/runtime/snapshots/settingsSnapshot';
import { createPreloadInterviewReplayFacade } from 'renderer/facade/preload/PreloadInterviewReplayFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { buildInterviewPromptContext } from 'shared/interview-context/promptContext';
import type { InterviewContext } from 'shared/interview-context/types';
import { getSelectedSttCapabilityRoute } from '../factories/sttCapabilityRoute';

type InterviewReplayRuntime = {
  service: InterviewReplayService;
  ai: ReplayAiRuntime;
};

let runtimeInstance: InterviewReplayRuntime | null = null;

export const getInterviewReplayRuntime = (): InterviewReplayRuntime => {
  if (runtimeInstance) {
    return runtimeInstance;
  }
  const facade = createPreloadInterviewReplayFacade();
  const { aiFacade, sttFacade } = createRuntimeInterviewFacade();
  const runtimeLogger = getWindowLogger();
  const { deps: memoryRuntimeDeps } = createCurrentMemoryRuntimeSnapshot();
  const { memoryProvider, contextAssembler } = memoryRuntimeDeps;
  const getInterviewContext = () => {
    const settings = useSettingsStore.getState();
    const selectedSession = service.getViewState().selectedSession;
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
  const ai: ReplayAiRuntime = {
    aiFacade,
    contextAssembler,
    memoryProvider,
    getMemoryConfig: () => getMemoryConfigSnapshot(),
    getAiRequestTimeoutMs: () => getAiRequestTimeoutMsSnapshot(),
    getInterviewContext,
  };

  const service = new InterviewReplayService({
    facade,
    logger: runtimeLogger,
    ai,
    memoryWriteService: getMemoryWriteService(),
    getMemoryWriteService,
    boundAudioTranscription: {
      sttFacade,
      getSttStatus: () =>
        getInterviewRuntime().service.getViewState().stt.status,
      /** 中文：复盘 Service 显式传入执行意图，装配根只提供通用路由解析。 */
      getRoute: requirement => getSelectedSttCapabilityRoute(requirement),
      getListenConfig: () => undefined,
    },
  });
  runtimeInstance = { service, ai };
  return runtimeInstance;
};

/**
 * 将设置层重建后的记忆依赖同步到已经创建的 replay Runtime。
 * Runtime 尚未创建时不做额外初始化，首次创建会直接读取当前设置。
 */
export const updateInterviewReplayRuntimeMemoryDeps = (
  /** 中文：设置层重新解析出的记忆 Provider。 */
  memoryProvider: MemoryProvider,
  /** 中文：设置层重新解析出的上下文组装器。 */
  contextAssembler: ContextAssembler
): void => {
  runtimeInstance?.service.updateMemoryDeps(memoryProvider, contextAssembler);
};

/** 中文：仅供 Storybook/测试卸载时清空缓存，避免下一次挂载继承旧会话状态。 */
export const resetInterviewReplayRuntimeForStories = (): void => {
  runtimeInstance = null;
};
