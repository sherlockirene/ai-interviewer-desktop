// Deterministic AI provider for unit tests and local validation.
import type { AiProviderTransport } from '../AiProvider';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
} from '../types';

/**
 * Configuration for mock provider responses.
 */
export type MockAiProviderOptions = {
  /** 默认返回的原始任务文本；由 TaskSpec 负责解释。 */
  rawText?: string;
  /** 按请求动态生成原始任务文本。 */
  responder?: (
    /** 中文注释：已经由任务层组装完成的统一 Provider 请求。 */
    request: AiProviderRequest
  ) => string;
};

/** 中文注释：Mock Provider 的默认原始响应，不绑定任何业务任务字段。 */
const DEFAULT_RAW_TEXT = '{"mock":"response"}';

/**
 * Mock AI provider that returns deterministic raw task text.
 */
export class MockAiProvider implements AiProviderTransport {
  private readonly rawText: string;
  private readonly responder?: (request: AiProviderRequest) => string;

  constructor(options?: MockAiProviderOptions) {
    this.rawText = options?.rawText ?? DEFAULT_RAW_TEXT;
    this.responder = options?.responder;
  }

  /** 返回确定性的原始任务文本，避免在 Mock Provider 中模拟任务解析。 */
  public async generate(
    /** 当前任务已经组装完成的统一 AI 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> {
    return this.toTransportResult(this.resolveRawText(request));
  }

  /** 返回确定性的原始文本流，供统一流式执行器测试使用。 */
  public async generateStream(
    /** 当前任务已经组装完成的统一 AI 请求。 */
    request: AiProviderRequest,
    /** 接收 Mock Provider 模拟的原始文本增量。 */
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> {
    const result = this.toTransportResult(this.resolveRawText(request));
    onDelta({ text: result.rawText });
    return result;
  }

  private resolveRawText(
    /** 中文注释：当前任务已经组装完成的统一 Provider 请求。 */
    request: AiProviderRequest
  ): string {
    return this.responder ? this.responder(request) : this.rawText;
  }

  private toTransportResult(
    /** 中文注释：Provider 返回的原始任务文本。 */
    rawText: string
  ): AiProviderTransportResult {
    return {
      rawText,
      model: 'mock',
      provider: { id: 'mock', displayName: 'Mock' },
      completion: { state: 'completed' },
    };
  }
}
