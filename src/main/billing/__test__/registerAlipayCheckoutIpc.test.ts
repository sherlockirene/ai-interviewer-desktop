import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALIPAY_CHECKOUT_IPC_CHANNELS } from 'shared/billing/alipayCheckoutIpc';

const state = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  windows: [] as Array<{
    options: Record<string, unknown>;
    loadURL: ReturnType<typeof vi.fn>;
    webContents: {
      setWindowOpenHandler: ReturnType<typeof vi.fn>;
      on: ReturnType<typeof vi.fn>;
      getURL: ReturnType<typeof vi.fn>;
    };
    show: ReturnType<typeof vi.fn>;
    focus: ReturnType<typeof vi.fn>;
    once: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    isDestroyed: ReturnType<typeof vi.fn>;
  }>,
  workArea: { x: 0, y: 0, width: 1440, height: 900 },
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) =>
      state.handlers.set(channel, handler),
  },
  BrowserWindow: class {
    static getFocusedWindow = vi.fn(() => null);
    options: Record<string, unknown>;
    loadURL = vi.fn().mockResolvedValue(undefined);
    webContents = {
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      getURL: vi.fn(() => 'data:text/html;charset=utf-8,'),
    };
    show = vi.fn();
    focus = vi.fn();
    once = vi.fn();
    close = vi.fn();
    isDestroyed = vi.fn(() => false);

    constructor(options: Record<string, unknown>) {
      this.options = options;
      state.windows.push(this);
    }
  },
  screen: {
    getPrimaryDisplay: () => ({ workArea: state.workArea }),
    getDisplayMatching: () => ({ workArea: state.workArea }),
  },
}));

import { registerAlipayCheckoutIpc } from '../registerAlipayCheckoutIpc';

const checkoutForm = (action: string) =>
  `<form method="POST" action="${action}"><input name="biz_content" value="x"></form>`;

const trustedEvent = () => {
  const frame = {};
  return { senderFrame: frame, sender: { mainFrame: frame } };
};

