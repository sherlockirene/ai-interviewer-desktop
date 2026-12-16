// 共享原始文本流执行器；所有任务都只从这里接收 Provider transport 增量。
import type { AiProviderCompletion, AiUsage } from '../../types';

/** Provider 单行协议解析后的中间结果。 */
type StreamLineResult = {
  /** 当前协议帧携带的文本增量。 */
  chunkText?: string;
  /** 当前累计的 Provider reasoning 状态。 */
  reasoning?: string;
  /** 当前协议帧声明的模型。 */
  model?: string;
  /** 当前协议帧声明的 token 用量。 */
  usage?: AiUsage;
  /** 当前协议帧声明的供应商请求 ID。 */
  providerRequestId?: string;
  /** 当前协议帧声明的统一完成状态。 */
  completion?: AiProviderCompletion;
};

/** 原始文本流回调载荷。 */
export type RawTextStreamDelta = {
  /** 本次文本增量。 */
  text: string;
  /** 当前累计 reasoning 状态。 */
  reasoning?: string;
};

/** 原始文本流执行器的输入参数。 */
export type RawTextStreamRunnerConfig = {
  /** Provider 返回的响应体。 */
  body: ReadableStream<Uint8Array>;
  /** 接收原始文本和 reasoning 增量。 */
  onDelta: (delta: RawTextStreamDelta) => void;
  /** 将一行供应商协议解析为通用中间结果。 */
  parseLine: (line: string) => StreamLineResult | null;
  /** 无法按逐行协议解析时对完整响应的兜底解析器。 */
  parseFallback?: (fullText: string) => StreamLineResult | null;
  /** 测试或本地调试使用的增量延迟，不承担页面节奏控制。 */
  deltaDelayMs?: number;
};

/** 原始文本流执行后的完整 transport 片段。 */
type RawTextStreamRunnerResult = {
  /** 拼接后的原始任务文本。 */
  content: string;
  /** 拼接后的 Provider reasoning 状态。 */
  reasoning?: string;
  /** Provider 返回的模型标识。 */
  model?: string;
  /** Provider 返回的 token 用量。 */
  usage?: AiUsage;
  /** Provider 返回的请求 ID。 */
  providerRequestId?: string;
  /** Provider 流式请求的统一完成状态。 */
  completion?: AiProviderCompletion;
};

const readTextStreamLines = async (
  /** Provider 的二进制响应体。 */
  body: ReadableStream<Uint8Array>,
  /** 逐行消费供应商协议。 */
  onLine: (line: string) => void | Promise<void>
): Promise<string> => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let fullText = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    pending += decoder.decode(value, { stream: true });
    let nextBreak = pending.indexOf('\n');
    while (nextBreak >= 0) {
      const line = pending.slice(0, nextBreak);
      pending = pending.slice(nextBreak + 1);
      fullText += `${line}\n`;
      await onLine(line);
      nextBreak = pending.indexOf('\n');
    }
  }
  pending += decoder.decode();
  if (pending.length > 0) {
    fullText += pending;
    await onLine(pending);
  }
  return fullText;
};

const delay = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

export const runRawTextStream = async ({
  body,
  onDelta,
  parseLine,
  parseFallback,
  deltaDelayMs,
}: RawTextStreamRunnerConfig): Promise<RawTextStreamRunnerResult> => {
  let content = '';
  let reasoning: string | undefined;
  let model: string | undefined;
  let usage: AiUsage | undefined;
  let providerRequestId: string | undefined;
  let completion: AiProviderCompletion | undefined;

  const fullText = await readTextStreamLines(body, async line => {
    const parsed = parseLine(line);
    if (!parsed) {
      return;
    }
    if (parsed.model) {
      model = parsed.model;
    }
    if (parsed.usage) {
      usage = parsed.usage;
    }
    if (parsed.providerRequestId) {
      providerRequestId = parsed.providerRequestId;
    }
    if (
      parsed.completion &&
      (!completion ||
        (parsed.completion.finishReason !== undefined &&
          completion.finishReason === undefined))
    ) {
      completion = parsed.completion;
    }
    // Accumulate reasoning if present
    if (parsed.reasoning !== undefined) {
      reasoning = (reasoning ?? '') + parsed.reasoning;
    }
    if (parsed.chunkText !== undefined && parsed.chunkText.length > 0) {
      content += parsed.chunkText;
      onDelta({ text: parsed.chunkText, reasoning });
      if (deltaDelayMs && deltaDelayMs > 0) {
        await delay(deltaDelayMs);
      }
    } else if (parsed.reasoning !== undefined) {
      // 只有 reasoning 的 Provider 帧也必须作为原始 transport 事件转发。
      onDelta({ text: '', reasoning });
      if (deltaDelayMs && deltaDelayMs > 0) {
        await delay(deltaDelayMs);
      }
    }
  });

  if (!content.trim() && parseFallback) {
    const fallback = parseFallback(fullText);
    if (fallback?.chunkText !== undefined) {
      content = fallback.chunkText;
      onDelta({ text: fallback.chunkText, reasoning });
      model = fallback.model ?? model;
      usage = fallback.usage ?? usage;
      providerRequestId = fallback.providerRequestId ?? providerRequestId;
      if (
        fallback.completion &&
        (!completion ||
          (fallback.completion.finishReason !== undefined &&
            completion.finishReason === undefined))
      ) {
        completion = fallback.completion;
      }
    }
    // 从完整响应兜底结果补充 reasoning，仍只返回 Provider transport 数据。
    if (fallback?.reasoning !== undefined) {
      reasoning = (reasoning ?? '') + fallback.reasoning;
    }
  }

  return {
    content,
    reasoning,
    model,
    usage,
    providerRequestId,
    completion: completion ?? { state: 'unknown' },
  };
};
