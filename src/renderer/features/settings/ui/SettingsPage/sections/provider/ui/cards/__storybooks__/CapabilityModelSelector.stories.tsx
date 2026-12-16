// Stories for the searchable model selector used by AI and Embedding settings.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { CapabilityModelSelector } from '../CapabilityModelSelector';

/** 中文：构造长模型目录，复用设置页实际使用的本地化标签。 */
const longModelCatalog = [
  'qwen3.8-max',
  'qwen3.8-flash',
  ...Array.from({ length: 40 }, (_, index) => `qwen-model-${index}`),
];

/** 中文：模型选择器的默认展示文案与绑定状态。 */
const baseArgs = {
  label: SETTINGS_PAGE_TEXT.providerSettings.available.modelLabel,
  placeholder: SETTINGS_PAGE_TEXT.providerSettings.available.modelPlaceholder,
  searchPlaceholder:
    SETTINGS_PAGE_TEXT.providerSettings.available.modelSearchPlaceholder,
  noResults: SETTINGS_PAGE_TEXT.providerSettings.available.modelSearchNoResults,
  selectedLabel: SETTINGS_PAGE_TEXT.providerSettings.available.selected,
  modelOptions: longModelCatalog,
  selectedModel: 'qwen3.8-max',
  onModelChange: () => undefined,
};

const meta = {
  title: 'Components/SettingsPage/CapabilityModelSelector',
  component: CapabilityModelSelector,
  args: baseArgs,
  decorators: [
    Story => (
      <div className="max-w-md p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapabilityModelSelector>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：长目录先展示单行选择器，打开后再搜索并保留当前绑定。 */
export const SearchableCatalog: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('provider-model-trigger'));
    const search = canvas.getByTestId('provider-model-search');
    await userEvent.type(search, 'flash');

    await expect(
      canvas.getByTestId('provider-model-trigger')
    ).toHaveTextContent('qwen3.8-max');
    await expect(
      canvas.getByTestId('provider-model-option-qwen3.8-flash')
    ).toBeVisible();
    await expect(
      canvas.queryByTestId('provider-model-option-qwen-model-1')
    ).toBeNull();
  },
};

/** 中文：无匹配项时显示明确提示，但仍保留当前已绑定的模型选项。 */
export const NoMatches: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('provider-model-trigger'));
    await userEvent.type(
      canvas.getByTestId('provider-model-search'),
      'model-that-does-not-exist'
    );
    await expect(canvas.getByRole('status')).toBeVisible();
    await expect(
      canvas.getByTestId('provider-model-option-qwen3.8-max')
    ).toHaveAttribute('aria-selected', 'true');
  },
};

/** 中文：目录较短时直接显示选项，不增加不必要的搜索控件。 */
export const ShortCatalog: Story = {
  args: {
    ...baseArgs,
    modelOptions: ['qwen3.8-max', 'qwen3.8-flash'],
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).queryByTestId('provider-model-search')
    ).toBeNull();
  },
};

/** 中文：已保存但已不在当前来源目录的模型保留展示，并禁止重新选中。 */
export const SelectedModelUnavailable: Story = {
  args: {
    ...baseArgs,
    selectedModel: 'removed-model',
    selectedModelUnavailable: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('provider-model-trigger'));
    const unavailableOption = canvas.getByTestId(
      'provider-model-option-removed-model'
    );
    await expect(unavailableOption).toHaveAttribute('aria-selected', 'true');
    await expect(unavailableOption).toHaveAttribute('aria-disabled', 'true');
  },
};
