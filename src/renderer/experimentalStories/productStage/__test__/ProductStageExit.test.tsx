// @vitest-environment jsdom
// 中文：离开展示画布时，应同时停止导览并收起全屏态。
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProductStage } from '../ProductStage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('stops the guided sequence and exits expanded mode when the blank backdrop is clicked', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('innerWidth', 600);

  const { container } = render(<ProductStage embedded websiteRun="preview-1" />);
  const application = container.querySelector('iframe')!;
  const sendToApplication = vi.spyOn(application.contentWindow!, 'postMessage').mockImplementation(() => undefined);
  const sendToHost = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const sendHostMessage = (data: Record<string, unknown>) => {
    window.dispatchEvent(new MessageEvent('message', {
      origin: location.origin,
      source: window.parent,
      data: { source: 'interviewpod-host', version: 1, runId: 'preview-1', ...data },
    }));
  };

  act(() => window.dispatchEvent(new MessageEvent('message', {
    origin: location.origin,
    source: application.contentWindow,
    data: { version: 1, type: 'ready', runId: 0 },
  })));
  act(() => sendHostMessage({ type: 'explore' }));
  expect(container.querySelector('[data-stage-status="intro"]')).not.toBeNull();
  act(() => sendHostMessage({ type: 'fullscreen', expanded: true }));

  const backdrop = container.querySelector<HTMLButtonElement>('.ps-expanded-dismiss')!;
  fireEvent.click(backdrop);

  expect(container.querySelector('[data-stage-status="exploring"]')).not.toBeNull();
  expect(container.querySelector('.ps-expanded-dismiss')).toBeNull();
  expect(sendToApplication).toHaveBeenCalledWith(expect.objectContaining({ type: 'takeover' }), location.origin);
  expect(sendToHost).toHaveBeenCalledWith(
    expect.objectContaining({ source: 'interviewpod-marketing', type: 'fullscreen', expanded: false }),
    location.origin
  );
});