describe('registerAlipayCheckoutIpc', () => {
  beforeEach(() => {
    for (const window of state.windows) {
      const onClosed = window.once.mock.calls.find(
        ([event]) => event === 'closed',
      )?.[1];
      if (typeof onClosed === 'function') onClosed();
    }
    state.handlers.clear();
    state.windows.length = 0;
    state.workArea = { x: 0, y: 0, width: 1440, height: 900 };
  });

  it('用隔离的支付窗口打开支付宝服务端表单', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );

    await handler?.(
      trustedEvent(),
      checkoutForm('https://openapi.alipay.com/gateway.do'),
    );

    expect(state.windows).toHaveLength(1);
    expect(state.windows[0]?.options).toMatchObject({
      width: 1280,
      height: 852,
      minWidth: 1024,
      minHeight: 700,
      x: 80,
      y: 24,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        partition: 'alipay-checkout',
      },
    });
    expect(state.windows[0]?.loadURL).toHaveBeenCalledWith(
      expect.stringMatching(/^data:text\/html/),
    );
    expect(
      state.windows[0]?.webContents.setWindowOpenHandler,
    ).toHaveBeenCalledWith(expect.any(Function));
  });

  it('屏幕空间较小时，收银台窗口不超出可用工作区', async () => {
    state.workArea = { x: 10, y: 20, width: 1024, height: 768 };
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );

    await handler?.(
      trustedEvent(),
      checkoutForm('https://openapi.alipay.com/gateway.do'),
    );

    expect(state.windows[0]?.options).toMatchObject({
      width: 976,
      height: 720,
      minWidth: 976,
      minHeight: 700,
      x: 34,
      y: 44,
    });
  });

  it('收银台已打开时，会载入新订单的签名表单', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );
    const firstForm = checkoutForm(
      'https://openapi-sandbox.dl.alipaydev.com/gateway.do?order=first',
    );
    const secondForm = checkoutForm(
      'https://openapi-sandbox.dl.alipaydev.com/gateway.do?order=second',
    );

    await handler?.(trustedEvent(), firstForm);
    const previousWindow = state.windows[0];
    await handler?.(trustedEvent(), secondForm);

    expect(previousWindow?.focus).toHaveBeenCalledOnce();
    expect(state.windows).toHaveLength(1);
    expect(previousWindow?.loadURL).toHaveBeenLastCalledWith(
      `data:text/html;charset=utf-8,${encodeURIComponent(secondForm)}`,
    );
  });

  it('表单已跳转到支付宝时，将原页面导航中断视为已交接', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );

    await handler?.(
      trustedEvent(),
      checkoutForm('https://openapi-sandbox.dl.alipaydev.com/gateway.do'),
    );
    const paymentWindow = state.windows[0];
    paymentWindow?.webContents.getURL.mockReturnValue(
      'https://unitradeprod-sandbox.dl.alipaydev.com/acq/cashier.htm',
    );
    paymentWindow?.loadURL.mockRejectedValueOnce(
      new Error('navigation interrupted by Alipay form submission'),
    );

    await expect(
      handler?.(
        trustedEvent(),
        checkoutForm('https://openapi-sandbox.dl.alipaydev.com/gateway.do'),
      ),
    ).resolves.toBeUndefined();
    expect(paymentWindow?.close).not.toHaveBeenCalled();
  });

  it('不会把 action 查询参数中的 method 误判为 form 的提交方法', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );
    const html =
      '<form action="https://openapi-sandbox.dl.alipaydev.com/gateway.do?method=alipay.trade.page.pay&amp;app_id=test" method="POST"><input name="biz_content" value="x"></form>';

    await handler?.(trustedEvent(), html);

    expect(state.windows).toHaveLength(1);
    expect(state.windows[0]?.loadURL).toHaveBeenCalledOnce();
  });

  it('只接受 HTTPS 支付宝表单地址，拒绝任意网站或脚本表单', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );

    await expect(
      handler?.(trustedEvent(), checkoutForm('https://attacker.example/pay')),
    ).rejects.toThrow();
    await expect(
      handler?.(trustedEvent(), '<form action="javascript:alert(1)"></form>'),
    ).rejects.toThrow();
    expect(state.windows).toHaveLength(0);
  });

  it('不接受非主 frame 触发的支付窗口请求', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );
    const event = { senderFrame: {}, sender: { mainFrame: {} } };

    await expect(
      handler?.(
        event,
        checkoutForm('https://openapi.alipay.com/gateway.do'),
      ),
    ).rejects.toThrow();
    expect(state.windows).toHaveLength(0);
  });

  it('支付宝付款返回到订单回跳地址时关闭窗口，由客户端查服务端终态', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );
    const html = `${checkoutForm('https://openapi.alipay.com/gateway.do')}<input name="return_url" value="https://app.example.test/buy?orderNo=order-123">`;

    await handler?.(trustedEvent(), html);

    const paymentWindow = state.windows[0];
    const navigate = paymentWindow?.webContents.on.mock.calls.find(
      ([event]) => event === 'will-navigate',
    )?.[1] as ((event: { preventDefault: () => void }, url: string) => void) | undefined;
    expect(navigate).toEqual(expect.any(Function));
    const preventDefault = vi.fn();

    navigate?.(
      { preventDefault },
      'https://app.example.test/buy?orderNo=order-123&trade_no=paid',
    );

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(paymentWindow?.close).toHaveBeenCalledOnce();
  });

  it('客户端收到服务端已付款状态后可关闭仍停留在支付宝成功页的收银台', async () => {
    registerAlipayCheckoutIpc();
    const openHandler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    );
    await openHandler?.(
      trustedEvent(),
      checkoutForm('https://openapi.alipay.com/gateway.do'),
    );

    const closeHandler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.closePaymentWindow,
    );
    await closeHandler?.(trustedEvent());

    expect(state.windows[0]?.close).toHaveBeenCalledOnce();
  });

  it('拒绝非应用主 frame 请求关闭收银台', async () => {
    registerAlipayCheckoutIpc();
    const handler = state.handlers.get(
      ALIPAY_CHECKOUT_IPC_CHANNELS.closePaymentWindow,
    );
    const event = { senderFrame: {}, sender: { mainFrame: {} } };

    await expect(handler?.(event)).rejects.toThrow();
    expect(state.windows).toHaveLength(0);
  });
});
