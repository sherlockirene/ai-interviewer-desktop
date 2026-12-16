// @vitest-environment jsdom
// Unit tests for NotificationHost rendering and interaction behaviors.
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { NotificationHost } from '../NotificationHost';

const createMessage = (
  patch: Partial<NotificationMessage>
): NotificationMessage => ({
  id: 'notification_1',
  level: 'info',
  code: 'retryable',
  message: 'Request failed.',
  reason: undefined,
  action: undefined,
  ttlMs: 3000,
  dedupeKey: 'retryable',
  createdAt: 1,
  ...patch,
});

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderHost = (input: {
  messages: NotificationMessage[];
  isInterviewBusy?: boolean;
  currentSessionId?: string;
}) => {
  const onDismiss = vi.fn();
  const onAction = vi.fn();
  const onPauseAutoDismiss = vi.fn();
  const onResumeAutoDismiss = vi.fn();
  const onVisibleMessagesChange = vi.fn();
  const container = document.createElement('div');
  const root = createRoot(container);
  mountedRoots.push(root);

  act(() => {
    root.render(
      <NotificationHost
        messages={input.messages}
        isInterviewBusy={input.isInterviewBusy ?? false}
        currentSessionId={input.currentSessionId}
        onDismiss={onDismiss}
        onAction={onAction}
        onPauseAutoDismiss={onPauseAutoDismiss}
        onResumeAutoDismiss={onResumeAutoDismiss}
        onVisibleMessagesChange={onVisibleMessagesChange}
      />
    );
  });

  return {
    container,
    onDismiss,
    onAction,
    onPauseAutoDismiss,
    onResumeAutoDismiss,
    onVisibleMessagesChange,
  };
};

