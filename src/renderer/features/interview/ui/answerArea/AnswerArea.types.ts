import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type { MemorySearchStatus } from 'lib/memory/contracts/MemoryProvider';
import type {
  AiPerformanceMetrics,
  AiStreamState,
} from 'renderer/domain/ai/contracts';
import type { InterviewSurfaceVariant } from '../interviewSurface';
// Shared prop types for the AnswerArea component family.
import type { TeleprompterViewMode } from './teleprompter/TeleprompterViewToggle';

export type AiAnswerStatus =
  | 'idle'
  | 'requesting'
  | 'streaming'
  | 'completed'
  | 'stopped'
  | 'failed';

export interface AnswerPayload {
  summary: string;
  keyPoints: string[];
  explanation?: string;
  reasoning?: string;
  /** Input images for multimodal questions (persisted on card) */
  inputImages?: string[];
  /** Final token usage from AI response (persisted on card) */
  finalTokenUsage?: {
    input: number;
    output: number;
    textInputTokens?: number;
    imageInputTokens?: number;
    audioInputTokens?: number;
    videoInputTokens?: number;
    cachedInputTokens?: number;
    rawUsagePayload?: unknown;
  };
  /** AI provider used for generation (persisted on card) */
  provider?: { id: string; displayName: string };
  /** AI model used for generation (persisted on card) */
  model?: string;
  /** Performance metrics for AI generation (persisted on card) */
  performance?: AiPerformanceMetrics;
  /** 中文：长期检索降级时在答案卡片底部 token 用量区展示的状态。 */
  memorySearchStatus?: MemorySearchStatus;
  /** 中文：最终发送内容的上下文占比估算。 */
  contextUsage?: import('lib/ai/taskSpecs/interviewContextUsage').InterviewContextUsage;
}

export interface AnswerAreaProps {
  aiStatus: AiAnswerStatus;
  answer?: AnswerPayload;
  /** 中文：答案区所属的视觉表面；QA 卡片内只渲染内容，不创建嵌套卡片。 */
  surfaceVariant?: InterviewSurfaceVariant;
  /** 中文：回答已生成并展示，但领域持久化没有成功。 */
  persistenceFailed?: boolean;
  streamState?: AiStreamState;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  errorLabel?: string;
  errorDetail?: string;
  defaultExplanationOpen?: boolean;
  viewMode?: TeleprompterViewMode;
}
