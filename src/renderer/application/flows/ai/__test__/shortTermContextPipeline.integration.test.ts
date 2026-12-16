import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import type { AiTaskStreamEvent } from 'lib/ai/types';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import { createAiRequestEnvelope } from 'lib/ai/aiRequestEnvelope';
import { buildDashScopeRequest } from 'lib/ai/providers/dashscope/buildDashScopeRequest';
import { createDashScopeNativeProvider } from 'lib/ai/providers/dashscope/dashScopeNativeCore';
import { buildOllamaChatMessages } from 'lib/ai/providers/ollama/ollamaChatBuilder';
import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import { ReplayInterviewCardRepository } from 'renderer/application/domain/replay/core/read/ReplayInterviewCardRepository';
import {
  captureActiveReplayAnswers,
  isReplayAnswerSnapshotCurrent,
} from 'renderer/features/replay/hooks/useReplayOverlayTaskState';
import { createInterviewReplayStore } from 'main/interviewReplay/InterviewReplayStore';
import { AiTaskRequestController } from '../aiTaskRequestController';
import { createAiTaskPresentationRegistry } from '../aiTaskPresentationStore';
import { streamAiTaskWithDeps } from '../aiTaskStreamExecution';
import { buildInterviewAnswerTaskInput } from '../buildInterviewAnswerTaskInput';
import { prepareAiTaskRequest } from '../aiTaskRequestPreparation';
import { UnifiedAiRequestOrchestrator } from '../aiRequestExecution';
import type { AiRequestDeps } from '../aiRequestFlowTypes';

vi.mock('electron', () => ({ app: { getPath: () => '/mock/userData' } }));

