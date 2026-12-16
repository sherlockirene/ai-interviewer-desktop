// TDD Tests for generic token telemetry calculator
import { describe, expect, it } from 'vitest';
import { createTokenTelemetryCalculator } from '../tokenTelemetryCalculator';
import type { AiUsage } from '../types';

describe('tokenTelemetryCalculator', () => {
  describe('createTokenTelemetryCalculator', () => {
    it('只编码完整状态相对上一次新增的后缀', () => {
      const encodedTexts: string[] = [];
      const calculator = createTokenTelemetryCalculator(
        {
          estimatedInputTokens: 50,
          estimatedOutputTokens: 100,
        },
        {
          estimateTokens: (text: string) => {
            encodedTexts.push(text);
            return text.length;
          },
        }
      );

      calculator.observeTextState('First');
      calculator.observeTextState('First version');
      calculator.observeTextState('First version');

      expect(encodedTexts).toEqual(['First', ' version']);
    });

    it('结束时只对完整输出执行一次精确计算', () => {
      const encodedTexts: string[] = [];
      const calculator = createTokenTelemetryCalculator(
        {
          estimatedInputTokens: 50,
          estimatedOutputTokens: 100,
        },
        {
          estimateTokens: (text: string) => {
            encodedTexts.push(text);
            return text.length;
          },
        }
      );

      calculator.observeTextChunk('Answer');
      calculator.observeTextChunk(' text');
      calculator.observeReasoningState('Why');
      encodedTexts.length = 0;

      const finalized = calculator.finalizeOutputTokens();

      expect(encodedTexts).toEqual(['Why\nAnswer text']);
      expect(finalized.actualOutputTokens).toBe('Why\nAnswer text'.length);
    });

    it('完整状态发生非单调替换时不重新编码整段文本', () => {
      const encodedTexts: string[] = [];
      const calculator = createTokenTelemetryCalculator(
        {
          estimatedInputTokens: 50,
          estimatedOutputTokens: 100,
        },
        {
          estimateTokens: (text: string) => {
            encodedTexts.push(text);
            return text.length;
          },
        }
      );

      calculator.observeTextState('Original answer');
      calculator.observeTextState('Replaced answer with more text');

      expect(encodedTexts).toEqual(['Original answer']);
      expect(calculator.snapshot().actualOutputTokens).toBeGreaterThan(
        'Original answer'.length
      );
    });

    it('creates calculator with initial estimated values', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 100,
        estimatedOutputTokens: 200,
      });

      const snapshot = calculator.snapshot();
      expect(snapshot).toMatchObject({
        estimatedInputTokens: 100,
        estimatedOutputTokens: 200,
        source: 'estimated',
      });
      expect(snapshot.actualOutputTokens).toBeUndefined();
    });

    it('calculates tokens for incremental text chunks', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 50,
        estimatedOutputTokens: 100,
      });

      // 中文：增量文本只追加本次收到的内容。
      calculator.observeTextChunk('Hello');
      calculator.observeTextChunk(' world');
      const snapshot = calculator.snapshot();

      expect(snapshot.actualOutputTokens).toBeGreaterThan(0);
      expect(snapshot.source).toBe('estimated');
    });

    it('calculates tokens for complete text state', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 50,
        estimatedOutputTokens: 100,
      });

      // 中文：完整状态模式会替换之前的正文状态。
      calculator.observeTextState('First version');
      const first = calculator.snapshot();

      calculator.observeTextState('First version with more content');
      const second = calculator.snapshot();

      expect(second.actualOutputTokens).toBeGreaterThan(
        first.actualOutputTokens ?? 0
      );
    });

    it('calculates tokens for reasoning state observation', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 50,
        estimatedOutputTokens: 100,
      });

      calculator.observeReasoningState('正在分析...');
      const snapshot = calculator.snapshot();

      // reasoning 应该被计入 output tokens
      expect(snapshot.actualOutputTokens).toBeGreaterThan(0);
    });

    it('switches from chunk mode to state mode cleanly', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 50,
        estimatedOutputTokens: 100,
      });

      // 中文：先观察增量正文。
      calculator.observeTextChunk('Chunk 1');
      calculator.observeTextChunk('Chunk 2');
      const chunkMode = calculator.snapshot();

      // 中文：再观察完整正文状态。
      calculator.observeTextState('Complete answer');
      const stateMode = calculator.snapshot();

      // Both should have valid tokens
      expect(chunkMode.actualOutputTokens).toBeGreaterThan(0);
      expect(stateMode.actualOutputTokens).toBeGreaterThan(0);
    });

    it('uses provider usage when available', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 100,
        estimatedOutputTokens: 200,
      });

      calculator.observeTextChunk('some output');
      calculator.observeReasoningState('some reasoning');

      const providerUsage: AiUsage = {
        unit: 'token',
        quantity: 150,
        inputQuantity: 50,
        outputQuantity: 100,
      };

      const snapshot = calculator.onProviderUsage(providerUsage);

      expect(snapshot.actualInputTokens).toBe(50);
      expect(snapshot.actualOutputTokens).toBe(100);
      expect(snapshot.source).toBe('provider_usage');
    });

    it('prioritizes provider usage over stream estimation', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 100,
        estimatedOutputTokens: 200,
      });

      // 先累积一些流式 token
      calculator.observeTextChunk('流式输出内容');
      const beforeProviderUsage = calculator.snapshot();
      expect(beforeProviderUsage.source).toBe('estimated');

      // 应用 provider usage
      const providerUsage: AiUsage = {
        unit: 'token',
        quantity: 500,
        inputQuantity: 200,
        outputQuantity: 300,
      };

      const afterProviderUsage = calculator.onProviderUsage(providerUsage);

      // Provider usage 应该覆盖流式估算
      expect(afterProviderUsage.actualInputTokens).toBe(200);
      expect(afterProviderUsage.actualOutputTokens).toBe(300);
      expect(afterProviderUsage.source).toBe('provider_usage');
    });

    it('calculates reasoning tokens from full text observations', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 50,
        estimatedOutputTokens: 100,
      });

      // Provider sends full reasoning text each time (not incremental)
      calculator.observeReasoningState('第一步');
      const first = calculator.snapshot();

      calculator.observeReasoningState('第一步，第二步');
      const second = calculator.snapshot();

      // Tokens should increase because full text is longer
      expect(second.actualOutputTokens).toBeGreaterThan(
        first.actualOutputTokens ?? 0
      );
    });
  });

  describe('observeRawResult', () => {
    it('最终 raw result 已精算后再次 finalize 不会重复编码完整文本', () => {
      const encodedTexts: string[] = [];
      const calculator = createTokenTelemetryCalculator(
        {
          estimatedInputTokens: 100,
          estimatedOutputTokens: 200,
        },
        {
          estimateTokens: (text: string) => {
            encodedTexts.push(text);
            return text.length;
          },
        }
      );

      calculator.observeRawResult({
        rawText: '最终结果',
        reasoning: '推理过程',
      });
      calculator.finalizeOutputTokens();

      expect(encodedTexts).toEqual(['推理过程\n最终结果']);
    });

    it('uses raw text for token calculation', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 100,
        estimatedOutputTokens: 200,
      });

      const snapshot = calculator.observeRawResult({
        rawText: 'Raw extraction result with some content here.',
      });

      expect(snapshot.actualOutputTokens).toBeGreaterThan(0);
    });

    it('replaces previous observations with raw result', () => {
      const calculator = createTokenTelemetryCalculator({
        estimatedInputTokens: 100,
        estimatedOutputTokens: 200,
      });

      // First, accumulate some stream content
      calculator.observeTextChunk('Stream chunk 1');
      calculator.observeReasoningState('Some reasoning');

      // Then apply raw result
      const snapshot = calculator.observeRawResult({
        rawText: '完全不同的最终结果',
      });

      expect(snapshot.actualOutputTokens).toBeGreaterThan(0);
    });
  });
});
