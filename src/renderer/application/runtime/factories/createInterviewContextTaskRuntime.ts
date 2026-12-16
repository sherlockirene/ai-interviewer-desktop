// 面试上下文提取的运行时入口；只负责组装运行依赖并调用统一 transport 能力。

import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { AiTaskBusinessAdapter } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import { cancelUnifiedAiRequest } from 'renderer/application/flows/ai/cancelUnifiedAiRequest';
import {
  type AiTaskRuntimeFactoryInput,
  createAiTaskRuntimeFactory,
} from 'renderer/application/runtime/factories/createAiTaskRuntime';
import {
  createRuntimeInterviewFacade,
  getWindowLogger,
} from 'renderer/application/runtime/factories/runtimeHelpers';
import { getAiRequestTimeoutMsSnapshot } from 'renderer/application/runtime/snapshots/settingsSnapshot';

const noopLogger: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const noopContextAssembler: ContextAssembler = {
  assembleAsMessages: async () => ({
    question: '',
    messages: [],
  }),
  assembleStructured: async () => ({
    question: '',
    prompt: '',
  }),
  assemble: async () => '',
};

const noopMemoryProvider: MemoryProvider = {
  search: async () => [],
  write: async () => undefined,
};

let extractionRequestId = 0;

const nextExtractionRequestId = (): number => {
  extractionRequestId += 1;
  return extractionRequestId;
};

/** 创建上下文提取使用的统一 renderer 依赖；不选择 Provider，也不解析业务字段。 */
const createExtractionRuntimeInput = (): AiTaskRuntimeFactoryInput => {
  const { aiFacade } = createRuntimeInterviewFacade();
  return {
    aiFacade,
    logger: getWindowLogger() ?? noopLogger,
    contextAssembler: noopContextAssembler,
    memoryProvider: noopMemoryProvider,
    getMemoryConfig: () => ({
      shortTermEnabled: false,
      longTermEnabled: false,
      shortTermN: 0,
      longTermTopK: 0,
      knowledgeBaseIds: [],
    }),
    getAiRequestTimeoutMs: () => getAiRequestTimeoutMsSnapshot(),
    nextRequestId: nextExtractionRequestId,
  };
};

/** 创建上下文任务使用的统一业务适配器；公共 Debug、Token 和交付接线在此收口。 */
export const createInterviewContextTaskAdapter = (): AiTaskBusinessAdapter =>
  createAiTaskRuntimeFactory(
    createExtractionRuntimeInput()
  ).createBusinessAdapter();

/** 取消当前上下文提取请求；取消仍复用统一 facade 作用域。 */
export const cancelInterviewContextTask = (scopeKey: string): void => {
  const { aiFacade } = createRuntimeInterviewFacade();
  cancelUnifiedAiRequest({
    aiFacade,
    reason: 'user_interrupt',
    scopeKey,
  });
};