describe('持久化历史与在途摘要组成短期记忆', () => {
  it('第一题仍在流式生成时，第二题立即发送已完整生成的摘要', async () => {
    const db = new Database(':memory:');
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const store = createInterviewReplayStore({ logger, deps: { db } });
    await store.upsertSession({ id: 's', title: '面试', startedAt: 1 });
    await store.upsertCard({
      cardId: 'a',
      interviewId: 's',
      questionText: '前一题',
      summary: '不应读取的旧答案',
      createdAt: 1,
    });
    await store.upsertCard({
      cardId: 'b',
      interviewId: 's',
      questionText: '补充问题',
      createdAt: 2,
    });
    const registry = createAiTaskPresentationRegistry();
    const controller = new AiTaskRequestController({ registry });
    const scope = {
      sessionId: 's',
      cardId: 'a',
      requestId: '1',
      taskType: 'interview-answer',
      target: 'card',
    };
    controller.start({ scope, question: '前一题' });
    controller.markStreaming(1);
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const deps = {
      sessionId: 's',
      cardId: 'a',
      requestId: 1,
      presentationTarget: 'card',
      presentationRegistry: registry,
      logger,
      getAiRequestTimeoutMs: () => 10000,
      getAiStreamPresentationPolicy: () => ({
        enabled: true,
        contentBaseIntervalMs: 10000,
        reasoningBaseIntervalMs: 10000,
      }),
      aiFacade: {
        streamAiTask: (
          _input: unknown,
          onEvent: (event: AiTaskStreamEvent) => void
        ) => {
          emit = onEvent;
          return { cancelMode: 'hard', cancel: vi.fn(), unsubscribe: vi.fn() };
        },
      },
    } as unknown as AiRequestDeps;
    const stream = streamAiTaskWithDeps({
      deps,
      input: { question: '前一题' },
      spec: createInterviewAnswerTaskSpec(),
      onStreamEvent: () => {},
    });
    const repo = new ReplayInterviewCardRepository(() => ({}) as never, {
      readBefore: (sessionId, cardId, limit) =>
        store.listContextCardsBefore(sessionId, cardId, limit),
      captureActiveAnswers: sessionId =>
        captureActiveReplayAnswers([controller], sessionId),
      isActiveAnswer: snapshot =>
        isReplayAnswerSnapshotCurrent([controller], snapshot),
    });
    const nextDeps = {
      sessionId: 's',
      cardId: 'b',
      requestId: 2,
      logger,
      contextAssembler: new DefaultContextAssembler(),
      memoryProvider: {} as never,
      interviewCardRepository: repo,
      getMemoryConfig: () => ({
        shortTermEnabled: true,
        shortTermN: 3,
        longTermEnabled: false,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 10000,
    };
    try {
      emit!({ type: 'text-delta', delta: { text: '{"summary":"还在' } });
      const before = await buildInterviewAnswerTaskInput(nextDeps, '补充问题');
      expect(before.structuredInput.messages).toEqual([
        { role: 'user', content: '前一题' },
        { role: 'user', content: '补充问题' },
      ]);
      const beforePrepared = prepareAiTaskRequest({ spec: createInterviewAnswerTaskSpec(), input: before.structuredInput, resourcePolicy: { inputBudgetTokens: 4096 } });
      const beforeEnvelope = createAiRequestEnvelope({ input: beforePrepared, systemPrompt: '', messagesOverride: beforePrepared.messages });
      const beforeRequest = await buildDashScopeRequest(beforeEnvelope.normalizedMessages, 'qwen-plus');
      expect(beforeRequest.input?.messages?.filter(message => message.role !== 'system').map(message => message.role)).toEqual(['user', 'user']);
      expect((await buildOllamaChatMessages({ envelope: beforeEnvelope })).filter(message => message.role !== 'system').map(message => message.role)).toEqual(['user', 'user']);
      emit!({
        type: 'text-delta',
        delta: { text: '生成","explanation":"详细解释仍在生成' },
      });
      const after = await buildInterviewAnswerTaskInput(nextDeps, '补充问题');
      expect(after.structuredInput.messages).toEqual([
        { role: 'user', content: '前一题' },
        { role: 'assistant', content: '还在生成' },
        { role: 'user', content: '补充问题' },
      ]);
      const prepared = prepareAiTaskRequest({
        spec: createInterviewAnswerTaskSpec(), input: after.structuredInput,
        resourcePolicy: { inputBudgetTokens: 4096 },
      });
      const envelope = createAiRequestEnvelope({ input: prepared, systemPrompt: prepared.systemPrompt ?? '', messagesOverride: prepared.messages });
      const request = await buildDashScopeRequest(envelope.normalizedMessages, 'qwen-plus');
      expect(request.input?.messages?.filter(message => message.role !== 'system').map(message => message.role)).toEqual(['user', 'assistant', 'user']);
      expect(JSON.stringify(request.input?.messages)).toContain('还在生成');
      expect((await buildOllamaChatMessages({ envelope })).filter(message => message.role !== 'system').map(message => message.role)).toEqual(['user', 'assistant', 'user']);
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({
        output: { choices: [{ message: { content: '{"summary":"响应","keyPoints":["要点"],"explanation":"解释"}' } }] },
      }), { status: 200 }));
      try {
        const provider = createDashScopeNativeProvider({
          apiKey: 'mock', baseUrl: 'http://127.0.0.1/mock', model: 'qwen-plus', temperature: 0.2,
          providerId: 'aliyun', displayName: '阿里云',
        });
        await provider.generate({ envelope });
        const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
        expect(JSON.stringify(body.input.messages)).toContain('还在生成');
        const orchestrator = new UnifiedAiRequestOrchestrator({
          ...nextDeps,
          isRequestActive: () => true,
          aiFacade: {
            streamAiTask: (input: any, onEvent: any) => {
              const providerEnvelope = createAiRequestEnvelope({ input, systemPrompt: input.systemPrompt ?? '', messagesOverride: input.messages });
              void provider.generate({ envelope: providerEnvelope }).then(result => onEvent({ type: 'done', result })).catch(error => onEvent({ type: 'error', error }));
              return { cancelMode: 'hard', cancel: vi.fn(), unsubscribe: vi.fn() };
            },
          },
        } as unknown as AiRequestDeps);
        const outcome = await new Promise((resolve, reject) => {
          orchestrator.executeStreamTask({ spec: createInterviewAnswerTaskSpec(), input: after.structuredInput,
            onStreamEvent: event => {
              if (event.type === 'done') resolve(event.outcome);
              if (event.type === 'error') reject(event.error);
            },
          });
        });
        expect(outcome).toMatchObject({ status: 'complete' });
        const taskBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
        expect(JSON.stringify(taskBody.input.messages)).toContain('还在生成');
      } finally {
        fetchMock.mockRestore();
      }
      expect(controller.getState().status).toBe('streaming');
      expect((await store.listContextCardsBefore('s', 'b', 1))[0].summary).toBe(
        '不应读取的旧答案'
      );
      await store.updateCard('s', 'a', { summary: '已经落库的最终摘要' });
      controller.markCompleted(1);
      const reentered = await buildInterviewAnswerTaskInput(
        nextDeps,
        '补充问题'
      );
      expect(reentered.structuredInput.messages).toEqual([
        { role: 'user', content: '前一题' },
        { role: 'assistant', content: '已经落库的最终摘要' },
        { role: 'user', content: '补充问题' },
      ]);
    } finally {
      stream.unsubscribe();
      db.close();
    }
  });
});
