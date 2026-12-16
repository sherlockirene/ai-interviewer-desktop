// 中文：正式任务分组组件的可操作 Story，参数保存只修改夹具，不连接真实账户。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { useArgs } from 'storybook/preview-api';
import { TaskModelSettingsSection } from '../TaskModelSettingsSection';

const meta = {
  title: 'Components/SettingsPage/TaskModelSettings',
  component: TaskModelSettingsSection,
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return (
      <div className="mx-auto max-w-3xl p-4">
        <TaskModelSettingsSection
          {...args}
          onTaskModelOverrideChange={(taskType, model) =>
            updateArgs({
              taskModelOverrides: {
                ...args.taskModelOverrides,
                [taskType]: model,
              },
            })
          }
          onTaskResourceOverrideChange={(bindingId, model, taskType, value) =>
            updateArgs({
              aiTaskParameterConfig: {
                ...args.aiTaskParameterConfig,
                [bindingId]: {
                  ...args.aiTaskParameterConfig?.[bindingId],
                  [model]: {
                    ...args.aiTaskParameterConfig?.[bindingId]?.[model],
                    [taskType]: value ?? undefined,
                  },
                },
              },
            })
          }
        />{' '}
      </div>
    );
  },
  args: {
    providerId: 'deepseek',
    source: 'byok',
    selectedByokSecretsProfileId: 'default',
    selectedByokKeyId: 'storybook',
    selectedModel: 'deepseek-flash',
    modelOptions: ['deepseek-flash', 'deepseek-v4-pro'],
    aiDefaultMaxOutputTokens: 8192,
    aiDefaultReasoning: { mode: 'model_default' },
    taskModelOverrides: { 'interview-context-resume': 'deepseek-v4-pro' },
    modelCapabilities: {
      'deepseek-flash': {
        contextWindowTokens: 1048576,
        maxOutputTokens: 393216,
        reasoning: {
          supported: true,
          defaultEnabled: true,
          efforts: ['low', 'high', 'max'],
          defaultEffort: 'high',
        },
      },
      'deepseek-v4-pro': {
        contextWindowTokens: 1048576,
        maxOutputTokens: 393216,
        reasoning: {
          supported: true,
          defaultEnabled: true,
          efforts: ['low', 'high', 'max'],
          defaultEffort: 'high',
        },
      },
    },
    text: SETTINGS_PAGE_TEXT.providerSettings.available,
  },
} satisfies Meta<typeof TaskModelSettingsSection>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Customized: Story = {};
export const AllInherited: Story = { args: { taskModelOverrides: {} } };
export const UnavailableModel: Story = {
  args: {
    taskModelOverrides: { 'interview-context-resume': 'removed-model' },
    taskModelOverrideUnavailable: { 'interview-context-resume': true },
  },
};
