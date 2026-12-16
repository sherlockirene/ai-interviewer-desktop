// @vitest-environment jsdom
// 中文：只使用正式卡片组件，健康指示不得永远显示绿色。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { AiProviderCard } from '../AiProviderCard';
import type { AiProviderCardProps } from '../cardShared';

afterEach(cleanup);
/** 中文：不含真实凭据的卡片投影；所有动作均为测试回调。 */
const props: AiProviderCardProps = {
  providerId: 'deepseek', text: SETTINGS_PAGE_TEXT.providerSettings.available,
  isSelected: true, source: 'byok', sourceCapabilities: { byok: true, server: false },
  selectedByokSecretsProfileId: 'default', selectedByokKeyId: 'fixture',
  byokKeySummaries: [], lastValidatedAt: null, errorCode: null,
  selectedModel: 'deepseek-flash', modelOptions: ['deepseek-flash'],
  availableCardBase: '', availableCardSelected: '',
  onSourceChange: vi.fn(), onModelChange: vi.fn(), onSelect: vi.fn(),
  onRemove: vi.fn(), onByokKeySelect: vi.fn(), onByokKeyCopy: vi.fn(), onByokKeyDelete: vi.fn(),
};
describe('卡片健康点', () => {
  it('未选中的异常 BYOK 也提供重新验证，不要求先选中', () => {
    const onRevalidate = vi.fn();
    render(<AiProviderCard {...props} isSelected={false} onRevalidate={onRevalidate} health={{
      status: 'invalid', code: 'catalog_empty', source: 'byok', canRevalidate: true, canDelete: true,
    }} />);
    fireEvent.click(screen.getByRole('button', { name: props.text.revalidate }));
    expect(onRevalidate).toHaveBeenCalledWith('deepseek');
  });
  it('具体能力异常优先于笼统选择错误，只显示一条说明', () => {
    render(<AiProviderCard {...props} errorCode="provider_source_not_selected" health={{
      status: 'invalid', code: 'catalog_empty', source: 'byok', canRevalidate: true, canDelete: true,
    }} />);
    expect(document.querySelectorAll('[data-capability-status]')).toHaveLength(1);
    expect(document.querySelector('[data-capability-status]')?.textContent).toBe(
      SETTINGS_PAGE_TEXT.providerSettings.available.invalidReasons.catalog_empty
    );
  });
  it('失效为琥珀色局部提示，没有确认健康状态为中性，不假装可用', () => {
    const { rerender } = render(<AiProviderCard {...props} errorCode="provider_not_configured" />);
    expect(screen.getByTestId('provider-card-health-indicator').closest('[data-tone]')?.getAttribute('data-tone')).toBe('warning');
    expect(screen.getByTestId('provider-card-health-indicator').closest('[data-selected]')?.className).toContain('capability-card');
    expect(document.querySelector('[data-capability-status]')).toBeTruthy();
    expect(document.querySelector('[data-capability-footer]')).toBeTruthy();
    rerender(<AiProviderCard {...props} />);
    expect(screen.getByTestId('provider-card-health-indicator').closest('[data-tone]')?.getAttribute('data-tone')).toBe('neutral');
  });
});
