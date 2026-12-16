// 中文：锁定简历与岗位结果卡的 token 用量折叠和底部安全区行为。
// @vitest-environment jsdom

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ContextExtractionStateView } from '../ContextExtractionStateView';

describe('ContextExtractionStateView token usage', () => {
  it.each(['resume', 'job'] as const)(
    'hides %s token usage while structured details are collapsed',
    entity => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      act(() => {
        root.render(
          <ContextExtractionStateView
            entity={entity}
            phase="result"
            structuredInfo={{ name: '张三' }}
            summary="已识别主要信息"
            structuredDetailsExpanded={false}
            tokenTelemetry={{
              estimatedInputTokens: 1724,
              estimatedOutputTokens: 119,
              actualInputTokens: 1724,
              actualOutputTokens: 119,
              source: 'provider_usage',
            }}
            model="gemma3:1b"
          />
        );
      });

      expect(
        container.querySelector('[data-testid="token-usage-display"]')
      ).toBeNull();

      act(() => root.unmount());
      document.body.removeChild(container);
    }
  );

  it('shows usage after expanded details with bottom breathing room', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <ContextExtractionStateView
          entity="resume"
          phase="result"
          structuredInfo={{ name: '张三' }}
          summary="已识别主要信息"
          structuredDetailsExpanded={true}
          tokenTelemetry={{
            estimatedInputTokens: 1724,
            estimatedOutputTokens: 119,
            actualInputTokens: 1724,
            actualOutputTokens: 119,
            source: 'provider_usage',
          }}
          model="gemma3:1b"
          details={<div data-context-structured-content>结构化详情</div>}
        />
      );
    });

    const details = container.querySelector('[data-context-structured-content]');
    const usage = container.querySelector('[data-context-token-usage]');

    expect(details).toBeTruthy();
    expect(usage).toBeTruthy();
    expect(
      Boolean(
        details &&
          usage &&
          (details.compareDocumentPosition(usage) &
            Node.DOCUMENT_POSITION_FOLLOWING)
      )
    ).toBe(true);
    expect(usage?.className).toContain('pb-5');
    expect(usage?.querySelector('[data-testid="token-usage-display"]')).toBeTruthy();

    act(() => root.unmount());
    document.body.removeChild(container);
  });
});
