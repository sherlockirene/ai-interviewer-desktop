// 中文：紧凑参数弹层的真实可操作状态，不模拟请求或另建参数算法。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { TaskModelParametersControl } from '../TaskModelParametersControl';

const meta = {
  title: 'Components/SettingsPage/TaskModelParameters',
  component: TaskModelParametersControl,
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return (
      <div className="w-full max-w-md p-4">
        <TaskModelParametersControl
          {...args}
          onChange={value => updateArgs({ override: value ?? undefined })}
        />
      </div>
    );
  },
  args: {
    onChange: () => undefined,
    taskType: 'interview-answer',
    bindingId: 'storybook-binding',
    providerId: 'deepseek',
    modelId: 'DeepSeek-V4.1-Flash',
    defaultMaxOutputTokens: 8192,
    reasoning: { mode: 'model_default' },
    modelCapability: {
      maxOutputTokens: 393216,
      contextWindowTokens: 1048576,
      generationLimit: 'total',
      reasoning: {
        supported: true,
        defaultEnabled: true,
        efforts: ['low', 'high', 'max'],
        defaultEffort: 'high',
      },
    },
    text: SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides,
  },
} satisfies Meta<typeof TaskModelParametersControl>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Inherited: Story = {};
/** 中文：继承全局最高档位，节点和有效文本必须一致。 */
export const InheritedMaxEffort: Story = {
  args: { reasoning: { mode: 'enabled', effort: 'max' } },
};
/** 中文：历史字段不影响模型默认，也不能被编辑器重新启用。 */
export const HistoricalModelDefault: Story = {
  args: {
    override: {
      reasoning: { mode: 'model_default', effort: 'max', budgetTokens: 16384 },
    },
  },
};
/** 中文：已发现模型只声明思考开关，没有高级参数时不出现空入口。 */
export const NoAdvancedParameters: Story = {
  args: {
    modelCapability: { reasoning: { supported: true, defaultEnabled: true } },
  },
};
export const CustomEffort: Story = {
  args: {
    override: {
      maxOutputTokens: 4096,
      reasoning: { mode: 'enabled', effort: 'max' },
    },
  },
};
export const ToggleOnly: Story = {
  args: {
    providerId: 'ollama',
    modelId: 'toggle-model',
    modelCapability: {
      reasoning: { supported: true, defaultEnabled: false },
      maxOutputTokens: 8192,
      contextWindowTokens: 131072,
    },
  },
};
export const FixedOnWithEffort: Story = {
  args: {
    providerId: 'ollama',
    modelId: 'fixed-thinking',
    modelCapability: {
      maxOutputTokens: 8192,
      reasoning: {
        supported: true,
        control: 'fixed_on',
        efforts: ['low', 'medium', 'high'],
        defaultEffort: 'medium',
      },
    },
  },
};
export const FixedOff: Story = {
  args: {
    modelCapability: {
      maxOutputTokens: 8192,
      reasoning: { supported: true, control: 'fixed_off' },
    },
  },
};
export const BudgetOnly: Story = {
  args: {
    providerId: 'aliyun',
    modelId: 'budget-model',
    modelCapability: {
      maxOutputTokens: 32768,
      contextWindowTokens: 131072,
      generationLimit: 'separate',
      reasoning: { supported: true, maxBudgetTokens: 16384 },
    },
    override: { reasoning: { mode: 'enabled', budgetTokens: 4096 } },
  },
};
export const Unsupported: Story = {
  args: { modelCapability: { reasoning: { supported: false } } },
};
export const Unknown: Story = {
  args: {
    providerId: 'custom-provider',
    modelId: 'unknown-model',
    modelCapability: undefined,
  },
};
export const Loading: Story = {
  args: {
    providerId: 'custom-provider',
    modelId: 'loading-model',
    modelCapability: undefined,
    capabilityState: 'loading',
  },
};
export const CapabilityError: Story = {
  args: {
    providerId: 'custom-provider',
    modelId: 'error-model',
    modelCapability: undefined,
    capabilityState: 'error',
  },
};
export const UnsupportedSavedEffort: Story = {
  args: { override: { reasoning: { mode: 'enabled', effort: 'medium' } } },
};
export const AdvancedBudget: Story = {
  args: {
    override: {
      maxOutputTokens: 8192,
      contextWindowTokens: 131072,
      reasoning: { mode: 'enabled', effort: 'high' },
    },
  },
};
