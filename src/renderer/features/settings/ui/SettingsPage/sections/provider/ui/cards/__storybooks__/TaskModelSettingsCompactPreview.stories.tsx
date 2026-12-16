// 中文：保留预览地址；故事复用生产 Provider 卡片与参数面板。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { useArgs } from 'storybook/preview-api';
import { TaskModelSettingsLayoutPreview } from './TaskModelSettingsLayoutPreview';

const meta = {
  title: 'Components/SettingsPage/TaskModelSettingsCompactPreview',
  component: TaskModelSettingsLayoutPreview,
  parameters: { layout: 'fullscreen' },
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return (
      <>
        <TaskModelSettingsLayoutPreview
          {...args}
          text={SETTINGS_PAGE_TEXT.providerSettings.available}
          onSelect={providerId =>
            updateArgs({
              providerId,
              selectedModel:
                providerId === 'ollama' ? 'gemma3:4b' : 'qwen3.6-flash',
              modelOptions:
                providerId === 'ollama' ? ['gemma3:4b'] : ['qwen3.6-flash'],
              taskModelOverrides: {},
            })
          }
          onModelChange={(_providerId, model) =>
            updateArgs({ selectedModel: model })
          }
          onSourceChange={(providerId, source) => {
            if (providerId === args.providerId) {
              updateArgs({
                source,
                health: {
                  status: 'valid',
                  code: null,
                  source,
                  canRevalidate: false,
                  canDelete: source === 'byok',
                },
              });
            }
          }}
          onAiDefaultReasoningChange={value =>
            updateArgs({ aiDefaultReasoning: value })
          }
          onAiDefaultMaxOutputTokensChange={value =>
            updateArgs({ aiDefaultMaxOutputTokens: value })
          }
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
        />
      </>
    );
  },
  args: {
    providerId: 'deepseek',
    isSelected: true,
    source: 'byok',
    sourceCapabilities: { byok: true, server: true },
    selectedByokSecretsProfileId: 'default',
    selectedByokKeyId: 'storybook',
    byokKeySummaries: [
      {
        credentialId: 'storybook',
        label: 'Story credential',
        displayMask: '•••• 1234',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    lastValidatedAt: Date.UTC(2026, 9, 3, 1),
    errorCode: null,
    health: {
      status: 'valid',
      code: null,
      source: 'byok',
      canRevalidate: false,
      canDelete: true,
    },
    selectedModel: 'deepseek-flash',
    modelOptions: ['deepseek-flash', 'deepseek-v4-pro'],
    aiDefaultMaxOutputTokens: 8192,
    aiDefaultReasoning: { mode: 'model_default' },
    taskModelOverrides: { 'interview-context-resume': 'deepseek-v4-pro' },
    modelCapabilities: Object.fromEntries(
      ['deepseek-flash', 'deepseek-v4-pro'].map(model => [
        model,
        {
          contextWindowTokens: 1048576,
          maxOutputTokens: 393216,
          reasoning: {
            supported: true,
            defaultEnabled: true,
            efforts: ['low', 'high', 'max'],
            defaultEffort: 'high',
          },
        },
      ])
    ),
    text: SETTINGS_PAGE_TEXT.providerSettings.available,
    availableCardBase: 'rounded-2xl p-3 ring-1 ring-white/10 bg-white/3',
    availableCardSelected: 'ring-emerald-400/45',
    onSourceChange: () => undefined,
    onModelChange: () => undefined,
    onSelect: () => undefined,
    onRemove: () => undefined,
    onByokKeySelect: () => undefined,
    onByokKeyCopy: () => undefined,
    onByokKeyDelete: () => undefined,
    onCredentialEdit: async () => true,
  },
} satisfies Meta<typeof TaskModelSettingsLayoutPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：两张真实服务卡和默认收起的参数入口。 */
export const FullSettingsFlow: Story = {};
/** 中文：首次使用全部任务继承默认，不维护独立原型实现。 */
export const AllTasksInherited: Story = { args: { taskModelOverrides: {} } };

/** 中文：Ollama 只声明上下文窗口时不伪造输出或强度上限。 */
export const OllamaKnownContext: Story = {
  args: {
    providerId: 'ollama',
    selectedModel: 'openbmb/minicpm5:latest',
    modelOptions: ['openbmb/minicpm5:latest'],
    taskModelOverrides: {},
    // 中文：真实响应仅给出窗口，未声明 thinking.values，不伪造可控开关和档位。
    modelCapabilities: {
      'openbmb/minicpm5:latest': {
        contextWindowTokens: 131072,
        runtimeContextWindowConfigurable: true,
      },
    },
  },
};

/** 中文：DashScope 分离式思考预算继承模型默认；与正式 UI 共用控件和策略。 */
export const DashScopeThinkingBudget: Story = {
  args: {
    providerId: 'aliyun',
    selectedModel: 'qwen3-8b',
    modelOptions: ['qwen3-8b'],
    taskModelOverrides: {},
    modelCapabilities: {
      'qwen3-8b': {
        generationLimit: 'separate',
        contextWindowTokens: 131072,
        maxOutputTokens: 32768,
        reasoning: {
          supported: true,
          defaultEnabled: true,
          maxBudgetTokens: 16384,
        },
      },
    },
  },
};

/** 中文：官方明确的 Qwen3.8 档位与互斥协议；数值上限是交互边界夹具，不冒充模型列表响应。 */
export const DashScopeNativeEffort: Story = {
  args: {
    providerId: 'aliyun',
    selectedModel: 'qwen3.8-flash',
    modelOptions: ['qwen3.8-flash'],
    taskModelOverrides: {},
    aiDefaultReasoning: { mode: 'enabled', effort: 'medium' },
    modelCapabilities: {
      'qwen3.8-flash': {
        generationLimit: 'total',
        reasoning: {
          supported: true,
          defaultEnabled: true,
          maxBudgetTokens: 262144,
        },
      },
    },
  },
};
/** 中文：历史预算大于用户总额度的合成边界；确认正文余额与不足提示。 */
export const DefaultBudgetExhausted: Story = {
  ...DashScopeThinkingBudget,
  args: {
    ...DashScopeThinkingBudget.args,
    aiDefaultReasoning: { mode: 'enabled', budgetTokens: 16384 },
  },
};
