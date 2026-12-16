// interviewStrategyManager centralizes strategy and config management.
import type { SttSessionController } from '../../controllers/SttSessionController';
import type { SttStreamingMode } from '../../flows/shared/streamingFlow';
import type { QuestionFormatStrategy } from '../../mapping/questionFormat';
import type {
  AiTriggerStrategy,
  InterviewApplicationServiceOptions,
  MemoryConfig,
  SttAutoCommitConfig,
} from '../../state/interviewState';
import {
  DEFAULT_AI_REQUEST_TIMEOUT_MS,
  DEFAULT_MEMORY_CONFIG,
  DEFAULT_QUESTION_FORMAT_STRATEGY,
  DEFAULT_STT_AUTO_COMMIT,
} from '../../state/interviewState';

type StrategyManagerDeps = {
  sttController: Pick<SttSessionController, 'getState'>;
  startStreaming: () => void;
  stopStreaming: () => Promise<void>;
};

export class InterviewStrategyManager {
  private sttStreamingMode: SttStreamingMode;
  private aiTriggerStrategy: AiTriggerStrategy;
  private sttAutoCommitConfig: SttAutoCommitConfig;
  private questionFormatStrategy: QuestionFormatStrategy;
  private aiRequestTimeoutMs: number;
  private memoryConfig: MemoryConfig;
  private readonly deps: StrategyManagerDeps;

  constructor(
    options: InterviewApplicationServiceOptions,
    deps: StrategyManagerDeps
  ) {
    this.deps = deps;
    this.sttStreamingMode = options.sttStreamingMode ?? 'batch_only';
    this.aiTriggerStrategy = options.aiTriggerStrategy ?? 'manual_only';
    this.sttAutoCommitConfig =
      options.sttAutoCommitConfig ?? DEFAULT_STT_AUTO_COMMIT;
    this.questionFormatStrategy =
      options.questionFormatStrategy ?? DEFAULT_QUESTION_FORMAT_STRATEGY;
    this.aiRequestTimeoutMs =
      options.aiRequestTimeoutMs ?? DEFAULT_AI_REQUEST_TIMEOUT_MS;
    this.memoryConfig = options.memoryConfig ?? DEFAULT_MEMORY_CONFIG;
  }

  public getSttStreamingMode(): SttStreamingMode {
    return this.sttStreamingMode;
  }

  public setSttStreamingMode(mode: SttStreamingMode): void {
    if (this.sttStreamingMode === mode) {
      return;
    }
    this.sttStreamingMode = mode;
    if (mode === 'batch_only') {
      void this.deps.stopStreaming();
      return;
    }
    if (this.deps.sttController.getState().status === 'listening') {
      this.deps.startStreaming();
    }
  }

  public getAiTriggerStrategy(): AiTriggerStrategy {
    return this.aiTriggerStrategy;
  }

  public setAiTriggerStrategy(strategy: AiTriggerStrategy): void {
    this.aiTriggerStrategy = strategy;
  }

  public getSttAutoCommitConfig(): SttAutoCommitConfig {
    return this.sttAutoCommitConfig;
  }

  public setSttAutoCommitConfig(config: SttAutoCommitConfig): void {
    this.sttAutoCommitConfig = config;
  }

  public getQuestionFormatStrategy(): QuestionFormatStrategy {
    return this.questionFormatStrategy;
  }

  public setQuestionFormatStrategy(strategy: QuestionFormatStrategy): void {
    this.questionFormatStrategy = strategy;
  }

  public getAiRequestTimeoutMs(): number {
    return this.aiRequestTimeoutMs;
  }

  public setAiRequestTimeoutMs(value: number): void {
    this.aiRequestTimeoutMs = value;
  }

  public getMemoryConfig(): MemoryConfig {
    return { ...this.memoryConfig };
  }

  public setMemoryConfig(config: MemoryConfig): void {
    this.memoryConfig = { ...config };
  }

}
