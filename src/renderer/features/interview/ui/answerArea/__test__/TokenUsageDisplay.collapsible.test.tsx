// Tests for TokenUsageDisplay with collapsible panel showing performance metrics.
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TokenUsageDisplay } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';

describe('TokenUsageDisplay collapsible panel', () => {
  const mockUsage = {
    input: 300,
    output: 700,
  };

  const mockProvider = { id: 'openai', displayName: 'OpenAI' };

  const mockPerformance: AiPerformanceMetrics = {
    totalDurationMs: 1200,
    firstTokenLatencyMs: 250,
    lastDeltaAt: 1712345678900,
    streamDeltaCount: 15,
    streamFallbackOccurred: false,
    promptTokens: 300,
  };

  afterEach(() => {
    cleanup();
  });

  it('should render basic usage info when collapsed', () => {
    render(
      <TokenUsageDisplay
        usage={mockUsage}
        provider={mockProvider}
        performance={mockPerformance}
      />
    );

    // 【红测】验证基本token信息显示
    expect(screen.getByText(/OpenAI/)).toBeInTheDocument();
    expect(screen.getByText(/300/)).toBeInTheDocument();
    expect(screen.getByText(/700/)).toBeInTheDocument();
  });

  it('should toggle performance details when clicking expand button', () => {
    render(
      <TokenUsageDisplay
        usage={mockUsage}
        provider={mockProvider}
        performance={mockPerformance}
      />
    );

    // Initially collapsed - performance details not visible
    expect(screen.queryByText(/1200ms/)).not.toBeInTheDocument();
    expect(screen.queryByText(/250ms/)).not.toBeInTheDocument();

    // Click expand button (find by text content)
    const expandButton = screen.getByText('Details');
    fireEvent.click(expandButton);

    // 【红测】验证 performance 详情显示
    expect(screen.getByText(/1200ms/)).toBeInTheDocument();
    expect(screen.getByText(/250ms/)).toBeInTheDocument();
    expect(screen.getByText(/15/)).toBeInTheDocument();
    expect(screen.getByText(/Fallback/i)).toBeInTheDocument();
  });

  it('should display fallback status correctly', () => {
    const fallbackPerformance: AiPerformanceMetrics = {
      totalDurationMs: 800,
      firstTokenLatencyMs: 100,
      streamDeltaCount: 5,
      streamFallbackOccurred: true,
    };

    render(
      <TokenUsageDisplay
        usage={mockUsage}
        provider={mockProvider}
        performance={fallbackPerformance}
      />
    );

    const expandButton = screen.getByText('Details');
    fireEvent.click(expandButton);

    // 【红测】验证 fallback 状态显示为 Yes
    const fallbackRow = screen.getByText('Fallback:').closest('div');
    expect(fallbackRow).toHaveTextContent('Yes');
  });

  it('should work without performance data (backward compatibility)', () => {
    render(
      <TokenUsageDisplay
        usage={mockUsage}
        provider={mockProvider}
      />
    );

    // 【红测】验证没有 performance 时不显示 expand 按钮
    expect(screen.queryByRole('button', { name: /details/i })).not.toBeInTheDocument();
    expect(screen.getByText(/OpenAI/)).toBeInTheDocument();
    expect(screen.getByText(/300/)).toBeInTheDocument();
  });

  it('should display all performance metrics when expanded', () => {
    render(
      <TokenUsageDisplay
        usage={mockUsage}
        provider={mockProvider}
        performance={mockPerformance}
      />
    );

    const expandButton = screen.getByText('Details');
    fireEvent.click(expandButton);

    // 【红测】验证所有 metrics 显示
    expect(screen.getByText(/Total Duration/i)).toBeInTheDocument();
    expect(screen.getByText(/First Token/i)).toBeInTheDocument();
    expect(screen.getByText(/Last Delta/i)).toBeInTheDocument();
    expect(screen.getByText(/Delta Count/i)).toBeInTheDocument();
    expect(screen.getByText(/Fallback/i)).toBeInTheDocument();
    expect(screen.getByText(/Prompt Tokens/i)).toBeInTheDocument();
  });

  it('should render multimodal breakdown when imageInputTokens is present', () => {
    const multimodalUsage = {
      input: 200,
      output: 80,
      textInputTokens: 150,
      imageInputTokens: 50,
    };

    render(
      <TokenUsageDisplay
        usage={multimodalUsage}
        provider={mockProvider}
      />
    );

    // 【红测】验证多模态模式下的详细字段
    expect(screen.getByText('Text:')).toBeInTheDocument();
    expect(screen.getByText('150')).toBeInTheDocument();
    expect(screen.getByText('Image:')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(screen.getByText('Output:')).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
  });

  it('should render simple mode when no multimodal fields', () => {
    const simpleUsage = {
      input: 300,
      output: 700,
    };

    render(
      <TokenUsageDisplay
        usage={simpleUsage}
        provider={mockProvider}
      />
    );

    // Simple mode should NOT show Text:/Image: breakdown
    expect(screen.queryByText('Text:')).not.toBeInTheDocument();
    expect(screen.queryByText('Image:')).not.toBeInTheDocument();
    expect(screen.getByText('Input:')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
  });

  it('should expose stable token count test ids for e2e assertions', () => {
    render(
      <TokenUsageDisplay
        usage={{ input: 321, output: 654 }}
        provider={mockProvider}
      />
    );

    expect(screen.getByTestId('token-usage-input')).toHaveTextContent('321');
    expect(screen.getByTestId('token-usage-output')).toHaveTextContent('654');
  });

  it('should expose stable multimodal token count test ids for e2e assertions', () => {
    render(
      <TokenUsageDisplay
        usage={{
          input: 200,
          output: 80,
          textInputTokens: 150,
          imageInputTokens: 50,
        }}
        provider={mockProvider}
      />
    );

    expect(screen.getByTestId('token-usage-text-input')).toHaveTextContent('150');
    expect(screen.getByTestId('token-usage-image-input')).toHaveTextContent('50');
    expect(screen.getByTestId('token-usage-output')).toHaveTextContent('80');
  });
});
