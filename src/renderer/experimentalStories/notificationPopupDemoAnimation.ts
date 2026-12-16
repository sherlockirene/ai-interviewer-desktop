// 中文：Story 自动演示复用正式弹窗的鼠标、按钮和滑动入口。
const wait = (duration: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Stopped', 'AbortError'));
      return;
    }
    const timeout = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, duration);
    const abort = () => {
      clearTimeout(timeout);
      reject(new DOMException('Stopped', 'AbortError'));
    };
    signal.addEventListener('abort', abort, { once: true });
  });

export async function runNotificationPopupDemo(input: {
  root: HTMLElement;
  signal: AbortSignal;
  show: (level: 'error' | 'warning' | 'success', temporary?: boolean) => void;
  clear: () => void;
  status: (text: string) => void;
  cursor: HTMLElement;
}) {
  const { root, signal, show, clear, status, cursor } = input;
  let target: HTMLElement | null = null;
  const pointer = (type: string, x: number, y: number) => {
    cursor.style.transform = `translate(${x}px, ${y}px)`;
    target?.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 12,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        clientX: x,
        clientY: y,
      })
    );
  };
  const swipe = async (returnBack: boolean) => {
    target = root.querySelector<HTMLElement>(
      '[data-testid="notification-banner-item"]'
    );
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = rect.left + 18;
    const y = rect.top + 12;
    cursor.style.opacity = '1';
    pointer('pointerdown', x, y);
    for (const dx of [
      12,
      24,
      36,
      48,
      60,
      ...(returnBack ? [48, 36, 24, 12, 0] : [85, 110, 135]),
    ]) {
      await wait(65, signal);
      pointer('pointermove', x + dx, y);
    }
    pointer('pointerup', x + (returnBack ? 0 : 135), y);
    target = null;
    cursor.style.opacity = '0';
  };
  try {
    clear();
    status('依次出现三条提醒');
    show('error');
    await wait(550, signal);
    show('warning');
    await wait(550, signal);
    show('error');
    await wait(900, signal);
    status('折叠时滑动一半，再滑回');
    await swipe(true);
    await wait(900, signal);
    status('展开后滑动关闭一条，其余提醒上移');
    root
      .querySelector<HTMLButtonElement>(
        '[data-testid="notification-stack-toggle"]'
      )
      ?.click();
    await wait(800, signal);
    await swipe(false);
    await wait(1200, signal);
    status('收起后滑动关闭整组');
    root
      .querySelector<HTMLButtonElement>(
        '[data-testid="notification-stack-toggle"]'
      )
      ?.click();
    await wait(700, signal);
    await swipe(false);
    await wait(800, signal);
    status('短暂提示和常驻提醒同时出现，等待短暂提示自动消失');
    show('warning');
    await wait(600, signal);
    show('success', true);
    await wait(5200, signal);
    status('演示完成，可使用下方按钮手动体验');
  } finally {
    const pendingTarget = target as HTMLElement | null;
    if (pendingTarget)
      pendingTarget.dispatchEvent(
        new PointerEvent('pointercancel', {
          bubbles: true,
          pointerId: 12,
          pointerType: 'mouse',
        })
      );
    cursor.style.opacity = '0';
  }
}
