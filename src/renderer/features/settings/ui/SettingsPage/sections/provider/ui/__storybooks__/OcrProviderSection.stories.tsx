/** 中文：正式 OCR 卡片的部署前/中/后与错误状态，所有动作只记录不联网。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { buildOcrSettingsState } from 'renderer/features/settings/model/ocrSettingsModel';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import type { LocalModelPhase } from 'shared/localModels/types';
import { OcrProviderSection } from '../OcrProviderSection';
const cards = (phase: LocalModelPhase = 'ready', runtimeReady = true) =>
  buildOcrSettingsState({
    settings: DEFAULT_SETTINGS,
    runtimeAvailableProviders: ['local-tesseract', 'local-ppocr'],
    localModels: {
      prompted: true,
      models: LOCAL_MODEL_CATALOG.map(model => ({
        model,
        phase,
        runtimeReady,
        downloadedBytes:
          phase === 'ready'
            ? model.sizeBytes
            : phase === 'downloading' || phase === 'paused'
              ? Math.round(model.sizeBytes * 0.45)
              : 0,
      })),
    },
  }).cards;
const meta = {
  title: '设置/本地文字识别',
  component: OcrProviderSection,
  args: { cards: cards(), onSelect: fn(), onModelAction: fn() },
} satisfies Meta<typeof OcrProviderSection>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Ready: Story = {};
export const Missing: Story = { args: { cards: cards('missing') } };
export const Downloading: Story = { args: { cards: cards('downloading') } };
export const Paused: Story = { args: { cards: cards('paused') } };
export const Failed: Story = { args: { cards: cards('failed') } };
export const RuntimeUnavailable: Story = {
  args: { cards: cards('missing', false) },
};
