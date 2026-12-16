// 中文：真实宿主准备阶段取消必须立即回滚；只延迟夹具 IO，不替换生命周期。
// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installFullApplicationAcceptanceRuntime } from 'renderer/dev/storybook/fullApplicationAcceptanceRuntime';
import { AcceptanceHarness } from '../AcceptanceHarness';

const gate = vi.hoisted(() => {
  let release!: (value: never[]) => void;
  const result = new Promise<never[]>(resolve => { release = resolve; });
  return { result, release };
});
vi.mock('renderer/features/demoData/sessions', async importOriginal => ({
  ...await importOriginal<object>(), buildDemoSessions: () => gate.result,
}));
vi.mock('../../../AppRoot', () => ({ AppRoot: () => null }));
vi.mock('../../../routes', async () => {
  const { Route } = await import('react-router-dom');
  const { createElement } = await import('react');
  return { AppRouteTree: createElement(Route, {path:'/', element:null}) };
});
afterEach(() => vi.restoreAllMocks());

describe('准备阶段取消', () => {
  it('离开画布立即恢复环境，迟到夹具不能覆盖下一场景', async () => {
    const originalStorage = window.localStorage;
    const view = render(<AcceptanceHarness mode="dark" scenario="normal" />);
    await waitFor(() => expect(window.localStorage).not.toBe(originalStorage));
    view.unmount();
    let cleanupNext: (() => void) | undefined;
    try {
      await Promise.resolve();
      expect(window.localStorage).toBe(originalStorage);
      cleanupNext = await installFullApplicationAcceptanceRuntime(window, {scenario:'replay-empty'});
      const next = window.App;
      gate.release([]);
      await waitFor(() => expect(window.App).toBe(next));
      expect(await window.App.interviewReplay.countSessions()).toBe(0);
    } finally {
      gate.release([]);
      cleanupNext?.();
      await waitFor(() => expect(window.localStorage).toBe(originalStorage));
    }
  });
});
