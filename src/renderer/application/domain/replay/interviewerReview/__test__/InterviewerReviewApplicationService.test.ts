import { describe, expect, it, vi } from 'vitest';

import { InterviewerReviewApplicationService } from '../InterviewerReviewApplicationService';
import type { ReplayAiRuntime } from '../../core/ai/replayAiRuntime';

vi.mock('lib/debug/aiTaskDebug', async importOriginal => {
  const actual = await importOriginal<typeof import('lib/debug/aiTaskDebug')>();
  return {
    ...actual,
    writeAiTaskDebugFile: vi.fn().mockResolvedValue(undefined),
  };
});

import { writeAiTaskDebugFile } from 'lib/debug/aiTaskDebug';

const createRuntime = (rawText: string): ReplayAiRuntime => ({
  aiFacade: {
    executeAiTask: vi.fn(async input => ({
      rawText,
      answer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      requestMeta: input.requestMeta,
    })),
    cancelAiTask: vi.fn(),
  },
  contextAssembler: {
    assembleAsMessages: vi.fn(),
    assembleStructured: vi.fn(),
    assemble: vi.fn(),
  },
  memoryProvider: {
    search: vi.fn(),
    write: vi.fn(),
  },
  getMemoryConfig: () => ({
    shortTermEnabled: false,
    longTermEnabled: false,
    shortTermN: 0,
    longTermTopK: 0,
  }),
  getAiRequestTimeoutMs: () => 10000,
});

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

