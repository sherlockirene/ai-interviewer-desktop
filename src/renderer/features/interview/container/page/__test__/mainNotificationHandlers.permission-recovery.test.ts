// @vitest-environment jsdom
// Additional permission recovery tests for main notification handlers.
import { describe, expect, it, vi } from 'vitest';

import { createMainNotificationActionHandler } from '../mainNotificationHandlers';

const notify = vi.fn();

vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => ({
    center: { notify },
  }),
}));

const buildDeps = () => {
  const dismiss = vi.fn();
  const handleUserAction = vi.fn();

  return {
    dismiss,
    handleUserAction,
    deps: {
      app: {
        authorization: {
          detect: vi.fn(),
        },
      } as unknown as typeof window.App,
      notificationState: {
        messages: [
          {
            id: 'perm-1',
            level: 'warning',
            code: 'permission_denied',
            reason: 'capture_permission_denied',
            message: '需要权限',
            action: {
              id: 'request_stt_permission',
              label: '去授权',
            },
            secondaryAction: {
              id: 'retry_stt_start',
              label: '重试启动',
            },
            ttlMs: null,
            dedupeKey: 'k1',
            createdAt: 1,
          },
        ],
        dismiss,
        pauseAutoDismiss: vi.fn(),
        resumeAutoDismiss: vi.fn(),
      },
      setActiveModal: vi.fn(),
      viewState: {
        status: 'idle',
        stt: { status: 'idle' },
        ai: { status: 'idle' },
      },
      replayOverlayViewState: {
        mode: 'default',
      },
      handleUserAction,
      requestMicPermission: vi.fn(),
      requestSttMacosAuthorization: vi.fn(),
    },
  };
};

describe('mainNotificationHandlers permission recovery supplement', () => {
  it('does not let a failed notification-layer detect block the public STT start flow', async () => {
    notify.mockReset();
    const { deps, dismiss, handleUserAction } = buildDeps();
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;
    detect.mockRejectedValue(new Error('detect failed'));

    const handler = createMainNotificationActionHandler(deps as never);
    handler({ messageId: 'perm-1', actionId: 'retry_stt_start' });

    await Promise.resolve();
    await Promise.resolve();

    expect(notify).not.toHaveBeenCalled();
    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledWith('perm-1');
  });

  it('starts STT directly when authorization API is unavailable', async () => {
    const { deps, dismiss, handleUserAction } = buildDeps();
    deps.app = {} as typeof window.App;

    const handler = createMainNotificationActionHandler(deps as never);
    handler({ messageId: 'perm-1', actionId: 'retry_stt_start' });

    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(dismiss).toHaveBeenCalledWith('perm-1');
  });

  it('重试 STT 时直接回到公共启动链，不在通知层重复检测权限', async () => {
    const { deps, handleUserAction } = buildDeps();
    const detect = deps.app?.authorization?.detect as ReturnType<typeof vi.fn>;
    const handler = createMainNotificationActionHandler(deps as never);

    handler({ messageId: 'perm-1', actionId: 'retry_stt_start' });
    await Promise.resolve();
    await Promise.resolve();

    expect(handleUserAction).toHaveBeenCalledWith({ type: 'STT_START' });
    expect(detect).not.toHaveBeenCalled();
  });
});
