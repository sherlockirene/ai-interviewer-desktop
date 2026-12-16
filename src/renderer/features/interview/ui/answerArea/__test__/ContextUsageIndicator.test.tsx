// @vitest-environment jsdom
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ContextUsageIndicator } from '../ContextUsageIndicator';

it('知识检索失败时显示失败而不是误认为零条命中', () => {
  const html = renderToString(<ContextUsageIndicator usage={{ interviewContext: false, shortTermTurns: 0, knowledgeChunks: 0, knowledgeStatus: 'degraded', estimatedTokens: { system: 1, question: 1, interview: 0, shortTerm: 0, knowledge: 0 } }} />);
  expect(html).toContain('Knowledge search failed');
});

describe('上下文用量提示', () => {
  it('显示实际统计，并以估算标识输入占比', () => {
    const html = renderToString(<ContextUsageIndicator usage={{ interviewContext: true, shortTermTurns: 2, knowledgeChunks: 3, estimatedTokens: { system: 10, question: 10, interview: 20, shortTerm: 20, knowledge: 40 } }} />);
    expect(html).toContain('data-testid="context-usage"');
    expect(html).toContain('40%');
    expect(html).toContain('role="tooltip"');
  });

  it('各部分取整后的占比合计为 100%', () => {
    const html = renderToString(
      <ContextUsageIndicator
        usage={{
          interviewContext: true,
          shortTermTurns: 2,
          knowledgeChunks: 3,
          estimatedTokens: {
            system: 127,
            question: 28,
            interview: 382,
            shortTerm: 175,
            knowledge: 287,
          },
        }}
      />
    );
    const tooltipHtml = html.slice(html.indexOf('role="tooltip"'));
    const percentages = [...tooltipHtml.matchAll(/(\d+)(?:<!-- -->)?%/g)].map(
      match => Number(match[1])
    );

    expect(percentages).toHaveLength(5);
    expect(percentages.reduce((sum, value) => sum + value, 0)).toBe(100);
  });
});

it('为短期与知识详情提供可聚焦的入口', () => {
  const html = renderToString(<ContextUsageIndicator usage={{ interviewContext: false, shortTermTurns: 1, knowledgeChunks: 1, estimatedTokens: { system: 0, question: 1, interview: 0, shortTerm: 1, knowledge: 1 }, details: { shortTerm: [{ question: '上题' }], knowledge: [{ content: '资料' }] } }} />);
  expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
});

it('移入入口可查看内容，进入浮层时保持显示并可关闭', async () => {
  const { render, fireEvent, screen, cleanup } = await import('@testing-library/react');
  const { act } = await import('react');
  const { vi } = await import('vitest');
  vi.useFakeTimers();
  try {
    render(<ContextUsageIndicator usage={{ interviewContext: false, shortTermTurns: 1, knowledgeChunks: 0, estimatedTokens: { system: 0, question: 1, interview: 0, shortTerm: 1, knowledge: 0 }, details: { shortTerm: [{ question: '历史问题', answer: '历史回答' }], knowledge: [] } }} />);
    const trigger = screen.getByRole('button', { name: /History/ });
    fireEvent.mouseEnter(trigger);
    expect(screen.getByText('历史问题')).toBeTruthy();
    const panel = screen.getByLabelText('Short-term memory');
    fireEvent.mouseLeave(trigger);
    fireEvent.mouseEnter(panel.parentElement!);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByText('历史回答')).toBeTruthy();
    fireEvent.mouseLeave(panel.parentElement!);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByText('历史问题')).toBeNull();
  } finally { cleanup(); vi.useRealTimers(); }
});

it('知识详情将章节路径与 Markdown 正文分开展示，保留原文', async () => {
  const { render, fireEvent, screen, cleanup } = await import('@testing-library/react');
  try {
    render(<ContextUsageIndicator usage={{ interviewContext: false, shortTermTurns: 0, knowledgeChunks: 2, estimatedTokens: { system: 0, question: 1, interview: 0, shortTerm: 0, knowledge: 1 }, details: { shortTerm: [], knowledge: [{ source: '知识.md', score: 0.81234, contextExpanded: true, pageNumber: 7, content: '章节：C++ / 对象模型\n#### 验证方式\n使用 **汇编** 验证。' }, { source: '知识.md', content: '章节：C++ / 优化\n后者不属于本例。' }] } }} />);
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Knowledge/ }));
    expect(screen.getByRole('heading', { name: '验证方式' })).toBeTruthy();
    expect(screen.getByText('汇编').tagName).toBe('STRONG');
    expect(screen.getAllByText(/知识\.md/)).toHaveLength(1);
    expect(screen.getByText('C++ / 对象模型')).toBeTruthy();
    expect(screen.getByText(/Matched passage similarity 0\.812/)).toBeTruthy();
    expect(screen.getByText('Page 7')).toBeTruthy();
    expect(screen.getByText('后者不属于本例。')).toBeTruthy();
  } finally { cleanup(); }
});
