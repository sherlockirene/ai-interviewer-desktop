// 统一任务调用的 service；只负责把任务信封交给 Provider transport。
import { createHash } from 'node:crypto';

import type { Logger } from 'lib/logger/Logger';
import type { AiProviderTransport } from './AiProvider';
import {
  executeAiProviderTransportRequest,
  type AiProviderTransportStreamHooks,
} from './aiServiceProviderExecution';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRequestEnvelope,
  AiGenerationIntent,
  AiGenerationIntentResolutionMetadata,
  AiSamplingOptions,
  AiRequestReasoning,
  AiRequestResourcePolicy,
} from './types';

/** Provider transport service 的运行配置。 */
export type AiServiceConfig = {
  /** 用于记录请求摘要的日志器。 */
  logger?: Logger;
  /** 当前 Provider 的流式失败策略。 */
  streamFallbackPolicy?: (error: unknown) => 'fallback' | 'throw';
};

/** 统一任务调用向 Provider transport 传递的运行参数。 */
export type AiServiceRequestOptions = {
  /** 计费服务签发的供应商请求认证信息。 */
  egressAuth?: {
    /** 需要注入 Provider 请求的认证请求头。 */
    headers?: Record<string, string>;
    /** 需要追加到 Provider URL 的认证查询参数。 */
    query?: Record<string, string>;
  };
  /** Provider 的推理开关和协议级参数。 */
  reasoning?: AiRequestReasoning;
  /** 中文：任务声明的通用采样意图，由 Provider Adapter 翻译。 */
  sampling?: AiSamplingOptions;
  /** 当前任务显式声明的供应商资源约束。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 中文：统一执行核心在计费前冻结的有效生成意图。 */
  resolvedGenerationIntent?: AiGenerationIntent;
  /** 中文：有效生成意图的省略与告警诊断。 */
  generationIntentDiagnostics?: AiGenerationIntentResolutionMetadata;
};

/**
 * 统一 AI transport service。
 *
 * Prompt、输出结构和业务解析均已在任务层完成，service 不再区分 QA、提取或复盘。
 */
export class AiService {
  private readonly provider: AiProviderTransport;
  private readonly logger?: Logger;
  private readonly streamFallbackPolicy?: (
    error: unknown
  ) => 'fallback' | 'throw';

  constructor(
    /** 当前 Provider 的唯一 transport 实现。 */
    provider: AiProviderTransport,
    /** transport service 的日志和 fallback 配置。 */
    config?: AiServiceConfig
  ) {
    this.provider = provider;
    this.logger = config?.logger;
    this.streamFallbackPolicy = config?.streamFallbackPolicy;
  }

  /**
   * 执行一个已经由任务规格组装好的统一请求信封。
   */
  async executeTaskWithEnvelope(
    /** 已由任务规格组装完成的统一请求信封。 */
    envelope: AiRequestEnvelope,
    /** 原始文本流和 fallback 的统一生命周期回调。 */
    streamHooks?: AiProviderTransportStreamHooks,
    /** 当前请求携带的供应商认证、推理和资源参数。 */
    options?: Pick<
      AiServiceRequestOptions,
      | 'egressAuth'
      | 'reasoning'
      | 'sampling'
      | 'resourcePolicy'
      | 'resolvedGenerationIntent'
      | 'generationIntentDiagnostics'
    >,
    /** 仅用于日志摘要的系统 Prompt，不参与 Provider 业务解析。 */
    systemPromptForLogging?: string
  ): Promise<AiProviderTransportResult> {
    const request: AiProviderRequest = {
      prompt: envelope.renderedPrompt,
      envelope,
      reasoning: options?.reasoning,
      sampling: options?.sampling,
      egressAuth: options?.egressAuth,
      resourcePolicy: options?.resourcePolicy ?? envelope.resourcePolicy,
      outputJsonSchema: envelope.outputJsonSchema,
      ...(options?.resolvedGenerationIntent
        ? { resolvedGenerationIntent: options.resolvedGenerationIntent }
        : {}),
      ...(options?.generationIntentDiagnostics
        ? {
            generationIntentDiagnostics: options.generationIntentDiagnostics,
          }
        : {}),
    };
    const systemPromptHash = createHash('sha256')
      .update(systemPromptForLogging ?? envelope.systemInstruction)
      .digest('hex');
    this.logger?.debug('ai.service.prompt-summary', {
      systemPromptHash,
      totalPromptLength: envelope.renderedPrompt.length,
      systemInstructionCount: 1,
      messageCount: envelope.normalizedMessages.length,
    });
    return executeAiProviderTransportRequest({
      provider: this.provider,
      request,
      logger: this.logger,
      streamHooks,
      streamFallbackPolicy: this.streamFallbackPolicy,
    });
  }
}
