// Ollama Chat API types for /api/chat endpoint
// Reference: https://github.com/ollama/ollama/blob/main/docs/api.md#generate-a-chat-completion
import type { AiOutputJsonSchema } from '../../types';

/**
 * Message format for Ollama Chat API
 */
export type OllamaChatMessage = {
  /** Role of the message sender: system, user, or assistant */
  role: 'system' | 'user' | 'assistant';
  /** Content of the message */
  content: string;
  /** Optional array of image payloads (base64 or URL for compatible gateways) */
  images?: string[];
  /** Optional reasoning content (for models like DeepSeek R1) */
  reasoning_content?: string;
  /** Optional thinking content (alternative field used by some DeepSeek R1 versions) */
  thinking?: string;
};

/**
 * Request payload for Ollama Chat API
 */
export type OllamaChatRequest = {
  /** Model name to use for the chat completion */
  model: string;
  /** Array of messages comprising the conversation */
  messages: OllamaChatMessage[];
  /** Whether to stream the response */
  stream?: boolean;
  /** 返回格式；复杂任务可传 JSON Schema，普通任务沿用 json 模式。 */
  format?: string | AiOutputJsonSchema;
  /** 中文：冻结能力声明的布尔控制或具名档位，不能凭模型名猜测。 */
  think?: boolean | 'low' | 'medium' | 'high' | 'max';
  /** Additional options for the model */
  options?: Record<string, unknown>;
};

/**
 * Response from Ollama Chat API
 */
export type OllamaChatResponse = {
  /** Model name used for the completion */
  model?: string;
  /** Creation timestamp */
  created_at?: string;
  /** The generated message */
  message?: OllamaChatMessage;
  /** Whether this is the final response */
  done?: boolean;
  /** 供应商结束原因，例如 stop 或 length。 */
  done_reason?: string;
  /** Total duration in nanoseconds */
  total_duration?: number;
  /** Load duration in nanoseconds */
  load_duration?: number;
  /** Number of tokens in the prompt */
  prompt_eval_count?: number;
  /** Duration of prompt evaluation in nanoseconds */
  prompt_eval_duration?: number;
  /** Number of tokens in the response */
  eval_count?: number;
  /** Duration of response generation in nanoseconds */
  eval_duration?: number;
  /** Error message if the request failed */
  error?: string;
  /** Request ID (returned by some Ollama-compatible servers like OpenRouter) */
  request_id?: string;
  /** Response ID (alternative field used by some servers) */
  id?: string;
};

/**
 * Stream chunk from Ollama Chat API (for streaming responses)
 */
export type OllamaChatStreamChunk = {
  /** Model name */
  model: string;
  /** Creation timestamp */
  created_at: string;
  /** The message chunk */
  message: OllamaChatMessage;
  /** Whether this is the final chunk */
  done: boolean;
};
