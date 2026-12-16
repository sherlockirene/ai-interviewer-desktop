// 通用增量 token counter 测试：固定增量复杂度和最终精算语义。

import { describe, expect, it, vi } from 'vitest';
import { createIncrementalTextTokenCounter } from '../incrementalTextTokenCounter';

const createHarness = () => {
  const estimateTokens = vi.fn((text: string) => text.length);
  return {
    counter: createIncrementalTextTokenCounter({ estimateTokens }),
    estimateTokens,
  };
};

describe('createIncrementalTextTokenCounter', () => {
  it('追加流式文本时只编码新增文本块', () => {
    const { counter, estimateTokens } = createHarness();

    counter.appendChunk('Answer');
    counter.appendChunk(' text');

    expect(estimateTokens.mock.calls).toEqual([['Answer'], [' text']]);
    expect(counter.snapshot()).toEqual({ text: 'Answer text', tokens: 11 });
  });

  it('完整状态增长时只编码后缀且重复状态零计算', () => {
    const { counter, estimateTokens } = createHarness();

    counter.observeState('First');
    counter.observeState('First version');
    counter.observeState('First version');

    expect(estimateTokens.mock.calls).toEqual([['First'], [' version']]);
    expect(counter.snapshot()).toEqual({ text: 'First version', tokens: 13 });
  });

  it('非单调替换复用既有 token 密度而不重新编码整段', () => {
    const { counter, estimateTokens } = createHarness();

    counter.observeState('Original');
    counter.observeState('Replacement text');

    expect(estimateTokens).toHaveBeenCalledTimes(1);
    expect(counter.snapshot()).toEqual({
      text: 'Replacement text',
      tokens: 'Replacement text'.length,
    });
  });

  it('最终阶段只对当前完整文本精算一次', () => {
    const { counter, estimateTokens } = createHarness();
    counter.appendChunk('Answer');
    counter.appendChunk(' text');
    estimateTokens.mockClear();

    const snapshot = counter.finalize();

    expect(estimateTokens).toHaveBeenCalledWith('Answer text');
    expect(estimateTokens).toHaveBeenCalledTimes(1);
    expect(snapshot).toEqual({ text: 'Answer text', tokens: 11 });
  });

  it('最终替换和重置会清理旧增量状态', () => {
    const { counter, estimateTokens } = createHarness();
    counter.appendChunk('Old');
    estimateTokens.mockClear();

    expect(counter.replaceFinal('Final result')).toEqual({
      text: 'Final result',
      tokens: 12,
    });
    expect(estimateTokens).toHaveBeenCalledWith('Final result');

    counter.reset();
    expect(counter.snapshot()).toEqual({ text: '', tokens: 0 });
  });
});