describe('InterviewerReviewApplicationService', () => {
  it('关闭面试上下文时不将会话资料发送给下一题模型', async () => {
    const runtime = createRuntime(JSON.stringify({ questionText: '下一题', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '解释' }, rationale: '原因', evaluationFocus: ['重点'], difficulty: 'intermediate' }));
    runtime.getInterviewContext = () => ({ enabled: false, promptContext: '当前页面其他会话' });
    const service = new InterviewerReviewApplicationService({ runtime, logger: createLogger(), getCards: () => [] });
    const delivery = await service.suggestNextQuestion({ sessionId: 's1', cardId: 'q1', questionText: '问题', candidateAnswerText: '回答', nextQuestionIntent: 'follow_up', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '解释' }, interviewContext: '本场简历岗位' });
    expect(JSON.stringify(vi.mocked(runtime.aiFacade.executeAiTask!).mock.calls[0])).not.toContain('本场简历岗位');
    expect(delivery.contextUsage?.interviewContext).toBe(false);
    await delivery.discard();
  });
  it('模拟首题也显示知识库未启用', async () => {
    const runtime = createRuntime(JSON.stringify({ questionText: '问题', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '解释' }, rationale: '原因', evaluationFocus: ['重点'], difficulty: 'intermediate' }));
    const service = new InterviewerReviewApplicationService({ runtime, logger: createLogger(), getCards: () => [] });
    const delivery = await service.generateMockQuestion({ sessionId: 's1', difficulty: 'standard' });
    expect(delivery.contextUsage?.knowledgeStatus).toBe('disabled');
    await delivery.discard();
  });
  it('区分知识检索关闭、无结果和检索失败', async () => {
    const raw = JSON.stringify({ questionText: '下一题', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '解释' }, rationale: '原因', evaluationFocus: ['重点'], difficulty: 'intermediate' });
    const runtime = createRuntime(raw);
    const service = new InterviewerReviewApplicationService({ runtime, logger: createLogger(), getCards: () => [] });
    const input = { sessionId: 's1', cardId: 'q1', questionText: '当前问题', candidateAnswerText: '回答', nextQuestionIntent: 'follow_up' as const, referenceAnswer: { summary: '参考', keyPoints: ['要点'], explanation: '解释' } };
    const disabled = await service.suggestNextQuestion(input);
    expect(disabled.contextUsage?.knowledgeStatus).toBe('disabled');
    await disabled.discard();
    runtime.getMemoryConfig = () => ({ shortTermEnabled: false, shortTermN: 0, longTermEnabled: true, longTermTopK: 2, knowledgeBaseIds: ['kb'] });
    vi.mocked(runtime.contextAssembler.assembleStructured!).mockResolvedValue({ question: '', prompt: '', context: '' });
    const empty = await service.suggestNextQuestion(input);
    expect(empty.contextUsage?.knowledgeStatus).toBe('empty');
    await empty.discard();
    vi.mocked(runtime.contextAssembler.assembleStructured!).mockImplementation(async ({ metadata }) => { metadata?.setLongTermDegradedReason?.('timeout'); return { question: '', prompt: '', context: '' }; });
    const failed = await service.suggestNextQuestion(input);
    expect(failed.contextUsage?.knowledgeStatus).toBe('degraded');
    await failed.discard();
  });
  it('短期记忆一轮包含上一轮，当前题另行提供', async () => {
    const runtime = createRuntime(JSON.stringify({ questionText: '下一题', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '解释' }, rationale: '原因', evaluationFocus: ['重点'], difficulty: 'intermediate' }));
    runtime.getMemoryConfig = () => ({ shortTermEnabled: true, shortTermN: 1, longTermEnabled: false, longTermTopK: 0 });
    const service = new InterviewerReviewApplicationService({ runtime, logger: createLogger(), getCards: () => [], getCandidateHistory: async () => [{ cardId: 'old', questionText: '旧问题', candidateAnswerText: '旧回答' }, { cardId: 'current', questionText: '最新问题', candidateAnswerText: '最新回答' }] });
    const delivery = await service.suggestNextQuestion({ sessionId: 's1', cardId: 'current', questionText: '最新问题', candidateAnswerText: '最新回答', nextQuestionIntent: 'follow_up', referenceAnswer: { summary: '参考', keyPoints: ['要点'], explanation: '解释' } });
    expect(delivery.contextUsage).toMatchObject({ shortTermTurns: 2, details: { shortTerm: [{ question: '旧问题', answer: '旧回答' }, { question: '最新问题', answer: '最新回答' }] } });
    const payload = JSON.stringify(vi.mocked(runtime.aiFacade.executeAiTask!).mock.calls[0]);
    expect(payload).toContain('旧问题');
    await delivery.discard();
  });
  it('独立出题根据记忆设置使用同会话的真实历史回答和检索知识', async () => {
    const runtime = createRuntime(JSON.stringify({ questionText: '下一题', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '解释' }, rationale: '原因', evaluationFocus: ['重点'], difficulty: 'intermediate' }));
    runtime.getMemoryConfig = () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: true, longTermTopK: 2, knowledgeBaseIds: ['kb-1'] });
    vi.mocked(runtime.contextAssembler.assembleStructured!).mockImplementation(async ({ metadata }) => {
      metadata?.setLongTermChunks?.(['相关知识正文']);
      metadata?.setLongTermDetails?.([{ source: '知识.md', score: 0.87 }]);
      return { question: '题目', prompt: '', context: '相关知识正文' };
    });
    const service = new InterviewerReviewApplicationService({ runtime, logger: createLogger(), getCards: () => [], getCandidateHistory: async () => [
      { cardId: 'past', questionText: '上一个问题', candidateAnswerText: '真实历史回答' },
      { cardId: 'current', questionText: '当前问题', candidateAnswerText: '当前回答' },
      { cardId: 'future', questionText: '后续问题', candidateAnswerText: '后续回答' },
    ] });
    const delivery = await service.suggestNextQuestion({ sessionId: 's1', cardId: 'current', questionText: '当前问题', candidateAnswerText: '当前回答', nextQuestionIntent: 'follow_up', referenceAnswer: { summary: '参考摘要', keyPoints: ['参考要点'], explanation: '参考解释' }, questionContext: { difficulty: 'challenge', evaluationSummary: '评分摘要' } });
    expect(delivery.contextUsage).toMatchObject({ shortTermTurns: 2, knowledgeChunks: 1, details: { shortTerm: [{ question: '上一个问题', answer: '真实历史回答' }, { question: '当前问题', answer: '当前回答' }], knowledge: [{ content: '相关知识正文', source: '知识.md', score: 0.87 }] } });
    await delivery.discard();
    const payload = JSON.stringify(vi.mocked(runtime.aiFacade.executeAiTask!).mock.calls[0]);
    expect(payload).toContain('真实历史回答');
    expect(payload).toContain('相关知识正文');
    expect(payload).toContain('评分摘要');
    expect(payload).toContain('本次难度：挑战');
    expect(payload).not.toContain('后续回答');
    expect(runtime.contextAssembler.assembleStructured).toHaveBeenCalledWith(expect.objectContaining({ longTermEnabled: true, knowledgeBaseIds: ['kb-1'] }));
  });
  it('executes standalone next-question suggestion through shared raw-result AI path', async () => {
    const runtime = createRuntime(
      JSON.stringify({
        questionText: 'React.memo 与 useMemo 的边界分别是什么？',
        referenceAnswer: {
          summary: '一个缓存组件渲染，一个缓存计算结果。',
          keyPoints: ['组件渲染', '计算结果'],
          explanation: '应结合 props 稳定性说明使用边界。',
        },
        rationale: '沿着缓存机制继续区分能力边界。',
        evaluationFocus: ['概念边界', '适用场景'],
        difficulty: 'intermediate',
      })
    );
    const service = new InterviewerReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    }) as InterviewerReviewApplicationService & {
      /** 测试期望的独立换题入口。 */
      suggestNextQuestion: (input: {
        sessionId: string;
        cardId: string;
        questionText: string;
        referenceAnswer: {
          summary: string;
          keyPoints: string[];
          explanation: string;
        };
        candidateAnswerText: string;
        nextQuestionIntent: 'follow_up' | 'change_topic';
      }) => Promise<unknown>;
    };

    const delivery = await service.suggestNextQuestion({
      sessionId: 'session-1',
      cardId: 'card-1',
      questionText: '解释 useMemo',
      referenceAnswer: {
        summary: '缓存计算',
        keyPoints: ['依赖变化'],
        explanation: '适合昂贵计算',
      },
      candidateAnswerText: 'useMemo 可以缓存计算。',
      nextQuestionIntent: 'follow_up',
    });
    await delivery.discard();

    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'interviewer-next-question-suggestion',
          scopeKey:
            'interviewer-next-question-suggestion:session:session-1:card:card-1',
        }),
        resourcePolicy: expect.objectContaining({
          latencyClass: 'interactive',
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
          inputEstimateScope: 'text_only',
          estimatedInputTokens: expect.any(Number),
          contextWindowTokens: expect.any(Number),
        }),
        outputJsonSchema: expect.objectContaining({ type: 'object' }),
      }),
      expect.any(Object)
    );
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({
          taskType: 'interviewer-next-question-suggestion',
        }),
        interpretation: expect.objectContaining({
          parsedResult: expect.objectContaining({
            questionText: 'React.memo 与 useMemo 的边界分别是什么？',
          }),
        }),
      })
    );
  });

  it('executes candidate assessment through shared raw-result AI path', async () => {
    const runtime = createRuntime(
      JSON.stringify({
        assessment: {
          correctness: 'partial',
          score: 72,
          summary: '理解基本概念',
          strengths: ['答出缓存'],
          weaknesses: ['缺少依赖说明'],
          gapAnalysis: '没有说明依赖数组',
          followUpAdvice: ['追问依赖变化'],
          capabilityScores: [
            { name: 'React', score: 70, evidence: '答出 useMemo' },
          ],
          riskFlags: ['边界不足'],
          suggestedDecision: 'follow_up',
        },
        nextQuestion: {
          questionText: 'useMemo 和 React.memo 有什么区别？',
          referenceAnswer: {
            summary: '一个缓存值，一个缓存组件渲染',
            keyPoints: ['useMemo', 'React.memo'],
            explanation: '适用对象不同',
          },
          rationale: '继续考察性能优化边界',
          evaluationFocus: ['概念边界', '适用场景'],
          difficulty: 'intermediate',
        },
      })
    );
    const service = new InterviewerReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    const result = await service.assessCandidateAnswer({
      sessionId: 'session-1',
      cardId: 'card-1',
      questionText: '解释 useMemo',
      referenceAnswer: {
        summary: '缓存计算',
        keyPoints: ['依赖变化'],
        explanation: '适合昂贵计算',
      },
      candidateAnswerText: 'useMemo 可以缓存计算。',
    });

    expect(result.outcome).toMatchObject({
      status: 'complete',
      result: { assessment: { score: 72 } },
    });
    await result.discard();
    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'interviewer-candidate-assessment',
          scopeKey:
            'interviewer-candidate-assessment:session:session-1:card:card-1',
        }),
        resourcePolicy: expect.objectContaining({
          latencyClass: 'background',
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
          inputEstimateScope: 'text_only',
          estimatedInputTokens: expect.any(Number),
          contextWindowTokens: expect.any(Number),
        }),
        outputJsonSchema: expect.objectContaining({
          type: 'object',
          required: ['assessment'],
        }),
      }),
      expect.any(Object)
    );
    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({
          taskType: 'interviewer-candidate-assessment',
        }),
        rawInput: expect.stringContaining('解释 useMemo'),
        rawOutput: expect.stringContaining('理解基本概念'),
        interpretation: expect.objectContaining({
          parsedResult: expect.objectContaining({
            assessment: expect.objectContaining({ score: 72 }),
          }),
        }),
        promptDiagnostics: expect.objectContaining({
          taskType: 'interviewer-candidate-assessment',
          promptContractVersion: 'candidate-assessment-v5',
          systemPromptPresent: true,
          systemPromptLength: expect.any(Number),
          systemPromptHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          resourcePolicy: expect.objectContaining({
            final: expect.objectContaining({ latencyClass: 'background' }),
            estimatedInputTokens: expect.any(Number),
          }),
        }),
      })
    );
    const debugPayload = vi.mocked(writeAiTaskDebugFile).mock.calls.at(-1)?.[0];
    expect(debugPayload).not.toHaveProperty('systemPrompt');
  });

  it('面试官分析失败 debug 保留统一任务阶段和原错误字段', async () => {
    const runtime = createRuntime('{}');
    const error = Object.assign(new Error('schema failed'), {
      code: 'invalid_ai_result',
      reason: 'invalid_candidate_assessment',
      aiTaskPhase: 'task_schema',
    });
    vi.mocked(runtime.aiFacade.executeAiTask!).mockRejectedValueOnce(error);
    const service = new InterviewerReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    const delivery = await service.assessCandidateAnswer({
      sessionId: 'session-debug-error',
      cardId: 'card-debug-error',
      questionText: '解释 useMemo',
      referenceAnswer: {
        summary: '缓存计算',
        keyPoints: ['依赖变化'],
        explanation: '适合昂贵计算',
      },
      candidateAnswerText: 'useMemo 可以缓存计算。',
    });
    expect(delivery.outcome).toEqual({
      status: 'failed',
      error,
      requestContext: {
        taskType: 'interviewer-candidate-assessment',
        scopeKey:
          'interviewer-candidate-assessment:session:session-debug-error:card:card-debug-error',
      },
    });
    await delivery.discard();

    expect(writeAiTaskDebugFile).toHaveBeenCalledWith(
      expect.objectContaining({
        requestContext: expect.objectContaining({
          taskType: 'interviewer-candidate-assessment',
        }),
        error: {
          name: 'Error',
          message: 'schema failed',
          code: 'invalid_ai_result',
          reason: 'invalid_candidate_assessment',
          aiTaskPhase: 'task_schema',
        },
      })
    );
  });

  it('executes session assessment with shared background policy and schema', async () => {
    const runtime = createRuntime(
      JSON.stringify({
        overallSummary: '本轮证据支持继续考察。',
        competencyThemes: [],
        riskStatus: 'insufficient',
        riskThemes: [],
        recommendation: {
          decision: 'unknown',
          rationale: '证据不足。',
          supportingCardIds: [],
          reservations: ['需要更多回答'],
        },
        nextRoundPlan: [],
      })
    );
    const service = new InterviewerReviewApplicationService({
      runtime,
      logger: createLogger(),
      getCards: () => [],
    });

    const delivery = await service.reviewSession({
      sessionId: 'session-1',
      aggregate: { validCardCount: 1, overallScore: 70 } as never,
      assessedCards: [],
      excludedCards: [],
    });
    await delivery.discard();

    expect(runtime.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'interviewer-session-review',
        }),
        resourcePolicy: expect.objectContaining({
          latencyClass: 'background',
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
          inputEstimateScope: 'text_only',
          estimatedInputTokens: expect.any(Number),
          contextWindowTokens: expect.any(Number),
        }),
        outputJsonSchema: expect.objectContaining({
          type: 'object',
          required: [
            'overallSummary',
            'competencyThemes',
            'riskStatus',
            'riskThemes',
            'recommendation',
            'nextRoundPlan',
          ],
        }),
      }),
      expect.any(Object)
    );
  });
});
