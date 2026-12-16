// 失败的原始流不是可用结果，必须保留直接重试入口。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ContextExtractionStateView } from '../ContextExtractionStateView';

afterEach(cleanup);
it('空对象流失败时显示错误和重试，而非部分成功', () => {
  const retry = vi.fn();
  const { container } = render(<ContextExtractionStateView entity="job" phase="error" streamText="{}" onRetry={retry} />);
  expect(container.querySelector('[data-context-error-state]')).not.toBeNull();
  expect(container.querySelector('[data-context-error-state]')?.className).not.toContain('min-h-[420px]');
  expect(container.querySelector('[data-context-partial-notice]')).toBeNull();
  const button = container.querySelector('[data-context-retry]') as HTMLButtonElement;
  fireEvent.click(button);
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.queryByText('{}')).toBeNull();
});

it('重试失败保留上次有效结果并允许再次提取', () => {
  const retry = vi.fn();
  const { container } = render(<ContextExtractionStateView entity="job" phase="error" structuredInfo={{ title: '工程师' }} onRetry={retry} />);
  expect(container.querySelector('[data-context-result-state]')).not.toBeNull();
  const button = container.querySelector('[data-context-retry]') as HTMLButtonElement;
  expect(button).not.toBeNull();
  fireEvent.click(button);
  expect(retry).toHaveBeenCalledOnce();
});

it('思考流同样使用紧凑可跟随的输出框', () => {
  const { container } = render(<ContextExtractionStateView entity="resume" phase="loading" streamReasoning="正在分析" />);
  expect(container.querySelector('[data-context-reasoning-output] pre')?.className).toContain('max-h-[200px]');
});

it('首字延迟不展示原始浮点噪声', () => {
  const { container } = render(<ContextExtractionStateView entity="job" phase="loading" performance={{ totalDurationMs: 60000, firstTokenLatencyMs: 54908.064999, streamDeltaCount: 1, streamFallbackOccurred: false }} />);
  const value = container.querySelector('[data-context-token-values]')?.textContent ?? '';
  expect(value).not.toContain('54908.064999');
  expect(value).toContain('54.9');
});
