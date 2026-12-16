// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act, useState, useEffect } from 'react';
import { ConfettiCanvas } from '../ConfettiCanvas';

/**
 * ConfettiCanvas 红测：模拟真实父组件 ModeSelectModalAndTour 的渲染路径。
 *
 * 真实场景：
 * 1. showExitConfirm 从 false → true，ConfettiCanvas 挂载
 * 2. setShowExitConfirm(true) 触发父组件 re-render
 * 3. onExitConfirmChange 回调触发更上层 re-render
 * 4. 这些 re-render 不应导致 ConfettiCanvas 重新挂载
 */

const mockCtx = {
  clearRect: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  translate: vi.fn(),
  rotate: vi.fn(),
  fillRect: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  set globalAlpha(_v: number) {},
  set fillStyle(_v: string) {},
};

beforeEach(() => {
  vi.useFakeTimers();
  HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx) as any;
});

afterEach(() => {
  vi.useRealTimers();
});

/**
 * 模拟 ModeSelectModalAndTour 的渲染结构：
 * - showExitConfirm 控制 ConfettiCanvas 是否挂载
 * - onExitConfirmChange 回调传递到父组件
 * - 父组件状态变化触发 re-render
 */
function SimulatedParent({ onVisible }: { onVisible?: (v: boolean) => void }) {
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    onVisible?.(showExitConfirm);
  }, [showExitConfirm, onVisible]);

  return (
    <>
      <button data-testid="trigger" onClick={() => setShowExitConfirm(true)}>trigger</button>
      <button data-testid="toggle" onClick={() => setShowExitConfirm(v => !v)}>toggle</button>
      {showExitConfirm && (
        <ConfettiCanvas active duration={5000} />
      )}
    </>
  );
}

describe('ConfettiCanvas mount behavior', () => {
  it('红测：showExitConfirm=true 后 re-render 不会重新挂载 ConfettiCanvas', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // 初始挂载，showExitConfirm=false，ConfettiCanvas 未渲染
    act(() => { root.render(<SimulatedParent />); });
    expect(rafSpy.mock.calls.length).toBe(0);

    // 触发 showExitConfirm=true，ConfettiCanvas 挂载
    act(() => {
      container.querySelector('[data-testid="trigger"]')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    const afterFirstMount = rafSpy.mock.calls.length;
    expect(afterFirstMount).toBeGreaterThan(0);

    // 模拟多次 re-render（父组件状态变化、store 更新等）
    for (let i = 0; i < 10; i++) {
      act(() => {
        root.render(<SimulatedParent onVisible={() => {}} />);
      });
    }

    // 关键断言：re-render 不应产生新的 rAF 调用
    expect(rafSpy.mock.calls.length).toBe(afterFirstMount);

    rafSpy.mockRestore();
  });

  it('红测：showExitConfirm toggle（true→false→true）应重新挂载', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => { root.render(<SimulatedParent />); });

    // true
    act(() => {
      container.querySelector('[data-testid="trigger"]')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    const afterFirst = rafSpy.mock.calls.length;

    // false（unmount）
    act(() => {
      container.querySelector('[data-testid="toggle"]')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    // true（remount）
    act(() => {
      container.querySelector('[data-testid="toggle"]')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    // 应该有新的 rAF 调用
    expect(rafSpy.mock.calls.length).toBeGreaterThan(afterFirst);

    rafSpy.mockRestore();
  });
});
