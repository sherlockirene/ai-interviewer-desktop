// @vitest-environment jsdom

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import {
  getAiRenderLifecycleDiagnostics,
  type AiRenderLifecycleDiagnostics,
} from '../aiRenderLifecycleDiagnostics';
import { useAiRenderLifecycleDiagnostics } from '../useAiRenderLifecycleDiagnostics';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

const Probe = ({ name }: { name: string }) => {
  useAiRenderLifecycleDiagnostics(name);
  return <div data-probe={name} />;
};

const getDiagnostics = (): AiRenderLifecycleDiagnostics => {
  const diagnostics = getAiRenderLifecycleDiagnostics();
  if (!diagnostics) {
    throw new Error('开发环境诊断接口应当可用');
  }
  return diagnostics;
};

describe('AI 渲染生命周期诊断 Hook', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    getDiagnostics().reset();
  });

  it('记录真实 Hook 的渲染、挂载和卸载', () => {
    const diagnostics = getDiagnostics();
    const container = document.createElement('div');
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<Probe name="main-screen-view" />);
    });

    expect(diagnostics.getSnapshot()['main-screen-view']).toEqual({
      /** 中文：探针首次执行一次组件函数。 */
      renderCount: 1,
      /** 中文：探针首次建立一次副作用。 */
      mountCount: 1,
      /** 中文：尚未卸载，因此清理次数为零。 */
      unmountCount: 0,
    });

    act(() => {
      root.unmount();
    });
    mountedRoots.pop();

    expect(diagnostics.getSnapshot()['main-screen-view']).toEqual({
      /** 中文：卸载不会额外执行组件函数。 */
      renderCount: 1,
      /** 中文：组件只挂载过一次。 */
      mountCount: 1,
      /** 中文：卸载时执行一次副作用清理。 */
      unmountCount: 1,
    });
  });
});
