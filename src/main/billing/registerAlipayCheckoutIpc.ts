/** 中文：单次支付宝收银台使用隔离的 Electron 子窗口显示服务端签名表单。 */
import { BrowserWindow, ipcMain, screen } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';

import { ALIPAY_CHECKOUT_IPC_CHANNELS } from 'shared/billing/alipayCheckoutIpc';

const MAX_PAYMENT_FORM_LENGTH = 512 * 1024;
/** 中文：桌面收银台目标宽度，容纳支付宝扫码和账号支付两栏。 */
const CHECKOUT_WINDOW_MAX_WIDTH = 1280;
/** 中文：收银台最大高度，避免遮住桌面系统区域。 */
const CHECKOUT_WINDOW_MAX_HEIGHT = 900;
/** 中文：窗口与显示器工作区边缘保留的安全距离。 */
const CHECKOUT_WINDOW_EDGE_GAP = 48;
/** 中文：正常桌面上限制窗口缩放到过窄尺寸。 */
const CHECKOUT_WINDOW_PREFERRED_MIN_WIDTH = 1024;
/** 中文：收银台保持可操作所需的首选最小高度。 */
const CHECKOUT_WINDOW_PREFERRED_MIN_HEIGHT = 700;
/** 中文：支付收银台使用独立内存会话，避开默认会话为应用资源注入的 COEP 隔离策略。 */
const ALIPAY_CHECKOUT_SESSION_PARTITION = 'alipay-checkout';
let activeCheckoutWindow: BrowserWindow | null = null;
/** 中文：保存每个收银台当前订单的回跳地址，窗口复用时同步更新。 */
const checkoutReturnTargets = new WeakMap<BrowserWindow, URL | null>();

type PaymentForm = {
  /** 中文：通过后端生成并带签名的完整 HTML 表单。 */
  html: string;
  /** 中文：支付宝完成付款后回到的受信任页面，仅用于关闭收银台窗口。 */
  returnTarget: URL | null;
};

