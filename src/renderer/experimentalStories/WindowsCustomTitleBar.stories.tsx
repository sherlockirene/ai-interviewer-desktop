// 中文：在正式 Windows 窗口框架中验收标题栏与主屏几何边界。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { WindowsApplicationFrame } from 'renderer/app/WindowsApplicationFrame';
import { MainScreenShell } from 'renderer/features/interview/ui/layout/MainScreenShell';
import { QuickControlsView } from 'renderer/features/stt/ui/quickControls/QuickControlsView';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';

function WindowsCustomTitleBarPreview() {
  return (
    <WindowsApplicationFrame>
      <MainScreenShell
        isReplayListCollapsed={false}
        sidebar={
          <aside className="flex h-full flex-col gap-3 rounded-xl bg-[var(--ui-surface-raised)] p-3 text-[var(--ui-text-primary)]">
            <div className="mb-1 text-xs font-semibold">面试会话</div>
            {['系统设计模拟面试', '行为面试练习', '缓存与限流复盘'].map(
              (item, index) => (
                <div
                  className={`rounded-lg px-3 py-2.5 text-xs ${index === 0 ? 'bg-[var(--ui-accent-soft)] text-[var(--ui-text-primary)]' : 'text-[var(--ui-text-secondary)]'}`}
                  key={item}
                >
                  {item}
                </div>
              )
            )}
            <div className="mt-auto rounded-lg border border-[var(--ui-border)] p-3 text-[11px] text-[var(--ui-text-secondary)]">
              最近练习{' '}
              <strong className="ml-1 text-[var(--ui-text-primary)]">
                5 次
              </strong>
            </div>
          </aside>
        }
        content={
          <section className="flex min-h-[560px] flex-col gap-4 p-5 text-[var(--ui-text-primary)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[var(--ui-text-subtle)]">
                  模拟面试 · 系统设计
                </p>
                <h1 className="mt-1 text-lg font-semibold">问题与回答</h1>
              </div>
              <span className="rounded-full bg-[var(--ui-status-success-surface)] px-3 py-1 text-[11px] text-[var(--ui-status-success)]">
                进行中
              </span>
            </div>
            <article className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-5">
              <p className="text-[11px] text-[var(--ui-text-subtle)]">
                当前问题
              </p>
              <h2 className="mt-2 text-base font-medium leading-7">
                首页热点视频突然获得百倍流量，你会如何设计缓存和限流方案？
              </h2>
            </article>
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
              <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-4">
                <p className="text-xs font-medium">回答记录</p>
                <p className="mt-3 max-w-xl text-xs leading-6 text-[var(--ui-text-secondary)]">
                  可以从热点识别、缓存分层和流量治理三个方向展开，并结合降级策略与监控指标说明验证方式。
                </p>
              </div>
              <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-4">
                <p className="text-xs font-medium">本轮状态</p>
                <div className="mt-4 flex items-center gap-4">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border-[6px] border-[var(--ui-accent)] text-lg font-semibold text-[var(--ui-accent)]">
                    3/5
                  </div>
                  <div className="space-y-2 text-xs text-[var(--ui-text-secondary)]">
                    <p>预计剩余 8 分钟</p>
                    <p>回答已自动保存</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        }
        statusBar={
          <div className="flex h-8 items-center justify-between px-4 text-[10px] text-[var(--ui-text-subtle)]">
            <span>麦克风已就绪</span>
            <span>AI Interviewer · Windows</span>
          </div>
        }
        pendingQuestion={
          <div className="flex h-14 items-center justify-between rounded-xl bg-[var(--ui-surface-raised)] px-4 text-xs text-[var(--ui-text-secondary)]">
            <span>下一题草稿</span>
            <span className="rounded-md bg-[var(--ui-accent)] px-3 py-1.5 font-medium text-[var(--ui-accent-contrast)]">
              确认下一题
            </span>
          </div>
        }
        dialogs={null}
        quickControls={
          <QuickControlsView
            audioDevices={[]}
            opacityPercent={100}
            isAlwaysOnTop={false}
            toggleLabel="切换悬浮窗"
            pinLabel="窗口置顶"
            activeDeviceId=""
            isCollapsed
            onAudioDeviceSelect={() => undefined}
            onRefreshAudioDevices={() => undefined}
            onOpacityChange={() => undefined}
            onToggleAlwaysOnTop={() => undefined}
            onToggleCollapsed={() => undefined}
          />
        }
        notifications={null}
      />
    </WindowsApplicationFrame>
  );
}

const installWindowsRuntime = () => {
  const previousApp = Object.getOwnPropertyDescriptor(window, 'App');
  Object.defineProperty(window, 'App', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: {
      ...(window.App ?? {}),
      runtime: { ...window.App?.runtime, platform: 'win32' },
      window: {
        onMaximizedChange: () => () => undefined,
        isMaximized: async () => false,
        close: () => undefined,
        minimize: () => undefined,
        toggleMaximize: async () => false,
      },
    },
  });

  return () => {
    if (previousApp) {
      Object.defineProperty(window, 'App', previousApp);
    } else {
      Reflect.deleteProperty(window, 'App');
    }
  };
};

const meta = {
  title: 'Experimental/Windows/Custom Title Bar',
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'windowsAppDesktop',
      viewports: {
        windowsAppDesktop: {
          name: 'Windows App · 1440 × 900',
          styles: { width: '1440px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  beforeEach: installWindowsRuntime,
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'blue',
        }}
        className="h-screen w-screen overflow-hidden"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullApplicationWindow: Story = {
  render: () => <WindowsCustomTitleBarPreview />,
  play: async ({ canvasElement }) => {
    const frameContent = canvasElement.querySelector<HTMLElement>(
      '[data-windows-app-content]'
    );
    const shell = canvasElement.querySelector<HTMLElement>(
      '[data-testid="main-screen-shell"]'
    );
    const statusBar = canvasElement.querySelector<HTMLElement>(
      '[data-testid="main-shell-status-bar"]'
    );
    const quickControls = canvasElement.querySelector<HTMLElement>(
      '[data-testid="quick-controls"]'
    );

    expect(frameContent).not.toBeNull();
    expect(shell).not.toBeNull();
    expect(statusBar).not.toBeNull();
    expect(quickControls).not.toBeNull();
    if (!frameContent || !shell || !statusBar || !quickControls) {
      throw new Error('Windows layout geometry targets were not rendered');
    }

    const frameRect = frameContent.getBoundingClientRect();
    const shellRect = shell.getBoundingClientRect();
    const statusRect = statusBar.getBoundingClientRect();
    const quickRect = quickControls.getBoundingClientRect();
    const withinOnePixel = (actual: number, expected: number) =>
      Math.abs(actual - expected) <= 1;

    for (const [actual, expected] of [
      [shellRect.left, frameRect.left],
      [shellRect.top, frameRect.top],
      [shellRect.right, frameRect.right],
      [shellRect.bottom, frameRect.bottom],
      [statusRect.left, shellRect.left],
      [statusRect.right, shellRect.right],
      [statusRect.bottom, shellRect.bottom],
      [quickRect.right, shellRect.right],
    ]) {
      expect(withinOnePixel(actual, expected)).toBe(true);
    }
  },
};
