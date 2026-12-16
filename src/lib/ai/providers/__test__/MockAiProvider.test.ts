import { describe, expect, it, vi } from 'vitest';

import { MockAiProvider } from '../MockAiProvider';

describe('MockAiProvider transport boundary', () => {
  it('returns deterministic raw content without a structured answer field', async () => {
    const provider = new MockAiProvider({
      rawText: '{"task":"plan","items":["item"]}',
    });

    const result = await provider.generate({ prompt: '生成计划' });

    expect(result.rawText).toBe('{"task":"plan","items":["item"]}');
    expect(result.completion).toEqual({ state: 'completed' });
    expect(result).not.toHaveProperty('answer');
  });

  it('emits one raw text delta for deterministic stream tests', async () => {
    const provider = new MockAiProvider({
      rawText: '{"task":"answer","content":"raw"}',
    });
    const onDelta = vi.fn();

    const result = await provider.generateStream?.(
      { prompt: '生成计划' },
      onDelta
    );

    expect(onDelta).toHaveBeenCalledWith({
      text: '{"task":"answer","content":"raw"}',
    });
    expect(result?.rawText).toBe('{"task":"answer","content":"raw"}');
    expect(result?.completion).toEqual({ state: 'completed' });
    expect(result).not.toHaveProperty('answer');
  });
});
