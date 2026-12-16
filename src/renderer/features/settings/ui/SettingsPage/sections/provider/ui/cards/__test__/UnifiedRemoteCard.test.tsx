// @vitest-environment jsdom
/** 中文：正式远程适配保留原动作身份，公共布局不携带领域业务。 */
import i18n from 'i18n';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { AiProviderCard } from '../AiProviderCard';
import { EmbeddingProviderCard } from '../EmbeddingProviderCard';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { getMemoryHealthKey, memoryHealthTracker } from 'renderer/application/runtime/factories/longTermMemoryHealth';
import { formatTimestamp } from '../../SettingsProviderCardHelpers';

const base = {
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  isSelected: true, source: 'byok' as const,
  sourceCapabilities: { byok: true, server: true },
  selectedByokSecretsProfileId: 'profile-a', selectedByokKeyId: 'key-a',
  byokKeySummaries: [{ credentialId: 'key-a', label: '别名', displayMask: 'sk-…1234', createdAt: 1, updatedAt: 1 }],
  lastValidatedAt: null, errorCode: null,
  selectedModel: 'fixture-model', modelOptions: ['fixture-model'],
  availableCardBase: '', availableCardSelected: '',
  onSourceChange: vi.fn(), onModelChange: vi.fn(), onSelect: vi.fn(), onRemove: vi.fn(),
  onByokKeySelect: vi.fn(), onByokKeyCopy: vi.fn(), onByokKeyDelete: vi.fn(),
};
afterEach(cleanup);
it.each(['ai', 'embedding'] as const)('%s 的已验证和待验证卡片都提供重新验证入口', domain => {
  const onRevalidate = vi.fn();
  const card = domain === 'ai' ? <AiProviderCard {...base} providerId="ollama" onRevalidate={onRevalidate} /> : <EmbeddingProviderCard {...base} providerId="ollama" onRevalidate={onRevalidate} />;
  const { rerender } = render(card);
  fireEvent.click(screen.getByRole('button', { name: i18n.t('settings:capabilityCards.validate') }));
  expect(onRevalidate).toHaveBeenCalledWith('ollama');
  const health = { status: 'valid' as const, code: null, source: 'byok' as const, canRevalidate: true, canDelete: true };
  rerender(domain === 'ai' ? <AiProviderCard {...base} providerId="ollama" onRevalidate={onRevalidate} health={health} /> : <EmbeddingProviderCard {...base} providerId="ollama" onRevalidate={onRevalidate} health={health} />);
  expect(screen.getByRole('button', { name: base.text.revalidate })).toBeDefined();
});
it('重新验证未完成时阻止重复请求', async () => {
  let finish: () => void = () => {};
  const onRevalidate = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  render(<AiProviderCard {...base} providerId="ollama" onRevalidate={onRevalidate} />);
  const button = screen.getByRole('button', { name: i18n.t('settings:capabilityCards.validate') }) as HTMLButtonElement;
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button.disabled).toBe(true);
  expect(onRevalidate).toHaveBeenCalledTimes(1);
  await act(async () => finish());
});
it('实时检测发现服务异常时在对应卡片显示，保留历史验证时间', () => {
  const previous = useSettingsStore.getState();
  const binding = createCapabilityBinding({ domain: 'embedding', providerId: 'ollama', serviceId: 'embedding', source: 'byok', secretsProfileId: 'profile-a', credentialId: 'key-a', modelId: 'fixture-model', validation: 'valid' });
  useSettingsStore.setState({ longTermMemoryEnabled: true, capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { ...previous.capabilitySelectionByDomain, embedding: { domain: 'embedding', bindingId: binding.bindingId, modelId: binding.modelId } } });
  const key = getMemoryHealthKey(useSettingsStore.getState());
  memoryHealthTracker.activate(key);
  memoryHealthTracker.recordProbe(key, 'service_unavailable', Date.now());
  render(<AiProviderCard {...base} providerId="ollama" lastValidatedAt={1700000000000} health={{ status: 'valid', code: null, source: 'byok', canRevalidate: true, canDelete: true }} />);
  expect(screen.getByText(i18n.t('settings:capabilityCards.liveServiceUnavailable'))).toBeDefined();
  expect(screen.getByText(new RegExp(i18n.t('settings:capabilityCards.providerLastVerified')))).toBeDefined();
  useSettingsStore.setState(previous);
});
it('展示当前精确模型与凭据的验证时间，而非服务商旧时间', () => {
  const previous = useSettingsStore.getState();
  const binding = { ...createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'profile-a', credentialId: 'key-a', modelId: 'fixture-model', validation: 'valid' }), lastVerifiedAt: 1800000000000 };
  useSettingsStore.setState({ capabilityBindingsById: { [binding.bindingId]: binding } });
  render(<AiProviderCard {...base} providerId="ollama" lastValidatedAt={1700000000000} />);
  expect(screen.getByText(`${i18n.t('settings:capabilityCards.bindingLastVerified')}: ${formatTimestamp(binding.lastVerifiedAt)}`)).toBeDefined();
  useSettingsStore.setState(previous);
});
it.each(['ai', 'embedding'] as const)('%s 使用公共骨架，选择固定右上角，删除收进底部菜单', domain => {
  const element = domain === 'ai' ? <AiProviderCard {...base} providerId="aliyun" /> : <EmbeddingProviderCard {...base} providerId="aliyun" />;
  const { container } = render(element);
  const card = container.querySelector('article.capability-card');
  expect(card).not.toBeNull();
  expect(card?.getAttribute('data-selected')).toBe('true');
  expect(screen.queryByRole('button', { name: base.text.byokKeyDelete })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: i18n.t('settings:capabilityCards.more') }));
  fireEvent.click(screen.getByRole('menuitem', { name: base.text.byokKeyDelete }));
  expect(base.onByokKeyDelete).toHaveBeenCalledWith('aliyun');
});
it('来源和当前凭据投影独立，编辑冻结精确档案与凭据，不显示空验证时间', () => {
  const onCredentialEdit = vi.fn().mockResolvedValue(true);
  const { container, rerender } = render(<AiProviderCard {...base} providerId="aliyun" onCredentialEdit={onCredentialEdit} />);
  fireEvent.click(screen.getByTestId('byok-credential-edit'));
  expect(onCredentialEdit).toHaveBeenCalledWith({ domain: 'ai', providerId: 'aliyun', secretsProfileId: 'profile-a', credentialId: 'key-a', displayName: '别名' });
  expect(container.textContent).not.toContain(`${base.text.lastValidated}: -`);
  rerender(<AiProviderCard {...base} providerId="aliyun" source="server" onCredentialEdit={onCredentialEdit} />);
  expect(container.querySelector('[data-field-id="credential"]')).toBeNull();
  expect(container.querySelector('.capability-deployment')).toBeNull();
});

it('同步设置意图不插入异步等待行，避免普通选择导致布局跳动', () => {
  render(<AiProviderCard {...base} providerId="aliyun" />);
  fireEvent.click(screen.getByRole('article'));
  expect(screen.queryByRole('status')).toBeNull();
});

it('异常凭据菜单区分删除当前凭据与移除服务商，不出现同名破坏性动作', () => {
  render(<AiProviderCard {...base} providerId="aliyun" health={{status:'invalid',code:'catalog_empty',source:'byok',canRevalidate:true,canDelete:true}}/>);
  fireEvent.click(screen.getByRole('button',{name:i18n.t('settings:capabilityCards.more')}));
  const labels=screen.getAllByRole('menuitem').map(item=>item.textContent);
  expect(new Set(labels).size).toBe(labels.length);
});