const readAttribute = (tag: string, name: string): string | null => {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(
    new RegExp(
      `(?:^|\\s)${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
      'i'
    )
  );
  const raw = match?.[1] ?? match?.[2] ?? match?.[3];
  return raw === undefined
    ? null
    : raw
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'");
};

const isAlipayHost = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase();
  return (
    normalized === 'alipay.com' ||
    normalized.endsWith('.alipay.com') ||
    normalized === 'alipaydev.com' ||
    normalized.endsWith('.alipaydev.com')
  );
};

const parsePaymentForm = (html: unknown): PaymentForm => {
  if (
    typeof html !== 'string' ||
    html.length === 0 ||
    html.length > MAX_PAYMENT_FORM_LENGTH
  ) {
    throw new Error('invalid_alipay_payment_form');
  }
  const formTag = html.match(/<form\b[^>]*>/i)?.[0];
  if (!formTag || readAttribute(formTag, 'method')?.toLowerCase() !== 'post') {
    throw new Error('invalid_alipay_payment_form');
  }
  const rawAction = readAttribute(formTag, 'action');
  if (!rawAction) throw new Error('invalid_alipay_payment_form');

  let action: URL;
  try {
    action = new URL(rawAction);
  } catch {
    throw new Error('invalid_alipay_payment_form');
  }
  if (action.protocol !== 'https:' || !isAlipayHost(action.hostname)) {
    throw new Error('invalid_alipay_payment_form');
  }

  let returnTarget: URL | null = null;
  for (const input of html.matchAll(/<input\b[^>]*>/gi)) {
    const tag = input[0];
    if (readAttribute(tag, 'name')?.toLowerCase() !== 'return_url') continue;
    const value = readAttribute(tag, 'value');
    if (!value) break;
    try {
      const candidate = new URL(value);
      if (candidate.protocol === 'https:' || candidate.protocol === 'http:') {
        returnTarget = candidate;
      }
    } catch {
      // 中文：无效回跳字段不扩大导航白名单；支付后仍可由用户关闭窗口。
    }
    break;
  }
  return { html, returnTarget };
};

/** 中文：签名表单提交会打断 data URL 导航；仅在已跳至支付宝时忽略该中断。 */
const loadPaymentForm = async (
  /** 中文：承载当前签名表单的隔离收银台窗口。 */
  paymentWindow: BrowserWindow,
  /** 中文：后端返回的完整签名 HTML 表单，不在客户端修改表单内容。 */
  html: string
): Promise<void> => {
  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  try {
    await paymentWindow.loadURL(dataUrl);
  } catch (error) {
    if (isAlipayUrl(paymentWindow.webContents.getURL())) return;
    throw error;
  }
};

const matchesReturnTarget = (value: string, expected: URL | null): boolean => {
  if (!expected) return false;
  try {
    const actual = new URL(value);
    return (
      actual.origin === expected.origin && actual.pathname === expected.pathname
    );
  } catch {
    return false;
  }
};

const isTrustedMainFrame = (event: IpcMainInvokeEvent): boolean =>
  Boolean(event.senderFrame) && event.senderFrame === event.sender.mainFrame;

/** 中文：按目标显示器的工作区计算不被系统栏遮挡且居中的收银台窗口尺寸。 */
const getCheckoutWindowBounds = (
  /** 中文：当前应用窗口所在显示器可用的工作区矩形。 */
  workArea: Electron.Rectangle
) => {
  const width = Math.max(
    1,
    Math.min(
      CHECKOUT_WINDOW_MAX_WIDTH,
      workArea.width - CHECKOUT_WINDOW_EDGE_GAP
    )
  );
  const height = Math.max(
    1,
    Math.min(
      CHECKOUT_WINDOW_MAX_HEIGHT,
      workArea.height - CHECKOUT_WINDOW_EDGE_GAP
    )
  );

  return {
    width,
    height,
    minWidth: Math.min(CHECKOUT_WINDOW_PREFERRED_MIN_WIDTH, width),
    minHeight: Math.min(CHECKOUT_WINDOW_PREFERRED_MIN_HEIGHT, height),
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
  };
};

/** 中文：注册一次性支付宝付款窗口通道，不接收 URL 或自行拼装付款指令。 */
export const registerAlipayCheckoutIpc = (): void => {
  ipcMain.handle(
    ALIPAY_CHECKOUT_IPC_CHANNELS.closePaymentWindow,
    async (
      /** 中文：调用方 frame；只接受当前应用主 frame 的收银台关闭请求。 */
      event: IpcMainInvokeEvent
    ): Promise<void> => {
      if (!isTrustedMainFrame(event)) {
        throw new Error('untrusted_alipay_checkout_caller');
      }
      if (activeCheckoutWindow && !activeCheckoutWindow.isDestroyed()) {
        activeCheckoutWindow.close();
      }
    }
  );

  ipcMain.handle(
    ALIPAY_CHECKOUT_IPC_CHANNELS.openPaymentForm,
    async (
      /** 中文：调用方 frame；仅接受当前应用主 frame。 */
      event: IpcMainInvokeEvent,
      /** 中文：服务端签名表单，主进程会校验大小、方法与支付宝目标域。 */
      html: unknown
    ): Promise<void> => {
      if (!isTrustedMainFrame(event)) {
        throw new Error('untrusted_alipay_checkout_caller');
      }
      const form = parsePaymentForm(html);
      if (activeCheckoutWindow && !activeCheckoutWindow.isDestroyed()) {
        const paymentWindow = activeCheckoutWindow;
        checkoutReturnTargets.set(paymentWindow, form.returnTarget);
        paymentWindow.focus();
        await loadPaymentForm(paymentWindow, form.html);
        return;
      }

      const parent = BrowserWindow.getFocusedWindow() ?? undefined;
      const display = parent
        ? screen.getDisplayMatching(parent.getBounds())
        : screen.getPrimaryDisplay();
      const paymentWindow = new BrowserWindow({
        parent,
        ...getCheckoutWindowBounds(display.workArea),
        title: '支付宝收银台',
        autoHideMenuBar: true,
        show: false,
        backgroundColor: '#f6f7f9',
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
          partition: ALIPAY_CHECKOUT_SESSION_PARTITION,
        },
      });
      activeCheckoutWindow = paymentWindow;
      checkoutReturnTargets.set(paymentWindow, form.returnTarget);
      paymentWindow.once('closed', () => {
        if (activeCheckoutWindow === paymentWindow) {
          activeCheckoutWindow = null;
        }
      });
      paymentWindow.once('ready-to-show', () => {
        if (!paymentWindow.isDestroyed()) paymentWindow.show();
      });
      paymentWindow.webContents.setWindowOpenHandler(() => ({
        action: 'deny',
      }));

      const guardNavigation = (
        /** 中文：取消所有非支付宝导航和付款后的回跳页面跳转。 */
        navigationEvent: Electron.Event,
        /** 中文：当前 WebContents 尝试访问的目标 URL。 */
        targetUrl: string
      ) => {
        if (isAlipayUrl(targetUrl)) return;
        navigationEvent.preventDefault();
        if (
          matchesReturnTarget(
            targetUrl,
            checkoutReturnTargets.get(paymentWindow) ?? null
          )
        ) {
          paymentWindow.close();
        }
      };
      paymentWindow.webContents.on('will-navigate', guardNavigation);
      paymentWindow.webContents.on('will-redirect', guardNavigation);

      try {
        await loadPaymentForm(paymentWindow, form.html);
      } catch {
        if (!paymentWindow.isDestroyed()) paymentWindow.close();
        throw new Error('alipay_checkout_window_failed');
      }
    }
  );
};

const isAlipayUrl = (
  /** 中文：收银台页面尝试跳转的外部 URL。 */
  value: string
): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && isAlipayHost(url.hostname);
  } catch {
    return false;
  }
};
