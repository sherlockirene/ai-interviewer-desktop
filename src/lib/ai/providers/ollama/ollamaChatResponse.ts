// Ollama Chat 响应读取；任务字段解析由统一 TaskSpec 负责。

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * 从 Ollama Chat 响应中提取原始文本和供应商推理文本。
 * 不在 Provider 边界验证或组装任何具体任务字段。
 */
export const readOllamaChatResponsePayload = (
  /** Ollama Chat 的已解析响应对象。 */
  payload: unknown
): { content: string; model?: string; reasoning?: string } | null => {
  if (!isRecord(payload)) {
    return null;
  }

  const message = payload.message;
  if (!isRecord(message)) {
    return null;
  }

  const content = typeof message.content === 'string' ? message.content : null;
  if (content === null) {
    return null;
  }

  const model = typeof payload.model === 'string' ? payload.model : undefined;
  const messageReasoning =
    typeof message.reasoning_content === 'string'
      ? message.reasoning_content
      : undefined;
  const messageThinking =
    typeof message.thinking === 'string' ? message.thinking : undefined;
  const payloadReasoning =
    typeof payload.reasoning_content === 'string'
      ? payload.reasoning_content
      : undefined;
  const reasoning = messageReasoning ?? messageThinking ?? payloadReasoning;

  return { content, model, reasoning };
};
