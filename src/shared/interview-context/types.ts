import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
// Core types for interview context management
// Supports dynamic field extraction from resumes and job descriptions
import type { AiTokenTelemetry } from 'lib/ai/types';

export type InterviewContextExtractionPerformance = {
  totalDurationMs: number;
  firstTokenLatencyMs?: number;
  lastDeltaAt?: number;
  streamDeltaCount: number;
  streamFallbackOccurred: boolean;
  promptTokens?: number;
};

/**
 * Extracted information from resume with dynamic fields
 * Fields are determined by AI extraction, not predefined
 * Supports primitives, arrays, and nested objects
 */
export type ExtractedResumeInfo = Record<string, unknown>;

/**
 * Extracted information from job description with dynamic fields
 * Fields are determined by AI extraction, not predefined
 * Supports primitives, arrays, and nested objects
 */
export type ExtractedJobInfo = Record<string, unknown>;

/**
 * Resume information containing raw text and extracted structured data
 */
export type ResumeInfo = {
  /** Original resume text content */
  rawText: string;
  /** AI-extracted structured information with dynamic fields */
  extractedInfo?: ExtractedResumeInfo;
  /** Auto-generated title from extracted info */
  generatedTitle?: string;
  /** Compact summary for UI display (one-sentence summary) */
  compactSummary?: string;
  /** 提取时绑定的版本化质量结果；旧会话可以缺失。 */
  extractionQuality?: TaskResultQuality;
  /** Formatted context prompt for system prompt injection */
  contextPrompt?: string;
  /** Final extraction token usage persisted for replay after restart */
  extractionTokenTelemetry?: AiTokenTelemetry;
  /** Final extraction performance persisted for replay after restart */
  extractionPerformance?: InterviewContextExtractionPerformance;
  /** Model used for the last successful resume extraction */
  extractionModel?: string;
  /** AI reasoning/thinking process during extraction (memory-only, not persisted) */
  reasoning?: string;
};

/**
 * Job description information containing raw text and extracted structured data
 */
export type JobDescriptionInfo = {
  /** Original job description text content */
  rawText: string;
  /** AI-extracted structured information with dynamic fields */
  extractedInfo?: ExtractedJobInfo;
  /** Auto-generated title from extracted info */
  generatedTitle?: string;
  /** Compact summary for UI display (one-sentence summary) */
  compactSummary?: string;
  /** 提取时绑定的版本化质量结果；旧会话可以缺失。 */
  extractionQuality?: TaskResultQuality;
  /** Formatted context prompt for system prompt injection */
  contextPrompt?: string;
  /** Final extraction token usage persisted for replay after restart */
  extractionTokenTelemetry?: AiTokenTelemetry;
  /** Final extraction performance persisted for replay after restart */
  extractionPerformance?: InterviewContextExtractionPerformance;
  /** Model used for the last successful job extraction */
  extractionModel?: string;
  /** AI reasoning/thinking process during extraction (memory-only, not persisted) */
  reasoning?: string;
};

/**
 * Interview context containing resume and job description information
 * Used for injecting structured context into AI system prompts
 */
export type InterviewContext = {
  /** Resume information (optional) */
  resume?: ResumeInfo;
  /** Job description information (optional) */
  jobDescription?: JobDescriptionInfo;
  /** Compact summary of the interview context for detail UI display */
  compactSummary?: string;
  /** Session-level prompt context injected into later AI requests */
  promptContext?: string;
};
