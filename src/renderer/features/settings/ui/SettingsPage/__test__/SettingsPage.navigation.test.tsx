// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SettingsPageProps } from '../types/SettingsPage.types';

const scrolledElements: HTMLElement[] = [];
const scrollIntoView = vi.fn(function (this: HTMLElement) {
  scrolledElements.push(this);
});

vi.mock('renderer/features/settings/ui/SettingsPage/index', async importOriginal => {
  const actual = await importOriginal<
    typeof import('renderer/features/settings/ui/SettingsPage/index')
  >();
  return {
    ...actual,
    listSettingsSections: () => [
      {
        id: 'provider',
        title: 'Provider',
        order: 1,
        validate: () => true,
        render: () => null,
      },
    ],
    SettingsPageSections: ({
      activeSectionId,
    }: {
      activeSectionId: 'all' | string;
    }) =>
      activeSectionId === 'provider' ? (
        <div data-settings-section-frame="provider">
          <div data-provider-id="openai" />
          <div data-embedding-provider-id="ollama" />
          <div
            data-stt-provider-id="tencent-asr"
            data-stt-service-id="tencent-realtime"
          />
          <div data-ocr-provider-id="local-tesseract" />
        </div>
      ) : null,
  };
});

import { SettingsPage } from '../../SettingsPage';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  scrollIntoView.mockClear();
  scrolledElements.splice(0);
});

const renderSettingsPage = (props: Partial<SettingsPageProps>) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(
      <SettingsPage {...(props as SettingsPageProps)} isEmbedded={true} />
    );
  });
  return container;
};

describe('SettingsPage capability navigation', () => {
  it('正式分类顺序以账户开头，默认仍展示通用页且不改变能力选择', () => {
    const selectProvider = vi.fn();
    const container = renderSettingsPage({ onAiProviderChange: selectProvider });
    expect(container.querySelector('[role="tab"]')?.getAttribute('data-testid'))
      .toBe('settings-section-nav-account');
    expect(container.querySelector('[data-testid="settings-section-nav-provider"]')?.getAttribute('aria-selected')).toBe('false');
    expect(selectProvider).not.toHaveBeenCalled();
  });
  it('完整账户入口作为首个分类，不在侧栏重复展示账户浮层', () => {
    const container = renderSettingsPage({
      initialSectionId: 'provider',
      authPanel: <div>完整账户内容</div>,
    });
    expect(container.querySelector('[data-testid="settings-section-nav-account"]')).not.toBeNull();
    expect(container.querySelector('nav')?.textContent).not.toContain('完整账户内容');
    expect(container.querySelector('[data-settings-section-frame="provider"]')).not.toBeNull();
  });
  it('shows account content only after navigating to account, without selecting a provider', () => {
    const selectProvider = vi.fn();
    const container = renderSettingsPage({
      authPanel: <div data-testid="test-account" />,
      onAiProviderChange: selectProvider,
    });
    expect(container.querySelector('[data-testid="test-account"]')).toBeNull();
    act(() => fireEvent.click(container.querySelector('[data-testid="settings-section-nav-account"]') as HTMLElement));
    expect(container.querySelector('[data-testid="test-account"]')).not.toBeNull();
    expect(selectProvider).not.toHaveBeenCalled();
  });
  it.each([
    {
      domain: 'ai',
      providerId: 'openai',
      selector: '[data-provider-id="openai"]',
    },
    {
      domain: 'embedding',
      providerId: 'ollama',
      selector: '[data-embedding-provider-id="ollama"]',
    },
    {
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      selector:
        '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-realtime"]',
    },
    {
      domain: 'ocr',
      providerId: 'local-tesseract',
      selector: '[data-ocr-provider-id="local-tesseract"]',
    },
  ] as const)(
    'selects Provider settings and locates the $domain capability card',
    target => {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        value: scrollIntoView,
      });
      const applied = vi.fn();
      const { selector, ...navigationTarget } = target;

      const container = renderSettingsPage({
        settingsNavigationTarget: {
          section: 'provider',
          ...navigationTarget,
        },
        onSettingsNavigationTargetApplied: applied,
      });

      expect(
        container
          .querySelector('[data-testid="settings-section-nav-provider"]')
          ?.getAttribute('aria-selected')
      ).toBe('true');
      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'center',
      });
      expect(scrolledElements[0]).toBe(container.querySelector(selector));
      expect(applied).toHaveBeenCalledTimes(1);
    }
  );

  it('scrolls to Provider overview when the requested capability card is absent', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    const container = renderSettingsPage({
      settingsNavigationTarget: {
        section: 'provider',
        domain: 'stt',
        providerId: 'removed-provider',
        serviceId: 'removed-service',
      },
      onSettingsNavigationTargetApplied: vi.fn(),
    });

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-settings-section-frame="provider"]')
    ).toBeTruthy();
  });
});
