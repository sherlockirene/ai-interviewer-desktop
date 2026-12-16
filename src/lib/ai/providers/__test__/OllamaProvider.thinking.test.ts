// Test to verify if Ollama returns duplicated thinking content
import { describe, expect, it, vi } from 'vitest';
import { OllamaAiProvider } from '../ollama/OllamaProvider';

describe('OllamaProvider thinking duplication', () => {
  it('should not duplicate thinking when Ollama returns cumulative values', async () => {
    // This test simulates exact Ollama + DeepSeek R1:8b behavior
    // where thinking field contains cumulative values
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Chunk 1: Initial thinking
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              model: 'deepseek-r1:8b',
              message: {
                role: 'assistant',
                content: '',
                thinking: '分析候选人技能',
              },
              done: false,
            })}\n`
          )
        );
        // Chunk 2: Cumulative thinking (not delta)
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              model: 'deepseek-r1:8b',
              message: {
                role: 'assistant',
                content: '{"summary":"擅长编程"}',
                thinking: '分析候选人技能，包括Python',
              },
              done: false,
            })}\n`
          )
        );
        // Chunk 3: More cumulative thinking
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              model: 'deepseek-r1:8b',
              message: {
                role: 'assistant',
                content: '',
                thinking: '分析候选人技能，包括Python和Lua',
              },
              done: false,
            })}\n`
          )
        );
        // Done chunk
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              model: 'deepseek-r1:8b',
              message: {
                role: 'assistant',
                content: '',
              },
              done: true,
            })}\n`
          )
        );
        controller.close();
      },
    });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'deepseek-r1:8b',
    });

    const deltas: Array<{ reasoning?: string }> = [];
    const onDelta = vi.fn((delta) => {
      deltas.push({
        reasoning: delta.reasoning,
      });
    });

    const result = await provider.generateStream?.(
      { prompt: 'Test question?' },
      onDelta
    );

    // Get all reasoning values
    const reasoningValues = deltas
      .map((d) => d.reasoning)
      .filter((r) => r !== undefined && r !== '');

    // Check for any duplicates (same value appearing consecutively)
    for (let i = 1; i < reasoningValues.length; i++) {
      if (reasoningValues[i] === reasoningValues[i - 1]) {
        throw new Error(`Duplicate consecutive reasoning detected: ${reasoningValues[i]}`);
      }
    }

    // Final reasoning should be correct
    expect(result?.reasoning).toBe('分析候选人技能，包括Python和Lua');

    // 中文：Provider 暴露规范化后的每个原始 reasoning 快照，页面节奏由公共调度器负责。
    expect(reasoningValues).toHaveLength(3);
    expect(reasoningValues[0]).toBe('分析候选人技能');
    expect(reasoningValues[1]).toBe('分析候选人技能，包括Python');
    expect(reasoningValues[2]).toBe('分析候选人技能，包括Python和Lua');

    vi.unstubAllGlobals();
  });

  it('should handle thinking when content is present in same chunk', async () => {
    // This tests the skipDelta path
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Chunk 1: Only thinking
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              model: 'deepseek-r1:8b',
              message: {
                role: 'assistant',
                content: '',
                thinking: '开始思考',
              },
              done: false,
            })}\n`
          )
        );
        // Chunk 2: BOTH thinking AND content (triggers skipDelta)
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({
              model: 'deepseek-r1:8b',
              message: {
                role: 'assistant',
                content: '{"summary":"结果"}',
                thinking: '开始思考过程',
              },
              done: false,
            })}\n`
          )
        );
        controller.close();
      },
    });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const provider = new OllamaAiProvider({
      baseUrl: 'http://localhost:11434',
      model: 'deepseek-r1:8b',
    });

    const deltas: Array<{ reasoning?: string; text?: string }> = [];
    const onDelta = vi.fn((delta) => {
      deltas.push({
        reasoning: delta.reasoning,
        text: delta.text,
      });
    });

    const result = await provider.generateStream?.(
      { prompt: 'Test?' },
      onDelta
    );

    // Count reasoning deltas
    const reasoningDeltas = deltas.filter((d) => d.reasoning !== undefined);

    // Should have exactly 2 reasoning deltas
    expect(reasoningDeltas).toHaveLength(2);

    // Values should be correct
    expect(reasoningDeltas[0].reasoning).toBe('开始思考');
    expect(reasoningDeltas[1].reasoning).toBe('开始思考过程');

    // Final reasoning should be correct
    expect(result?.reasoning).toBe('开始思考过程');

    vi.unstubAllGlobals();
  });
});
