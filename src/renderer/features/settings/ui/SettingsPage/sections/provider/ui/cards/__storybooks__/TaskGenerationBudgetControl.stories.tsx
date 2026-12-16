// 中文：生成意图的独立可视化状态；操作仍由统一设置回调承接。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { useArgs } from 'storybook/preview-api';
import { TaskGenerationBudgetControl } from '../TaskGenerationBudgetControl';
import { TokenBudgetControl } from '../TokenBudgetControl';

const meta = {
  title: 'Components/SettingsPage/TaskGenerationBudget',
  component: TaskGenerationBudgetControl,
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return (
      <div className="space-y-3">
        <TokenBudgetControl
          id="ai-default-generation-limit"
          label={args.text.defaultBudget}
          value={args.defaultMaxOutputTokens}
          range={{ min: 1 }}
          onChange={value => {
            if (value !== undefined)
              updateArgs({ defaultMaxOutputTokens: value });
          }}
        />
        <TaskGenerationBudgetControl
          {...args}
          onChange={override => updateArgs({ override: override ?? undefined })}
        />
      </div>
    );
  },
  args: {
    taskType: 'interview-answer',
    providerId: 'ollama',
    modelId: 'model',
    defaultMaxOutputTokens: 8192,
    text: SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides,
    onChange: () => undefined,
  },
  decorators: [
    Story => (
      <div className="max-w-lg p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TaskGenerationBudgetControl>;
export default meta;
type Story = StoryObj<typeof meta>;
export const FollowDefault: Story = {
  args: {
    modelCapability: { maxOutputTokens: 65536, contextWindowTokens: 200000 },
  },
};
export const TaskOverride: Story = {
  args: {
    override: { maxOutputTokens: 2048 },
    modelCapability: { maxOutputTokens: 8192, contextWindowTokens: 32000 },
  },
};
export const ModelClamped: Story = {
  args: {
    modelCapability: { contextWindowTokens: 32000, maxOutputTokens: 4096 },
  },
};
export const UnknownWindow: Story = { args: { modelCapability: undefined } };
export const KnownWindowUnknownOutput: Story = {
  args: {
    modelId: 'openbmb/minicpm5:latest',
    modelCapability: {
      contextWindowTokens: 131072,
      runtimeContextWindowConfigurable: true,
    },
  },
};
export const KnownOutputUnknownWindow: Story = {
  args: {
    override: { maxOutputTokens: 2048 },
    modelCapability: { maxOutputTokens: 8192 },
  },
};
export const UnknownLimitsLegacyOverride: Story = {
  args: {
    override: { maxOutputTokens: 2048, contextWindowTokens: 11111111111 },
  },
};
export const DeepSeekMetadata: Story = {
  args: {
    providerId: 'deepseek',
    modelId: 'deepseek-flash',
    override: { maxOutputTokens: 8192 },
    modelCapability: { maxOutputTokens: 393216, contextWindowTokens: 1048576 },
  },
};
export const DashScopeMetadata: Story = {
  args: {
    providerId: 'aliyun',
    modelId: 'qwen3.6-flash',
    override: { maxOutputTokens: 8192 },
    modelCapability: { maxOutputTokens: 65536, contextWindowTokens: 1000000 },
  },
};
export const DeepSeekFollowDefault: Story = {
  args: {
    providerId: 'deepseek',
    modelId: 'deepseek-flash',
    modelCapability: { maxOutputTokens: 393216, contextWindowTokens: 1048576 },
  },
};
export const UnsupportedLimit: Story = {
  args: { providerId: 'volcengine', modelId: 'unverified' },
};
/** 中文：数值与协议均未知，不显示生效承诺；正式选择保持不变。 */
export const UnknownOutputUnsupportedProtocol: Story = {
  args: {
    providerId: 'custom-provider',
    modelId: 'unknown-model',
    modelCapability: undefined,
  },
};
/** 中文：只未知数值上限，协议已确认支持；默认额度仍可执行。 */
export const UnknownOutputExecutableProtocol: Story = {
  args: {
    providerId: 'ollama',
    modelId: 'unknown-limit',
    modelCapability: undefined,
  },
};
export const CustomWindow: Story = {
  args: {
    override: { maxOutputTokens: 2048, contextWindowTokens: 10000 },
    modelCapability: { contextWindowTokens: 32000 },
  },
};
export const KnownRange: Story = {
  args: {
    override: { maxOutputTokens: 2048 },
    modelCapability: { maxOutputTokens: 8192, contextWindowTokens: 32000 },
  },
};
export const InvalidWindow: Story = {
  args: {
    override: { maxOutputTokens: 2048, contextWindowTokens: 1024 },
    modelCapability: { maxOutputTokens: 8192, contextWindowTokens: 32000 },
  },
};

/** 中文：分离协议仅正文受思考模式上限裁剪，合计预算展示实际分配值。 */
export const ThinkingAnswerClamped: Story = {
  args: {
    providerId: 'aliyun',
    modelId: 'qwen3-max',
    reasoning: { mode: 'enabled' },
    modelCapability: {
      contextWindowTokens: 262144,
      maxOutputTokens: 65536,
      reasoning: { maxOutputTokens: 1024, maxBudgetTokens: 81920 },
    },
  },
};
/** 中文：只支持正文限额的思考模型不能伪装成支持总生成限额。 */
export const AnswerOnlyThinkingUnsupported: Story = {
  args: {
    providerId: 'aliyun',
    modelId: 'answer-only',
    reasoning: { mode: 'enabled' },
    modelCapability: {
      generationLimit: 'answer',
      maxOutputTokens: 8192,
      contextWindowTokens: 32768,
      reasoning: { supported: true, defaultEnabled: true },
    },
  },
};
