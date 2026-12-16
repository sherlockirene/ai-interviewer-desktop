// Ollama Chat API 的请求错误和响应读取辅助函数。
import type { OllamaChatResponse } from './ollamaChatTypes';

export const createOllamaError = (
  status: number,
  message: string
): Error => {
  const error = new Error(message);
  error.name = 'OllamaApiError';
  (error as { status?: number }).status = status;
  return error;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const readOllamaErrorMessage = async (
  response: Response
): Promise<string> => {
  try {
    const payload = (await response.json()) as unknown;
    if (isRecord(payload)) {
      return JSON.stringify(payload);
    }
  } catch (_error) {
    // Ignore JSON parse errors and fall back to plain text.
  }
  const text = await response.text();
  return text || 'Ollama request failed.';
};

export const readOllamaJsonResponse = async (
  /** 已完成 HTTP 响应，正文由 Ollama Chat 协议返回。 */
  response: Response
): Promise<OllamaChatResponse> => {
  return (await response.json()) as OllamaChatResponse;
};
