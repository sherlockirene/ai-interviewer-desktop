// OpenAI-compatible SSE 的原始文本流解析。
import type {
  AiProviderCompletion,
  AiRawResultDelta,
  AiUsage,
} from '../../types';
import { normalizeProviderCompletion } from '../stream/providerCompletion';
import { runRawTextStream } from '../stream/rawTextStreamRunner';
import {
  type OpenAiCompatibleResponse,
  isRecord,
  readFirstOpenAiCompatibleChoice,
  readOpenAiCompatibleUsage,
} from './openAiCompatibleRunner.shared';
import type { OpenAiCompatibleRunnerConfig } from './openAiCompatibleRunner.types';

/**
 * 解析 OpenAI-compatible SSE，并只返回完整原始文本和 transport 元数据。
 */
export const runOpenAiCompatibleRawTextStream = async (
  /** Provider 返回的 SSE response。 */
  response: Response,
  /** 接收供应商协议层产生的原始文本增量。 */
  onDelta: (delta: AiRawResultDelta) => void,
  /** 可选的 reasoning 读取策略和日志器。 */
  config?: OpenAiCompatibleRunnerConfig
): Promise<{
  content: string;
  model?: string;
  reasoning?: string;
  usage?: AiUsage;
  /** OpenAI-compatible 流式响应的供应商请求 ID。 */
  providerRequestId?: string;
  /** OpenAI-compatible 流式响应的统一完成状态。 */
  completion?: AiProviderCompletion;
}> => {
  if (!response.body) {
    throw new Error('OpenAI-compatible stream response body is missing.');
  }

  const result = await runRawTextStream({
    body: response.body,
    onDelta,
    parseLine: rawLine => {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) {
        return null;
      }
      const data = line.slice(5).trim();
      if (!data) {
        return null;
      }
      if (data === '[DONE]') {
        return { completion: { state: 'completed' } };
      }
      try {
        const payload = JSON.parse(data) as OpenAiCompatibleResponse;
        const first = readFirstOpenAiCompatibleChoice(payload);
        const delta = isRecord(first.delta) ? first.delta : undefined;
        const reasoning = config?.adapter?.reasoningStrategy?.read(delta);
        return {
          model: typeof payload.model === 'string' ? payload.model : undefined,
          providerRequestId:
            typeof payload.id === 'string' ? payload.id : undefined,
          usage: readOpenAiCompatibleUsage(payload),
          completion: normalizeProviderCompletion(first.finish_reason),
          chunkText:
            delta && typeof delta.content === 'string'
              ? delta.content
              : undefined,
          reasoning,
        };
      } catch {
        return null;
      }
    },
    parseFallback: fullText => {
      try {
        const payload = JSON.parse(fullText) as OpenAiCompatibleResponse;
        const first = readFirstOpenAiCompatibleChoice(payload);
        const message = isRecord(first.message) ? first.message : undefined;
        const content =
          message && typeof message.content === 'string'
            ? message.content
            : undefined;
        if (!content) {
          return null;
        }
        const reasoning = config?.adapter?.reasoningStrategy?.read(message);
        return {
          chunkText: content,
          model: payload.model,
          providerRequestId: payload.id,
          reasoning,
          usage: readOpenAiCompatibleUsage(payload),
          completion: { state: 'completed' },
        };
      } catch {
        return null;
      }
    },
  });

  return result;
};
