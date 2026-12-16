// @vitest-environment jsdom
/** 中文：本地 STT 卡片的选择门禁和部署控件位置回归。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import { afterEach, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import { SttProviderCard } from '../SttProviderCard';

const mocks = vi.hoisted(() => ({ ready: false }));

vi.mock('renderer/features/localModels/useLocalModels', () => ({
  useLocalModels: () => ({ state: { prompted: true, models: LOCAL_MODEL_CATALOG.map(model => ({ model, phase: mocks.ready ? 'ready' : 'missing', downloadedBytes: 0, runtimeReady: true })) }, action: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  mocks.ready = false;
});

const createProps = () => ({
  providerId: 'local-sherpa-onnx' as const,
  service: getSttServiceCapability(
    'local-sherpa-onnx',
    'streaming-zipformer-zh-int8'
  )!,
  bindingId: 'stt:local-sherpa-onnx:streaming-zipformer-zh-int8:local::',
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  isSelected: false,
  source: 'local' as const,
  sourceCapabilities: { local: true, byok: false, server: false },
  lastValidatedAt: null,
  health: null,
  availableCardBase: 'rounded border p-3',
  availableCardSelected: 'selected',
  onServiceSelect: vi.fn(),
  onRemove: vi.fn(),
});

it('已选择的自带凭据语音服务可主动重新验证', () => {
  const onRevalidate = vi.fn();
  render(<SttProviderCard {...createProps()} providerId="tencent-asr" service={getSttServiceCapability('tencent-asr', 'tencent-sentence')!} source="byok" sourceCapabilities={{ local: false, byok: true, server: true }} isSelected onRevalidate={onRevalidate} secretsProfileId="p" credentialId="c" />);
  fireEvent.click(screen.getByRole('button', { name: SETTINGS_PAGE_TEXT.providerSettings.available.revalidate }));
  expect(onRevalidate).toHaveBeenCalledWith('tencent-asr');
});

it('places deployment controls after the local STT description and hides unavailable selection', () => {
  const { container } = render(<SttProviderCard {...createProps()} />);
  const card = container.querySelector('[data-stt-provider-id]')!;
  const description = card.querySelector('header')!;
  const deployment = card.querySelector('.capability-deployment')!;

  expect(card.querySelector('[data-testid="stt-provider-select"]')).toBeNull();
  expect(
    Boolean(
      description.compareDocumentPosition(deployment) &
        Node.DOCUMENT_POSITION_FOLLOWING
    )
  ).toBe(true);
});

it('shows the neutral select action in the card header after deployment', () => {
  mocks.ready = true;
  const { container } = render(<SttProviderCard {...createProps()} />);
  const card = container.querySelector('[data-stt-provider-id]')!;
  expect(card.getAttribute('data-selected')).toBe('false');
  expect(card.getAttribute('tabindex')).toBe('0');
  expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
});

it('STT 共用正式骨架，来源/服务/凭据身份仍由原回调一次提交', () => {
  mocks.ready = true;
  const props = createProps();
  const { container } = render(<SttProviderCard {...props} />);
  const card = container.querySelector('article.capability-card');
  expect(card).not.toBeNull();
  expect(card?.getAttribute('data-stt-binding-id')).toBe(props.bindingId);
  fireEvent.click(card!);
  expect(props.onServiceSelect).toHaveBeenCalledWith(props.providerId, props.service.serviceId, 'local', props.bindingId);
  expect(props.onServiceSelect).toHaveBeenCalledTimes(1);
  expect(card?.querySelector('.capability-voice')).toBeNull();
});
