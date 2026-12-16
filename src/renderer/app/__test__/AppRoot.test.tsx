// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

import { useResolutionScale } from 'renderer/shared/hooks/useResolutionScale';
import { AppRoot } from '../AppRoot';

vi.mock('renderer/shared/hooks/useResolutionScale', () => ({
  useResolutionScale: vi.fn(),
}));

const getAuthRuntimeMock = vi.fn(() => ({
  service: {},
}));
const stopAiSettlementRuntimeMock = vi.fn();
const { startModelCapabilityRuntimeMock, stopModelCapabilityRuntimeMock } = vi.hoisted(() => ({ startModelCapabilityRuntimeMock: vi.fn(), stopModelCapabilityRuntimeMock: vi.fn() }));
vi.mock('renderer/application/runtime/bootstrap/modelCapabilityRuntime', () => ({ startModelCapabilityRuntime: () => { startModelCapabilityRuntimeMock(); return stopModelCapabilityRuntimeMock; } }));
const startAiSettlementRuntimeMock = vi.fn(
  (_service: unknown) => stopAiSettlementRuntimeMock
);
const initializeCapabilityCredentialRuntimeMock = vi.fn(() => Promise.resolve());
const windowControlMock = {
  minimize: vi.fn(),
  toggleMaximize: vi.fn().mockResolvedValue(false),
  isMaximized: vi.fn().mockResolvedValue(false),
  close: vi.fn(),
  onMaximizedChange: vi.fn((_callback: (maximized: boolean) => void) =>
    vi.fn()
  ),
};

const setRuntimePlatform = (platform: NodeJS.Platform) => {
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: { runtime: { platform }, window: windowControlMock },
  });
};

vi.mock('renderer/application/runtime/bootstrap/authRuntime', () => ({
  getAuthRuntime: () => getAuthRuntimeMock(),
}));

vi.mock('renderer/application/runtime/bootstrap/aiSettlementRuntime', () => ({
  startAiSettlementRuntime: (service: unknown) =>
    startAiSettlementRuntimeMock(service),
}));

vi.mock(
  'renderer/application/runtime/bootstrap/capabilityCredentialBindingRuntime',
  () => ({
    initializeCapabilityCredentialRuntime: () =>
      initializeCapabilityCredentialRuntimeMock(),
  })
);

vi.mock('../AppProviders', () => ({
  AppProviders: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('renderer/features/legal/eula/EulaAcceptanceGate', () => ({
  EulaAcceptanceGate: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('../routes', () => ({
  AppRoutes: () => <div data-testid="app-routes" />,
}));

const mountedRoots: ReturnType<typeof createRoot>[] = [];

describe('AppRoot', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
    Reflect.deleteProperty(window, 'App');
    vi.clearAllMocks();
  });

  it('initializes auth runtime and settlement runtime on mount', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<AppRoot />);
      await Promise.resolve();
    });

    expect(useResolutionScale).toHaveBeenCalled();
    expect(getAuthRuntimeMock).toHaveBeenCalledTimes(1);
    expect(startAiSettlementRuntimeMock).toHaveBeenCalledTimes(1);
    expect(startAiSettlementRuntimeMock).toHaveBeenCalledWith(
      getAuthRuntimeMock.mock.results[0]?.value.service
    );
    expect(startModelCapabilityRuntimeMock).toHaveBeenCalledTimes(1);
  });

  it('在能力凭据引用迁移完成前不创建业务路由', async () => {
    let resolveInitialization: (() => void) | undefined;
    initializeCapabilityCredentialRuntimeMock.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveInitialization = resolve;
        })
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<AppRoot />);
    });

    expect(container.querySelector('[data-testid="app-routes"]')).toBeNull();

    await act(async () => {
      resolveInitialization?.();
    });

    expect(initializeCapabilityCredentialRuntimeMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="app-routes"]')).not.toBeNull();
  });

  it('使用指定的路由树时仍等待应用运行时准备完成', async () => {
    let resolveInitialization: (() => void) | undefined;
    initializeCapabilityCredentialRuntimeMock.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveInitialization = resolve;
        })
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <AppRoot routes={<div data-testid="injected-route-tree" />} />
      );
    });

    expect(
      container.querySelector('[data-testid="injected-route-tree"]')
    ).toBeNull();

    await act(async () => {
      resolveInitialization?.();
    });

    expect(
      container.querySelector('[data-testid="injected-route-tree"]')
    ).not.toBeNull();
    expect(container.querySelector('[data-testid="app-routes"]')).toBeNull();
  });

  it('Windows 路由挂载在自绘标题栏下方的应用视口中', async () => {
    setRuntimePlatform('win32');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<AppRoot />);
      await Promise.resolve();
    });

    const frame = container.querySelector('[data-windows-app-frame]');
    const content = container.querySelector('[data-windows-app-content]');
    expect(frame).not.toBeNull();
    expect(content?.querySelector('[data-testid="app-routes"]')).not.toBeNull();
    expect(container.querySelector('[data-windows-titlebar]')).not.toBeNull();
    expect(windowControlMock.isMaximized).toHaveBeenCalledOnce();
    expect(windowControlMock.onMaximizedChange).toHaveBeenCalledOnce();
  });

  it('macOS 不显示 Windows 自绘标题栏，路由结构保持原样', async () => {
    setRuntimePlatform('darwin');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<AppRoot />);
      await Promise.resolve();
    });

    expect(container.querySelector('[data-windows-app-frame]')).toBeNull();
    expect(container.querySelector('[data-windows-titlebar]')).toBeNull();
    expect(container.querySelector('[data-testid="app-routes"]')).not.toBeNull();
  });

});
