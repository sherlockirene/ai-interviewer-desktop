// @vitest-environment jsdom
// 中文：首帧即提供可用动作，失败时也保留恢复和下载入口。
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductStage } from '../ProductStage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function prepareBrowserMocks() {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
}

describe('marketing stage first frame', () => {
  it('exposes the proposition and accessible controls before runtime loads', () => {
    const html = renderToStaticMarkup(<ProductStage />);
    expect(html).toContain('让每次面试');
    expect(html).toContain('亲自探索');
    expect(html).toContain('下载桌面端');
    expect(html).toContain('title="面试舱交互演示"');
    expect(html).toContain('width="1600"');
    expect(html).toContain('height="1000"');
    expect(html).toContain('示例数据');
  });
  it('does not dress the marketing stage as an operating-system window', () => {
    const html = renderToStaticMarkup(<ProductStage />);
    expect(html).not.toContain('ps-window-lights');
    expect(html).not.toContain('ps-window-bar');
    expect(html).toContain('data-camera="full"');
  });
  it('keeps recovery actionable when initialization fails', () => {
    const html = renderToStaticMarkup(<ProductStage failure />);
    expect(html).toContain('重新加载');
    expect(html).toContain('下载桌面端');
  });

  it('recovers when the application reports ready after the stage timeout', () => {
    prepareBrowserMocks();
    vi.useFakeTimers();
    try {
      const { container } = render(<ProductStage />);
      const application = container.querySelector('iframe')!;

      act(() => vi.advanceTimersByTime(15_000));
      expect(container.querySelector('[data-stage-status="error"]')).not.toBeNull();

      act(() => window.dispatchEvent(new MessageEvent('message', {
        origin: location.origin,
        source: application.contentWindow,
        data: { version: 1, runId: 0, type: 'ready' },
      })));

      expect(container.querySelector('[data-stage-status="ready"]')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('plays each guided scene with readable copy and a pause control', () => {
    prepareBrowserMocks();
    const { container } = render(<ProductStage />);
    const application = container.querySelector('iframe')!;
    const sendToApplication = vi.spyOn(application.contentWindow!, 'postMessage').mockImplementation(() => undefined);
    const sendFromApplication = (data: Record<string, unknown>) => {
      act(() => window.dispatchEvent(new MessageEvent('message', {
        origin: location.origin,
        source: application.contentWindow,
        data: { version: 1, runId: 0, ...data },
      })));
    };

    sendFromApplication({ type: 'ready' });
    fireEvent.click(screen.getByRole('button', { name: /亲自探索/ }));
    expect(sendToApplication).toHaveBeenCalledWith(expect.objectContaining({ type: 'navigate', step: 'overview' }), location.origin);

    sendFromApplication({
      type: 'target-ready',
      runId: 1,
      step: 'overview',
      rect: { x: 300, y: 180, width: 420, height: 260 },
    });
    expect(screen.getByRole('heading', { name: '整轮复盘：看整体表现' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: '自动导览讲解' })).getByText('汇总本轮问答评分和五维能力分析，对比每题表现，找出需要优先改进的薄弱项。')).toBeTruthy();
    const guideOverlay = document.body.querySelector('[data-guide-overlay]');
    expect(guideOverlay?.parentElement).toBe(document.body);
    expect(document.body.querySelector('.ps-stage-footer [data-stage-guide-card]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '暂停自动导览' }));
    expect(screen.getByRole('button', { name: '继续自动导览' })).toBeTruthy();
    fireEvent.click(document.body.querySelector<HTMLButtonElement>(
      '.ps-guide-card-controls button:last-child'
    )!);
    expect(container.querySelector('[data-stage-status="exploring"]')).not.toBeNull();
  });
});

it('官网嵌入时只显示软件舞台，避免旧标题与 CTA 闪回', () => {
  const html = renderToStaticMarkup(<ProductStage embedded />);
  expect(html).not.toContain('class="ps-nav"');
  expect(html).toContain('data-stage-embedded="true"');
  expect(html).not.toContain('class="ps-copy"');
  expect(html).not.toContain('让每次面试');
  expect(html).not.toContain('亲自探索');
  expect(html).not.toContain('下载桌面端');
  expect(html).toContain('aria-label="交互产品舞台"');
  expect(html).toContain('探索产品能力');
});
