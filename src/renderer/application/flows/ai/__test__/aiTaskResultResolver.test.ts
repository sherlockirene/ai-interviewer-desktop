import { describe, expect, it } from 'vitest';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiProviderTransportResult } from 'lib/ai/types';
import { createAiCancellationError, createAiTimeoutError } from '../aiRequestErrors';
import {
  extractAiTaskPartialRecoveryInput,
  resolveAiTaskResolution,
  resolveAiTaskTerminalReason,
  tryRecoverAiTaskOutcome,
} from '../aiTaskResultResolver';

type TestTaskSpec = AiTaskSpec<
  { question: string },
  { question: string },
  AiProviderTransportResult,
  { text: string }
>;

const createTestSpec = (): TestTaskSpec => ({
  taskType: 'interview-answer',
  composeRequest: input => input,
  resultContract: {
    resolve: rawResult => ({
      result: { text: rawResult.rawText },
      state: 'complete',
    }),
    recoverPartial: input => ({
      result: { text: input.rawText },
      state: 'partial',
    }),
  },
});

describe('aiTaskResultResolver', () => {
  it('从流式错误快照提取可恢复的原始内容', () => {
    expect(
      extractAiTaskPartialRecoveryInput({
        streamDebug: {
          accumulatedContent: '已收到的内容',
          reasoning: '推理过程',
        },
      })
    ).toEqual({ rawText: '已收到的内容', reasoning: '推理过程' });
  });

  it('按公共错误类型解析终止原因', () => {
    expect(resolveAiTaskTerminalReason(createAiTimeoutError('total'))).toBe(
      'timeout'
    );
    expect(resolveAiTaskTerminalReason(createAiCancellationError())).toBe(
      'cancelled'
    );
    expect(resolveAiTaskTerminalReason(new Error('网络失败'))).toBe(
      'transport_error'
    );
  });

  it('只通过 TaskSpec 的 recoverPartial 生成可交付的 partial', () => {
    expect(
      tryRecoverAiTaskOutcome({
        spec: createTestSpec(),
        input: { rawText: '已收到的内容' },
        terminalReason: 'cancelled',
      })
    ).toEqual({
      status: 'partial',
      result: { text: '已收到的内容' },
      terminalReason: 'cancelled',
    });
  });

  it('完整结果解析只调用 TaskSpec 的 resultContract', () => {
    expect(
      resolveAiTaskResolution(createTestSpec(), { rawText: '完整内容' })
    ).toEqual({ result: { text: '完整内容' }, state: 'complete' });
  });
});
