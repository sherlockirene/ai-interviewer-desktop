import { openCapabilityMenu } from '../../../../__test__/capabilityCardMenu.fixture';
import { getTtsService } from 'shared/tts/providerCapabilities';
// @vitest-environment jsdom
/** 中文：TTS 卡片仅发出设置意图，云端复用凭据入口，Local 无密钥表单。 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TtsProviderSection } from '../TtsProviderSection';
import { buildTtsSettingsState } from 'renderer/features/settings/model/ttsSettingsModel';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';

afterEach(cleanup);
const createProps = () => {
  const state = buildTtsSettingsState({
    settings: DEFAULT_SETTINGS,
    summaries: {
      aliyun: [
        {
          credentialId: 'existing-key',
          displayMask: '****1234',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
    drafts: {},
    localStatusByService: { 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } },
    localLoading: false,
    loadingKeys: new Set(),
    runtimeServiceKeys: ['aliyun:qwen-tts', 'local-kokoro:kokoro-v1_1'],
  });
  return {
    state: {
      cards: state.cards,
      onSourceChange: vi.fn(),
      onCredentialChange: vi.fn(),
      onModelChange: vi.fn(),
      onVoiceChange: vi.fn(),
      onSelect: vi.fn(),
      onRefresh: vi.fn(),
    },
  };
};
it('renders separate cloud and Local cards and emits an explicit Local selection', () => {
  const props = createProps();
  const { container } = render(<TtsProviderSection {...props} />);
  const local = container.querySelector(
    '[data-tts-provider-id="local-kokoro"]'
  );
  expect(local).not.toBeNull();
  expect(local!.textContent).toContain('Chinese voice 1');
  expect(local!.querySelector('[data-testid="byok-key-select"]')).toBeNull();
  fireEvent.click(local!);
  expect(props.state.onSelect).toHaveBeenCalledWith(
    JSON.stringify(['local-kokoro', 'kokoro-v1_1'])
  );
});
it('hides selection for an undeployed local model without changing settings', () => {
  const props = createProps();
  props.state.cards[1] = {
    ...props.state.cards[1],
    canSelect: false,
    busy: true,
    status: 'loading',
  };
  const { container } = render(<TtsProviderSection {...props} />);
  expect(container.querySelector('[data-testid="tts-local-select"]')).toBeNull();
  expect(props.state.onSelect).not.toHaveBeenCalled();
  expect(container.querySelector('.capability-status')).toBeTruthy();
});

it('keeps the selected control in the card header if runtime readiness changes', () => {
  const props = createProps();
  const localIndex = props.state.cards.findIndex(card => card.source === 'local');
  props.state.cards[localIndex] = {
    ...props.state.cards[localIndex],
    selected: true,
    canSelect: false,
  };
  const { container } = render(<TtsProviderSection {...props} />);
  const card = container.querySelector('[data-tts-provider-id="local-kokoro"]')!;
  expect(card.getAttribute('data-selected')).toBe('true');
  expect(card.querySelector('[data-testid="tts-local-select"]')).toBeNull();
});

it('delegates provider removal to the existing confirmed credential workflow', async () => {
  const props = createProps();
  const remove = vi.fn().mockResolvedValue(undefined);
  const deleteOne = vi.fn().mockResolvedValue(undefined);
  props.state.cards[0] = {
    ...props.state.cards[0],
    credentialId: 'existing-key',
    credentials: [
      {
        credentialId: 'existing-key',
        displayMask: '****1234',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };
  render(
    <TtsProviderSection
      {...props}
      onProviderRemove={remove}
      onCredentialDelete={deleteOne}
    />
  );
  openCapabilityMenu(document.querySelector('[data-tts-provider-id="aliyun"]'));
  await act(async () =>
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }))
  );
  expect(remove).toHaveBeenCalledWith('aliyun');
  expect(deleteOne).not.toHaveBeenCalled();
});

it('Kokoro uses the shared selected button and a separate green Local badge', () => {
  const props = createProps();
  const localCard = props.state.cards.find(card => card.source === 'local')!;
  localCard.selected = true;
  const { container } = render(
    <TtsProviderSection
      {...props}
      availableCardSelected="selected-card-marker"
    />
  );
  const local = container.querySelector(
    '[data-tts-provider-id="local-kokoro"]'
  )!;
  expect(local.querySelector('h3')?.textContent).toBe('Kokoro');
  expect(local.querySelector('[data-testid="tts-local-select"]')).toBeNull();
  expect(local.querySelector('.capability-source-badge')?.getAttribute('data-source')).toBe('local');
  expect(local.getAttribute('data-selected')).toBe('true');
  expect(local.getAttribute('data-selected')).toBe('true');
});

it('offers explicit voice preview and stop with recoverable errors, and explains the usage entry', () => {
  const props = createProps();
  const preview = {
    key: null as string | null,
    status: 'idle' as const,
    onPreview: vi.fn(),
    onStop: vi.fn(),
  };
  const state = { ...props.state, preview };
  const { rerender } = render(<TtsProviderSection state={state} />);
  expect(screen.getByText(/Start Review or Start Exam/).className).toContain(
    'col-span-full'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Preview voice' }));
  const key = props.state.cards.find(card => card.source === 'local')!.key;
  expect(preview.onPreview).toHaveBeenCalledWith(key);
  rerender(
    <TtsProviderSection
      state={{ ...state, preview: { ...preview, key, status: 'playing' } }}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Stop preview' }));
  expect(preview.onStop).toHaveBeenCalledOnce();
  rerender(
    <TtsProviderSection
      state={{ ...state, preview: { ...preview, key, status: 'error' } }}
    />
  );
  expect(screen.queryByRole('alert')).toBeNull();
  expect(
    screen
      .getByRole('button', { name: 'Preview voice' })
      .hasAttribute('disabled')
  ).toBe(false);
});

it('云端音色提供明确的官方样音入口', () => {
  const props = createProps();
  const preview = { key: null, status: 'idle' as const, onPreview: vi.fn(), onStop: vi.fn() };
  const cards = props.state.cards.map(card => card.source === 'byok' ? { ...card, model: 'qwen3-tts-flash', voiceId: 'Cherry', voices: getTtsService('aliyun', 'qwen-tts')?.voices ?? [], canSelect: true } : card);
  render(<TtsProviderSection state={{ ...props.state, cards, preview }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Official voice sample' }));
  expect(preview.onPreview).toHaveBeenCalledWith(cards.find(card => card.source === 'byok')!.key);
});

it('已有模型的 BYOK 卡片仍可显式刷新模型', () => {
  const props = createProps();
  const cards = props.state.cards.map(card => ({ ...card, status: 'ready' as const }));
  render(<TtsProviderSection state={{ ...props.state, cards }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh models' }));
  expect(props.state.onRefresh).toHaveBeenCalledWith(cards.find(card => card.source === 'byok')!.key);
});

it('两种来源共用正式骨架，只有 TTS 组合音色模块', () => {
  const { container } = render(<TtsProviderSection {...createProps()} />);
  expect(container.querySelectorAll('article.capability-card')).toHaveLength(2);
  expect(container.querySelectorAll('.capability-voice')).toHaveLength(2);
  expect(container.querySelector('[data-tts-provider-id="local-kokoro"] [data-field-id="credential"]')).toBeNull();
});

it('同服务商的不同服务保持独立卡片身份，异步操作不会串到其他服务', () => {
  const props = createProps(); const first = props.state.cards[0];
  props.state.cards = [first, { ...first, key: 'second-service', serviceId: 'second-service' }];
  const { container } = render(<TtsProviderSection {...props} />);
  const ids = Array.from(container.querySelectorAll('[data-card-id]')).map(card => card.getAttribute('data-card-id'));
  expect(new Set(ids).size).toBe(2);
});

it('健康 TTS 状态来自其能力投影，不借用文本域的未验证提示', () => {
  const props = createProps(); props.state.cards = props.state.cards.map(card => ({...card,status:'ready' as const}));
  const {container}=render(<TtsProviderSection {...props}/>);
  expect(container.textContent).not.toMatch(/Not verified|待验证/);
});
