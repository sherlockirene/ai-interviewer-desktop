// Factory for composing InterviewAnswerApplicationService with shared runtime adapters.
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import { CardStrategyFactoryImpl } from 'renderer/application/ai/CardStrategyFactory';
import { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import type { InterviewCardRepository } from 'renderer/application/cards/InterviewCardRepository';
import type { MemoryConfig } from 'renderer/application/state/interviewState';
import type { ConfigPort } from 'renderer/domain/ports/config';
import type { LoggerPort } from 'renderer/domain/ports/logger';
import type { PersistencePort } from 'renderer/domain/ports/persistence';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { getNotificationRuntime } from '../bootstrap/notificationRuntime';
import {
  getAiMaxConcurrentRequestsSnapshot,
  getSystemPromptSnapshot,
} from '../snapshots/settingsSnapshot';
import { createAiTaskRuntimeFactory } from './createAiTaskRuntime';

type CreateInterviewAnswerApplicationServiceInput = {
  /** AI 服务门面，用于进入统一文本任务链路。 */
  aiFacade: AiServiceFacade;
  /** 窗口级日志记录器。 */
  logger: Logger;
  /** 上下文组装器。 */
  contextAssembler: ContextAssembler;
  /** 记忆读取 Provider。 */
  memoryProvider: MemoryProvider;
  /** 面试卡片仓储。 */
  interviewCardRepository: InterviewCardRepository;
  /** 当前记忆配置快照读取函数。 */
  getMemoryConfig: () => MemoryConfig;
  /** AI 请求超时时间读取函数。 */
  getAiRequestTimeoutMs: () => number;
  /** 当前面试上下文读取函数。 */
  getInterviewContext?: () => { enabled: boolean; promptContext?: string };
  /** 回答持久化端口。 */
  persistencePort: PersistencePort;
};

const createLoggerPort = (logger: Logger): LoggerPort => ({
  debug: (event, meta) => logger.debug(event, meta),
  info: (event, meta) => logger.info(event, meta),
  warn: (event, meta) => logger.warn(event, meta),
  error: (event, meta) => logger.error(event, meta),
});

const createConfigPort = (
  input: CreateInterviewAnswerApplicationServiceInput
): ConfigPort => ({
  getRequestTimeoutMs: () => ({
    total: input.getAiRequestTimeoutMs(),
  }),
  getMemoryConfig: () => {
    const config = input.getMemoryConfig();
    return {
      enabled: config.shortTermEnabled || config.longTermEnabled,
      longTermLimit: config.longTermTopK,
      shortTermLimit: config.shortTermN,
    };
  },
  getInterviewContext: () =>
    input.getInterviewContext?.() ?? { enabled: false },
  getMaxConcurrentRequests: () => getAiMaxConcurrentRequestsSnapshot(),
});

export const createInterviewAnswerApplicationService = (
  input: CreateInterviewAnswerApplicationServiceInput
): InterviewAnswerApplicationService => {
  const aiTaskRuntimeFactory = createAiTaskRuntimeFactory({
    aiFacade: input.aiFacade,
    logger: input.logger,
    contextAssembler: input.contextAssembler,
    memoryProvider: input.memoryProvider,
    interviewCardRepository: input.interviewCardRepository,
    getMemoryConfig: input.getMemoryConfig,
    getAiRequestTimeoutMs: input.getAiRequestTimeoutMs,
    getSystemPrompt: getSystemPromptSnapshot,
    getInterviewContext: input.getInterviewContext,
    onShortTermMemoryDegraded: () =>
      getNotificationRuntime().center.notify({
        level: 'warning',
        code: 'short_term_context_degraded',
        message: '短期记忆暂不可用，本次回答未使用完整历史。',
        messageTranslation: { key: 'aiNotifications.shortTermContextDegraded' },
        ttlMs: 8000,
        dedupeKey: 'ai:short_term_context_degraded',
      }),
    onMemorySearchDegraded: () =>
      getNotificationRuntime().center.recordHistory({
        level: 'warning',
        code: 'memory_search_degraded',
        message: '本次请求未能检索长期记忆。',
        messageTranslation: { key: 'aiNotifications.memorySearchDegraded' },
        dedupeKey: 'ai:memory_search_degraded',
      }),
    onContextBudgetTrimmed: () =>
      getNotificationRuntime().center.notify({
        level: 'info',
        code: 'ai_context_budget_trimmed',
        message: '为适应模型上下文，本次回答省略了部分较早对话或检索资料。',
        messageTranslation: { key: 'aiNotifications.contextBudgetTrimmed' },
        ttlMs: 6000,
        dedupeKey: 'ai:context_budget_trimmed',
      }),
  });
  const loggerPort = createLoggerPort(input.logger);
  const configPort = createConfigPort(input);
  const cardStrategyFactory = new CardStrategyFactoryImpl(
    input.persistencePort
  );
  return new InterviewAnswerApplicationService(
    aiTaskRuntimeFactory.createBusinessAdapter(),
    loggerPort,
    configPort,
    cardStrategyFactory,
    aiTaskRuntimeFactory.updateMemoryDeps
  );
};
