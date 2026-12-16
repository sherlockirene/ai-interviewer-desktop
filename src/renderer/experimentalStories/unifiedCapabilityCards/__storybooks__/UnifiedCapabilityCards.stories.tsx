/** 中文：同一卡片覆盖五域、三来源与状态全集，只在实验 Storybook 加载。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { CapabilityCardGallery } from '../CapabilityCardGallery';
import { EXCEPTION_SCENARIOS } from '../capabilityCardExceptionScenarios';
import { GALLERY_COPY } from '../capabilityCardPreviewData';
import {
  CURRENT_SCENARIOS,
  DEPLOYMENT_SCENARIOS,
  LONG_CATALOG_SCENARIO,
  SOURCE_MATRIX_SCENARIOS,
  SOURCE_SWITCH_SCENARIO,
} from '../capabilityCardScenarios';

const meta = {
  title: 'Experimental/AI Services/Unified Capability Cards',
  component: CapabilityCardGallery,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent:
            context.globals.accent === 'blue'
              ? 'blue'
              : context.globals.accent === 'violet'
                ? 'violet'
                : 'mint',
        }}
      >
        <Story />
      </ThemeScope>
    ),
  ],
  args: { title: 'AI 服务', scenarios: CURRENT_SCENARIOS },
} satisfies Meta<typeof CapabilityCardGallery>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CurrentCapabilities: Story = {};
export const LayeredComposition: Story = {
  args: {
    title: '来源模块与能力模块',
    note: GALLERY_COPY.future,
    scenarios: [
      SOURCE_SWITCH_SCENARIO,
      SOURCE_MATRIX_SCENARIOS[2],
      SOURCE_MATRIX_SCENARIOS[5],
      EXCEPTION_SCENARIOS[3],
    ],
  },
};
export const SourceMatrix: Story = {
  args: {
    title: '五域 × 三来源',
    note: GALLERY_COPY.future,
    scenarios: SOURCE_MATRIX_SCENARIOS,
  },
};
export const LocalLifecycle: Story = {
  args: { title: '本地资源生命周期', scenarios: DEPLOYMENT_SCENARIOS },
};
export const ConfigurationStates: Story = {
  args: { title: '配置、授权与会话状态', scenarios: EXCEPTION_SCENARIOS },
};
export const NarrowCards: Story = {
  args: {
    title: '窄卡片',
    scenarios: [
      LONG_CATALOG_SCENARIO,
      CURRENT_SCENARIOS[3],
      DEPLOYMENT_SCENARIOS[2],
    ],
    narrow: true,
  },
};
