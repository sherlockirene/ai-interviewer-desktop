// @vitest-environment jsdom
// 正式 Pending 思考开关的紧凑文案、主题状态和固定状态回归。
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import i18n from 'i18n';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import {
  renderPanel,
  setupPendingQuestionPanelTestEnv,
} from './PendingQuestionPanel.test-utils';

setupPendingQuestionPanelTestEnv();

const renderReasoning = (control: 'toggle' | 'fixed_on' | 'fixed_off') => {
  const credential = { secretsProfileId: 'default', credentialId: 'test-key' };
  useSettingsStore.getState().setCapabilityRoute(
    createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      modelId: 'appearance-model',
      validation: 'valid',
      ...credential,
    })
  );
  useSettingsStore.setState({
    aiModelCapabilitiesBySource: {
      ollama: {
        byok: {
          [createCapabilityCredentialKey(credential)]: {
            'appearance-model': {
              inputModalities: ['text'],
              reasoning: {
                supported: true,
                control,
                defaultEnabled: control !== 'fixed_off',
              },
            },
          },
        },
      },
    },
  });
  const { container } = renderPanel({ sttState: 'idle' });
  const toggle = container.querySelector<HTMLButtonElement>(
    '[data-testid="ai-reasoning-toggle"]'
  );
  if (!toggle) throw new Error('Missing reasoning toggle');
  return toggle;
};

describe('紧凑思考开关', () => {
  it.each(['toggle', 'fixed_on', 'fixed_off'] as const)(
    '%s 使用统一短文案并保留完整无障碍说明',
    async control => {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
      const toggle = renderReasoning(control);
      expect(toggle.textContent?.trim()).toBe('Think');
      expect(toggle.getAttribute('aria-label')).toBe(
        i18n.t(
          `pendingQuestionPanel.actions.${control === 'toggle' ? 'reasoningMode' : control === 'fixed_on' ? 'reasoningFixedOn' : 'reasoningFixedOff'}`,
          { ns: 'interview' }
        )
      );
      expect(toggle.querySelector('[data-reasoning-lock]') !== null).toBe(
        control !== 'toggle'
      );
      expect(toggle.hasAttribute('title')).toBe(false);
    }
  );

  it.each(['toggle', 'fixed_on'] as const)(
    '%s 开启后使用主题色，固定开启不被整体压暗',
    control => {
      const toggle = renderReasoning(control);
      expect(toggle.getAttribute('aria-pressed')).toBe('true');
      expect(toggle.classList.contains('bg-[var(--ui-action)]')).toBe(true);
      expect(
        toggle.classList.contains('text-[color:var(--ui-action-foreground)]')
      ).toBe(true);
      expect(toggle.className).not.toContain('disabled:opacity');
      expect(toggle.disabled).toBe(control === 'fixed_on');
    }
  );

  it('固定关闭保持中性色，点击不改变任务参数', () => {
    const toggle = renderReasoning('fixed_off');
    const before = useSettingsStore.getState().aiTaskParameterConfig;
    act(() => toggle.click());
    expect(toggle.disabled).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.classList.contains('bg-[var(--ui-action)]')).toBe(false);
    expect(toggle.parentElement?.querySelector('[role="tooltip"]')?.textContent).toBe(
      i18n.t('pendingQuestionPanel.actions.reasoningFixedOff', {
        ns: 'interview',
      })
    );
    expect(useSettingsStore.getState().aiTaskParameterConfig).toBe(before);
  });

  it('未知能力的禁用开关提供悬浮和键盘焦点说明', () => {
    const { container } = renderPanel({ sttState: 'idle' });
    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="ai-reasoning-toggle"]'
    );
    expect(toggle?.disabled).toBe(true);
    expect(toggle?.hasAttribute('title')).toBe(false);
    expect(toggle?.getAttribute('aria-describedby')).toBeTruthy();
    expect(toggle?.parentElement?.tabIndex).toBe(0);
    const tooltip = toggle?.parentElement?.querySelector<HTMLElement>(
      '[role="tooltip"]'
    );
    expect(tooltip?.textContent).toBe(
      i18n.t('pendingQuestionPanel.actions.reasoningCapabilityUnknown', {
        ns: 'interview',
      })
    );
    expect(tooltip?.className).toContain('group-hover:opacity-100');
    expect(tooltip?.className).toContain('group-focus-visible:opacity-100');
    expect(tooltip?.className).toContain('w-max');
  });
});
