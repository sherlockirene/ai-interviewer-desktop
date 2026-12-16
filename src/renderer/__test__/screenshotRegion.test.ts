// @vitest-environment jsdom
// 使用实际框选入口验证拖动方向、尺寸与 Esc 取消，不读取真实屏幕。
import { describe, expect, it, vi } from 'vitest';

describe('region selection interaction', () => {
  it('submits a reverse-drag rectangle and cancels a subsequent selection with Escape', async () => {
    document.body.innerHTML =
      '<div id="selection" hidden></div><div id="shade"></div><div id="hint"></div><button id="cancel">×</button>';
    const select = vi.fn().mockRejectedValue(new Error('retry'));
    const cancel = vi.fn().mockResolvedValue(undefined);
    Object.assign(window, {
      regionCapture: {
        snapshot: async () => ({
          copy: { instruction: 'Drag', cancel: 'Cancel', error: 'Retry' },
        }),
        select,
        cancel,
      },
    });
    document.body.setPointerCapture = vi.fn();
    await import('../screenshotRegion');
    await vi.waitFor(() =>
      expect(document.getElementById('hint')?.textContent).toBe('Drag')
    );
    await Promise.resolve();
    document.body.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: 300,
        clientY: 220,
      })
    );
    document.body.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        clientX: 100,
        clientY: 80,
      })
    );
    document.body.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    expect(select).toHaveBeenCalledWith({
      x: 100,
      y: 80,
      width: 200,
      height: 140,
    });
    await vi.waitFor(() =>
      expect(document.getElementById('hint')?.textContent).toBe('Retry')
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(cancel).toHaveBeenCalledOnce();
  });
});
