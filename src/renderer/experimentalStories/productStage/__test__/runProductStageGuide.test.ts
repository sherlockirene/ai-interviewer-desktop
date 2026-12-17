// @vitest-environment jsdom
// 中文：新版面试工具栏不可折叠；缺少旧式快捷控制时，导览仍应到达复盘内容。
import { afterEach, expect, it, vi } from 'vitest';
import { runProductStageGuide } from '../runProductStageGuide';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('continues to the session review when the current toolbar is not collapsible', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 10,
    y: 10,
    width: 100,
    height: 40,
    top: 10,
    left: 10,
    bottom: 50,
    right: 110,
    toJSON: () => ({}),
  });

  const sessionList = document.createElement('div');
  sessionList.dataset.productTour = 'session-list';
  const sessionRow = document.createElement('div');
  sessionRow.dataset.productTour = 'session-row';
  sessionRow.dataset.sessionId = 'demo-platform-b-backend-001';
  const session = document.createElement('button');
  session.textContent = '示例面试';
  sessionRow.append(session);
  sessionList.append(sessionRow);

  const toolbar = document.createElement('div');
  toolbar.dataset.testid = 'quick-controls';
  toolbar.textContent = '新版面试工具栏';
  const sessionReview = document.createElement('section');
  sessionReview.dataset.productTour = 'session-review';
  document.body.append(sessionList, toolbar, sessionReview);

  const sessionClick = vi.spyOn(session, 'click');
  const signal = new AbortController().signal;
  const guide = runProductStageGuide({
    signal,
    runId: 1,
    step: 'overview',
    setGuideCursor: vi.fn(),
    sampleSessionSelected: { current: false },
    progress: vi.fn(),
  });

  await vi.runAllTimersAsync();

  await expect(guide).resolves.toBe(sessionReview);
  expect(sessionClick).toHaveBeenCalledOnce();
});
