import { describe, expect, it } from 'vitest';

import type { AiQuestionInput } from 'lib/ai/types';
import {
  buildAiTaskRequestContext,
} from '../aiTaskRequestContext';
import type { AiTaskExecutionRoute } from '../aiTaskExecutionRoute';

/** 中文：请求上下文测试用的最小运行配置，仅验证 Route 数据边界。 */
const runtimeProviderConfig = {
  apiKey: '',
  baseUrl: 'https://api.example.com',
  model: 'gpt-4o-mini',
};

const createSelection = (): AiTaskExecutionRoute => ({
  domain: 'ai',
  providerId: 'openai',
  source: 'byok',
  model: 'gpt-4o-mini',
  runtimeProvider: 'openai',
  runtimeProviderConfig,
  requestUrl: 'https://api.example.com/chat',
  requestModel: 'gpt-4o-mini',
  fallbackReason: null,
  selectionKey: 'ai:openai:byok:gpt-4o-mini',
  serverDualChannelPricingProviders: [],
  serverReserveEstimates: {},
  serverReservePolicies: {},
  reasoningConfig: {},
});

describe('aiTaskRequestContext', () => {
  it('uses the task-provided system prompt and emits active telemetry', () => {
    const updates: unknown[] = [];
    const input: AiQuestionInput = {
      question: '介绍一下你自己',
      taskInstructions: 'Respond with a JSON object containing: summary, keyPoints, explanation.',
      systemPrompt: 'custom system prompt',
      requestMeta: {
        scopeKey: 'interview-answer:card:1',
      },
    };

    const result = buildAiTaskRequestContext({
      normalizedInput: input,
      selection: createSelection(),
      telemetryRequestKey: 'interview-answer:card:1',
      onTokenTelemetryChange: update => {
        updates.push(update);
      },
    });

    expect(result.envelope.normalizedMessages[0].content).toContain('custom system prompt');
    expect(result.envelope.renderedPrompt).toContain('Respond with a JSON object containing:');
    expect(updates).toEqual([
      expect.objectContaining({
        requestKey: 'interview-answer:card:1',
        lifecycle: 'active',
      }),
    ]);
  });

  it('uses empty default system prompt for raw_result unless explicitly provided', () => {
    const result = buildAiTaskRequestContext({
      normalizedInput: {
        question: 'Extracted information (JSON only):',
      },
      selection: createSelection(),
      telemetryRequestKey: 'extract:1',
    });

    expect(result.systemPrompt).toBe('');
    expect(result.envelope.normalizedMessages).toEqual([
      {
        role: 'user',
        content: 'Extracted information (JSON only):',
      },
    ]);
    expect(result.envelope.renderedPrompt).not.toContain('Respond with a JSON object containing:');
  });

  it('preserves explicit task-provided system prompt for raw_result', () => {
    const result = buildAiTaskRequestContext({
      normalizedInput: {
        question: 'Extracted information (JSON only):',
        systemPrompt: 'Only return JSON',
      },
      selection: createSelection(),
      telemetryRequestKey: 'extract:2',
    });

    expect(result.systemPrompt).toBe('Only return JSON');
    expect(result.envelope.normalizedMessages[0]).toEqual({
      role: 'system',
      content: 'Only return JSON',
    });
  });

  it('should include messages from AiQuestionInput.messages in normalizedMessages (short-term memory)', () => {
    // Bug: AiQuestionInput.messages is ignored and not passed to composeStructuredAnswerRequest
    // This causes short-term memory to be lost in the actual API request
    const input: AiQuestionInput = {
      question: 'Current question?',
      systemPrompt: 'custom system prompt',
      messages: [
        { role: 'user', content: 'First question?' },
        { role: 'assistant', content: 'First answer' },
        { role: 'user', content: 'Second question?' },
        { role: 'assistant', content: 'Second answer' },
        { role: 'user', content: 'Current question?' }, // Current question as last message
      ],
      requestMeta: {
        scopeKey: 'interview-answer:card:3',
        groupId: 'interview:session:3',
        taskType: 'interview-answer',
      },
    };

    const result = buildAiTaskRequestContext({
      normalizedInput: input,
      selection: createSelection(),
      telemetryRequestKey: 'interview-answer:card:3',
    });

    // The messages should include short-term memory entries + system message + current question
    const messageContents = result.envelope.normalizedMessages.map(m => m.content);

    // Should contain short-term memory entries
    expect(messageContents).toContain('First question?');
    expect(messageContents).toContain('First answer');
    expect(messageContents).toContain('Second question?');
    expect(messageContents).toContain('Second answer');

    // Should contain current question
    expect(messageContents).toContain('Current question?');

    // Should have system message as first message
    expect(result.envelope.normalizedMessages[0].role).toBe('system');
  });

  it('把请求 scope、group 和 task type 一并写入初始 telemetry', () => {
    const updates: unknown[] = [];

    buildAiTaskRequestContext({
      normalizedInput: {
        question: '提取简历信息',
        requestMeta: {
          scopeKey: 'context:resume:session-1',
          groupId: 'context:session-1',
          taskType: 'interview-context-resume',
        },
      },
      selection: createSelection(),
      telemetryRequestKey: 'request-context-1',
      onTokenTelemetryChange: update => updates.push(update),
    });

    expect(updates).toEqual([
      expect.objectContaining({
        requestKey: 'request-context-1',
        scopeKey: 'context:resume:session-1',
        groupId: 'context:session-1',
        taskType: 'interview-context-resume',
      }),
    ]);
  });
});
