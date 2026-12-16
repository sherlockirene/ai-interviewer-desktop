import { describe, expect, it, vi } from 'vitest';
import type { AiTaskStreamEvent } from 'lib/ai/types';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import type { AiRequestDeps } from '../aiRequestFlowTypes';
import { createAiTaskPresentationRegistry } from '../aiTaskPresentationStore';
import { AiTaskRequestController } from '../aiTaskRequestController';
import { streamAiTaskWithDeps } from '../aiTaskStreamExecution';

describe('流式回答短期上下文', () => {
  it('预算裁剪后只提示一次且不泄露资料正文', () => {
    const onContextBudgetTrimmed = vi.fn();
    const deps = {
      requestId: 1, logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      getAiRequestTimeoutMs: () => 10000, onContextBudgetTrimmed,
      aiFacade: { streamAiTask: () => ({ cancelMode: 'hard', cancel: vi.fn(), unsubscribe: vi.fn() }) },
    } as unknown as AiRequestDeps;
    const session = streamAiTaskWithDeps({
      deps, spec: createInterviewAnswerTaskSpec(),
      input: { question: '当前', shortTermMessageCount: 2, messages: [
        { role: 'user', content: '很长的历史问题'.repeat(200) },
        { role: 'assistant', content: '历史摘要' }, { role: 'user', content: '当前' },
      ] },
      resourcePolicy: { inputBudgetTokens: 100 }, onStreamEvent: () => {},
    });
    expect(onContextBudgetTrimmed).toHaveBeenCalledWith({ removedShortTermTurns: 1, removedLongTermBlocks: 0 });
    session.unsubscribe();
  });
  it('即使页面交付节流，后续请求仍可读取刚完成的摘要正文', () => {
    const registry = createAiTaskPresentationRegistry();
    const controller = new AiTaskRequestController({ registry });
    const scope = {
      sessionId: 'session-1',
      cardId: 'card-1',
      requestId: '1',
      taskType: 'interview-answer',
      target: 'card',
    };
    controller.start({ scope, question: '第一题' });
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const deps = {
      sessionId: 'session-1',
      cardId: 'card-1',
      requestId: 1,
      presentationTarget: 'card',
      presentationRegistry: registry,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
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
    const session = streamAiTaskWithDeps({
      deps,
      input: { question: '第一题' },
      spec: createInterviewAnswerTaskSpec(),
      onStreamEvent: () => {},
    });
    expect(emit).toBeDefined();
    emit!({ type: 'text-delta', delta: { text: '{"summary":"摘要' } });
    emit!({
      type: 'text-delta',
      delta: { text: '已完成","explanation":"解释仍在生成' },
    });
    expect(controller.getContextRawText()).toBe(
      '{"summary":"摘要已完成","explanation":"解释仍在生成'
    );
    session.unsubscribe();
  });
});
