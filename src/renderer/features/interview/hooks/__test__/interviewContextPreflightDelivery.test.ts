// 中文：真实预算预检、公共流交付与提取页面状态的闭环回归。
import { describe, expect, it, vi } from 'vitest';
import { createInterviewContextJobTaskSpec, createInterviewContextResumeTaskSpec } from 'lib/ai/taskSpecs/interviewContextTaskSpecs';
import { AiTaskDeliveryExecutor } from 'renderer/application/flows/ai/aiTaskDeliveryExecutor';
import type { AiTaskDeliveryExecutionPort } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import { streamAiTaskWithDeps } from 'renderer/application/flows/ai/aiTaskStreamExecution';
import { createAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { createSessionUiState } from '../interviewContextSessionState';
import { startInterviewContextSideExtraction } from '../interviewContextExtractionSideStream';

describe('上下文提取预检失败的真实交付链', () => {
  it.each(['resume', 'job'] as const)('%s 超限不出站且退出提取中并允许重试', async target => {
    let ui = createSessionUiState();
    let requestId = 0;
    const registry = createAiTaskUserFacingStateRegistry();
    const terminal = vi.fn();
    const unsubscribe = registry.subscribeTerminal(terminal);
    const externalStream = vi.fn();
    const persist = vi.fn(async () => true);
    const handle = vi.fn();
    const executor = new AiTaskDeliveryExecutor({
      executeStreamTask: request => streamAiTaskWithDeps({
        ...request,
        deps: {
          requestId: request.requestId,
          aiFacade: { streamAiTask: externalStream },
          userFacingStateRegistry: registry,
        } as never,
      }),
    } as AiTaskDeliveryExecutionPort, registry);
    /** 中文：只替代外部启动装配，内部使用真实 TaskSpec、预算、流执行和 Delivery。 */
    const start = (callbacks: Parameters<NonNullable<Parameters<typeof startInterviewContextSideExtraction>[0]['startResumeStream']>>[0]) => {
      const session = executor.executeStreamTask({
        request: {
          spec: target === 'resume' ? createInterviewContextResumeTaskSpec() : createInterviewContextJobTaskSpec(),
          input: { text: callbacks.text, requestMeta: callbacks.requestMeta },
          requestId: callbacks.requestId,
          sessionId: callbacks.sessionId,
          presentationTarget: target,
          resourcePolicy: { generationLimitScope: 'total', maxOutputTokens: 8192, inputBudgetTokens: 1 },
          onLifecycle: callbacks.onLifecycle,
        } as never,
        handler: {
          handle: async delivery => {
            handle(delivery.outcome);
            if (delivery.outcome.status === 'failed') {
              await callbacks.onError?.(delivery.outcome.error, undefined, undefined, delivery as never);
            }
          },
        },
      });
      return session;
    };
    const run = () => startInterviewContextSideExtraction({
      target,
      sessionId: 'preflight-session',
      currentContext: { resume: { rawText: '' }, jobDescription: { rawText: '' } },
      currentTargetRequestId: target === 'resume' ? ui.activeResumeRequestId : ui.activeJobRequestId,
      draftText: '必须完整保留的业务输入',
      nextRequestId: () => ++requestId,
      isCurrentRequest: (_session, currentTarget, id) => (currentTarget === 'resume' ? ui.activeResumeRequestId : ui.activeJobRequestId) === id,
      updateSessionUiState: (_session, update) => { ui = update(ui); },
      applyContextOverride: vi.fn(),
      persistContext: persist,
      getSessionSnapshot: () => undefined,
      startResumeStream: start,
      startJobStream: start as never,
      normalizeResumeInfo: vi.fn(),
      normalizeJobDescriptionInfo: vi.fn(),
    });
    await run();
    await vi.waitFor(() => expect(target === 'resume' ? ui.resumeStatus : ui.jobStatus).toBe('error'));
    expect(target === 'resume' ? ui.activeResumeRequestId : ui.activeJobRequestId).toBeNull();
    expect(target === 'resume' ? ui.jobStatus : ui.resumeStatus).toBe('idle');
    expect(handle).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed', error: expect.objectContaining({ code: 'ai_context_budget_exceeded' }) }));
    expect(handle.mock.calls[0][0].error).toMatchObject({ budgetDiagnostics: { estimateScope: 'core_input', budgetTokens: 1, maxOutputTokens: 8192, limitingFactor: 'input_budget' } });
    expect(externalStream).not.toHaveBeenCalled();
    expect(terminal).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1); // 中文：仅保存输入草稿，不提交失败的 AI 结果。
    await run();
    await vi.waitFor(() => expect(handle).toHaveBeenCalledTimes(2));
    expect(requestId).toBe(2);
    expect(externalStream).not.toHaveBeenCalled();
    expect(terminal).toHaveBeenCalledTimes(2);
    unsubscribe();
  });
});