describe('NotificationHost', () => {
  it('保留多条未解决的能力错误提醒，不让后续提醒被首条遮住', () => {
    const { container } = renderHost({
      messages: [
        createMessage({
          id: 'llm-invalid',
          level: 'error',
          message: '大语言模型配置不可用。',
          ttlMs: null,
          createdAt: 1,
        }),
        createMessage({
          id: 'embedding-invalid',
          level: 'error',
          message: '向量模型配置不可用。',
          ttlMs: null,
          createdAt: 2,
        }),
      ],
    });

    expect(container.querySelectorAll('[data-testid="notification-banner-item"]')).toHaveLength(1);
    const toggle = container.querySelector('[data-testid="notification-stack-toggle"]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    act(() => toggle.click());
    expect(container.querySelectorAll('[data-testid="notification-banner-item"]')).toHaveLength(2);
    expect(container.textContent).toContain('向量模型配置不可用。');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    act(() => toggle.click());
    expect(container.querySelectorAll('[data-testid="notification-banner-item"]')).toHaveLength(1);
  });

  it('水平滑动关闭指定提醒，竖向滚动不会关闭', () => {
    const { container, onDismiss } = renderHost({ messages: [createMessage({ id: 'swipe', level: 'error', ttlMs: null })] });
    const item = container.querySelector('[data-testid="notification-banner-item"]')!;
    act(() => item.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: 5, deltaY: 100 })));
    expect(onDismiss).not.toHaveBeenCalled();
    vi.useFakeTimers();
    act(() => item.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: -160, deltaY: 2 })));
    act(() => vi.advanceTimersByTime(200));
    vi.useRealTimers();
    expect(onDismiss).toHaveBeenCalledWith('swipe');
  });

  it('横向滑动阻止原生滚动，纵向滚动继续传递', () => {
    const { container } = renderHost({ messages: [createMessage({ id: 'wheel', level: 'error', ttlMs: null })] });
    const item = container.querySelector('[data-testid="notification-banner-item"]')!;
    const horizontal = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: -35 });
    const vertical = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 35 });
    act(() => item.dispatchEvent(horizontal));
    act(() => item.dispatchEvent(vertical));
    expect(horizontal.defaultPrevented).toBe(true);
    expect(vertical.defaultPrevented).toBe(false);
  });

  it('滑动距离较短时回弹，不关闭通知', () => {
    vi.useFakeTimers();
    const { container, onDismiss } = renderHost({ messages: [createMessage({ id: 'short-swipe', level: 'error', ttlMs: null })] });
    const item = container.querySelector('[data-testid="notification-banner-item"]') as HTMLElement;
    act(() => item.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: -110 })));
    act(() => vi.advanceTimersByTime(200));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(item.style.transform).toBe('');
    vi.useRealTimers();
  });

  it('常驻提醒按时间倒序排列，优先级不改变最新提醒的位置', () => {
    const { container } = renderHost({ messages: [
      createMessage({ id: 'old', level: 'fatal', message: '旧提醒', ttlMs: null, createdAt: 1 }),
      createMessage({ id: 'new', level: 'warning', message: '新提醒', ttlMs: null, createdAt: 2 }),
    ] });
    expect(container.querySelector('[data-testid="notification-banner-item"]')?.textContent).toContain('新提醒');
  });

  it('同毫秒创建的通知按创建顺序由新到旧显示', () => {
    const { container } = renderHost({ messages: [
      createMessage({ id: 'notification_7', level: 'error', message: '先创建', ttlMs: null, createdAt: 2 }),
      createMessage({ id: 'notification_8', level: 'warning', message: '后创建', ttlMs: null, createdAt: 2 }),
    ] });
    expect(container.querySelector('[data-testid="notification-banner-item"]')?.textContent).toContain('后创建');
  });

  it('折叠组滑动后关闭整组，而展开后只关闭滑动的通知', () => {
    const messages = [createMessage({ id: 'old', level: 'error', ttlMs: null, createdAt: 1 }), createMessage({ id: 'new', level: 'error', ttlMs: null, createdAt: 2 })];
    const folded = renderHost({ messages });
    vi.useFakeTimers();
    act(() => folded.container.querySelector('[data-testid="notification-banner-item"]')!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: -160 })));
    act(() => vi.advanceTimersByTime(200));
    expect(folded.onDismiss.mock.calls.map(([id]) => id).sort()).toEqual(['new', 'old']);
    const open = renderHost({ messages });
    act(() => (open.container.querySelector('[data-testid="notification-stack-toggle"]') as HTMLButtonElement).click());
    act(() => open.container.querySelector('[data-testid="notification-banner-item"]')!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: -160 })));
    act(() => vi.advanceTimersByTime(200));
    expect(open.onDismiss.mock.calls.map(([id]) => id)).toEqual(['new']);
    vi.useRealTimers();
  });

  it('水平滑动一半后反向滑回不会关闭', () => {
    vi.useFakeTimers();
    const { container, onDismiss } = renderHost({ messages: [createMessage({ id: 'swipe-back', level: 'error', ttlMs: null })] });
    const item = container.querySelector('[data-testid="notification-banner-item"]') as HTMLElement;
    act(() => item.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: -70 })));
    expect(item.style.transform).toContain('70px');
    act(() => item.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: 65 })));
    act(() => vi.advanceTimersByTime(200));
    expect(onDismiss).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('一键关闭所有弹出通知，包括超出堆叠上限的提醒', () => {
    const messages = Array.from({ length: 4 }, (_, index) => createMessage({ id: `banner-${index}`, level: 'error', ttlMs: null }));
    const { container, onDismiss } = renderHost({ messages });
    const closeAll = container.querySelector('[data-testid="notification-dismiss-all"]') as HTMLButtonElement;
    expect(closeAll).toBeTruthy();
    act(() => closeAll.click());
    expect(onDismiss.mock.calls.map(([id]) => id)).toEqual(messages.map(item => item.id));
  });

  it('当前会话的定位动作不显示，其他会话的动作保留', () => {
    const message = createMessage({ level: 'error', ttlMs: null, action: { id: 'open_settings', label: '打开设置' }, secondaryAction: { id: 'open_session', label: '前往处理', sessionId: 'same' } });
    const current = renderHost({ messages: [message], currentSessionId: 'same' });
    expect(current.container.textContent).toContain('打开设置');
    expect(current.container.textContent).not.toContain('前往处理');
    const other = renderHost({ messages: [message], currentSessionId: 'other' });
    expect(other.container.textContent).toContain('前往处理');
  });

  it('短暂提示和常驻提醒共用右上区域，短暂提示排在提醒前', () => {
    const { container } = renderHost({ messages: [
      createMessage({ id: 'banner', level: 'error', ttlMs: null }),
      createMessage({ id: 'toast', level: 'success', ttlMs: 3000 }),
    ] });
    const region = container.querySelector('[data-testid="notification-top-region"]')!;
    expect(region).toBeTruthy();
    const sections = [...region.querySelectorAll('section')];
    expect(sections.map(item => item.dataset.testid)).toEqual(['notification-toast-stack', 'notification-banner']);
  });

  it('带操作的常驻信息提示进入常驻提醒区域', () => {
    const { container } = renderHost({ messages: [createMessage({ id: 'action-info', level: 'info', ttlMs: null, action: { id: 'open_settings', label: '设置' } })] });
    expect(container.querySelector('[data-testid="notification-banner-item"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="notification-toast-item"]')).toBeNull();
  });

  it('短暂提示只在真正卸载时播放退出动效', async () => {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const props = { isInterviewBusy: false, onDismiss: vi.fn(), onAction: vi.fn(), onPauseAutoDismiss: vi.fn(), onResumeAutoDismiss: vi.fn() };
    await act(async () => { root.render(<StrictMode><NotificationHost {...props} messages={[createMessage({ id: 'expiring', level: 'success', ttlMs: 500 })]} /></StrictMode>); });
    expect(animate).not.toHaveBeenCalled();
    await act(async () => { root.render(<StrictMode><NotificationHost {...props} messages={[]} /></StrictMode>); await Promise.resolve(); });
    expect(animate).toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
    if (original) Object.defineProperty(HTMLElement.prototype, 'animate', original);
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  });

  it('活动通知正文和动作随当前语言变化，不冻结创建时的语言', async () => {
    const previousLanguage = i18n.language;
    const message = Object.assign(
      createMessage({
        id: 'localized-capability',
        level: 'error',
        message: 'Ollama Embedding configuration is unavailable.',
        ttlMs: null,
        action: Object.assign(
          { id: 'open_settings' as const, label: 'Open Settings' },
          { labelTranslation: { key: 'actions.openSettings' } }
        ),
      }),
      {
        /** 中文：保存翻译键和安全插值参数，而不是保存创建时的本地化结果。 */
        messageTranslation: {
          key: 'ai.capabilityByokUnavailable',
          params: {
            provider: 'Ollama',
            capability: { key: 'ai.capabilityLabels.embedding' },
          },
        },
      }
    );

    await act(async () => {
      await i18n.changeLanguage('zh-CN');
    });
    const { container } = renderHost({ messages: [message] });
    expect(container.textContent).toContain(
      'Ollama的向量模型（Embedding）配置不可用'
    );
    expect(container.textContent).toContain('打开设置');

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(container.textContent).toContain(
      'Ollama Embedding configuration is unavailable.'
    );
    expect(container.textContent).toContain('Open Settings');

    await act(async () => {
      await i18n.changeLanguage(previousLanguage);
    });
  });

  it('双动作独立于正文和关闭区，正式组件保留严重程度标记', () => {
    const { container } = renderHost({ messages: [createMessage({
      level: 'error', ttlMs: null, message: '完整说明',
      action: { id: 'open_settings', label: '打开设置' },
      secondaryAction: { id: 'retry', label: '重试' },
    })] });
    const article = container.querySelector('article');
    expect(article?.getAttribute('data-notification-level')).toBe('error');
    expect(article?.querySelector('.notification-actions')?.querySelectorAll('button')).toHaveLength(2);
    expect(article?.querySelector('.notification-body')?.textContent).toBe('完整说明');
    expect(article?.querySelector('.notification-close')).toBeTruthy();
  });
  it('reports only displayed notifications, not queued overflow', () => {
    const { onVisibleMessagesChange } = renderHost({ messages: [
      createMessage({ id: 'old', createdAt: 1 }),
      createMessage({ id: 'middle', createdAt: 2 }),
      createMessage({ id: 'new', createdAt: 3 }),
    ] });
    expect(onVisibleMessagesChange).toHaveBeenLastCalledWith(['new', 'middle']);
  });
  it('pauses expiry for keyboard focus independently of hover', () => {
    const { container, onPauseAutoDismiss, onResumeAutoDismiss } = renderHost({
      messages: [createMessage({ id: 'focus' })],
    });
    const button = container.querySelector('button')!;
    act(() => button.dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    expect(onPauseAutoDismiss).toHaveBeenCalledWith('focus', 'focus');
    act(() => button.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(onResumeAutoDismiss).toHaveBeenCalledWith('focus', 'focus');
  });
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
  });

  it('renders inline banner for warning and toasts for info', () => {
    const { container } = renderHost({
      messages: [
        createMessage({
          id: 'warning',
          level: 'warning',
          code: 'auth_required',
          message: '请先登录后再生成答案。',
          ttlMs: null,
          createdAt: 2,
        }),
        createMessage({
          id: 'info',
          level: 'info',
          code: 'retryable',
          message: '请稍后重试。',
          ttlMs: 3000,
          createdAt: 3,
        }),
      ],
    });

    expect(
      container.querySelector('[data-testid="notification-banner"]')
    ).not.toBeNull();
    expect(
      container.querySelectorAll('[data-testid="notification-toast-item"]')
        .length
    ).toBe(1);
    expect(container.textContent).toContain('请先登录后再生成答案。');
    expect(container.textContent).toContain('请稍后重试。');
  });

  it('shows only two toasts with overflow summary', () => {
    const { container } = renderHost({
      messages: [
        createMessage({ id: 't1', message: '1', createdAt: 1 }),
        createMessage({ id: 't2', message: '2', createdAt: 2 }),
        createMessage({ id: 't3', message: '3', createdAt: 3 }),
      ],
    });

    expect(
      container.querySelectorAll('[data-testid="notification-toast-item"]')
        .length
    ).toBe(2);
    expect(
      container.querySelector('[data-testid="notification-toast-overflow"]')
    ).not.toBeNull();
    expect(/\+1\s*(条通知|notifications)/.test(container.textContent ?? '')).toBe(
      true
    );
  });

  it('invokes dismiss and action handlers', async () => {
    const { container, onDismiss, onAction } = renderHost({
      messages: [
        createMessage({
          id: 'auth',
          level: 'warning',
          code: 'permission_denied',
          reason: 'auth_required',
          message: '请先登录后再生成答案。',
          ttlMs: null,
          action: {
            id: 'go_login',
            label: '去登录',
          },
          createdAt: 10,
        }),
      ],
    });
    const buttons = Array.from(container.querySelectorAll('button'));
    const actionButton = buttons.find(button =>
      button.textContent?.includes('去登录')
    );
    const closeButton = buttons.find(button =>
      /Close notification|关闭通知/.test(
        button.getAttribute('aria-label') ?? ''
      )
    );
    if (!actionButton || !closeButton) {
      throw new Error('Expected action/close button');
    }

    await act(async () => {
      actionButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      closeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onAction).toHaveBeenCalledWith({
      messageId: 'auth',
      actionId: 'go_login',
    });
    expect(onDismiss).toHaveBeenCalledWith('auth');
  });

  it('marks host surface as app-no-drag for accurate click hit testing', () => {
    const { container } = renderHost({
      messages: [createMessage({ id: 'host-click', createdAt: 1 })],
    });
    const host = container.querySelector(
      '[data-testid="notification-host"]'
    );
    expect(host?.className).toContain('app-no-drag');
  });

  it('invokes secondary action handler when present', async () => {
    const { container, onAction } = renderHost({
      messages: [
        createMessage({
          id: 'stt-permission',
          level: 'warning',
          code: 'permission_denied',
          reason: 'capture_permission_denied',
          message: '语音识别权限未开启，请先授权后再启动 STT。',
          ttlMs: null,
          action: {
            id: 'request_stt_permission',
            label: '去授权',
          },
          secondaryAction: {
            id: 'retry_stt_start',
            label: '重试启动',
          },
          createdAt: 20,
        }),
      ],
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    const secondaryActionButton = buttons.find(button =>
      button.textContent?.includes('重试启动')
    );
    if (!secondaryActionButton) {
      throw new Error('Expected secondary action button');
    }

    await act(async () => {
      secondaryActionButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    expect(onAction).toHaveBeenCalledWith({
      messageId: 'stt-permission',
      actionId: 'retry_stt_start',
    });
  });

  it('pauses and resumes toast auto-dismiss on hover', async () => {
    const { container, onPauseAutoDismiss, onResumeAutoDismiss } = renderHost({
      messages: [createMessage({ id: 'hover-target', createdAt: 1 })],
    });
    const toast = container.querySelector(
      '[data-testid="notification-toast-item"]'
    ) as HTMLElement | null;
    if (!toast) {
      throw new Error('Toast not found');
    }

    await act(async () => {
      toast.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    await act(async () => {
      toast.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });

    expect(onPauseAutoDismiss).toHaveBeenCalledWith('hover-target', 'hover');
    expect(onResumeAutoDismiss).toHaveBeenCalledWith('hover-target', 'hover');
  });

  it('shows only one highest-priority item while interview is busy', () => {
    const { container } = renderHost({
      isInterviewBusy: true,
      messages: [
        createMessage({
          id: 'warning',
          level: 'warning',
          message: 'warning',
          ttlMs: null,
          createdAt: 3,
        }),
        createMessage({
          id: 'info',
          level: 'info',
          message: 'info',
          ttlMs: 3000,
          createdAt: 4,
        }),
      ],
    });

    expect(
      container.querySelector('[data-testid="notification-banner"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="notification-toast-stack"]')
    ).toBeNull();
  });
});
