// Model selection tests for SettingsProviderSection.
// @vitest-environment jsdom
import { act } from 'react';
import { within } from '@testing-library/dom';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import { EMPTY_AI_TASK_MODEL_OVERRIDES } from '../sections/provider/ui/SettingsProviderSection';
import {
  renderSection,
  afterEachCleanup,
} from './SettingsProviderSection.fixtures';

afterEachCleanup();

/** 中文：通过真实场景标题展开继承任务。 */
const expandParameterPanel = (scope: Element | null | undefined) => {
  const panel = scope?.matches('[data-testid="ai-task-model-settings-panel"]')
    ? scope
    : scope?.querySelector<HTMLElement>(
        '[data-testid="ai-task-model-settings-panel"]'
      );
  const toggle = panel?.querySelector<HTMLButtonElement>(
    '[data-testid="ai-task-model-settings-toggle"]'
  );
  if (toggle?.getAttribute('aria-expanded') === 'false') {
    act(() => toggle.click());
  }
  return panel;
};

/** 中文：通过真实场景标题展开继承任务。 */
const expandScenes = (scope: Element | null | undefined) => {
  const panel = expandParameterPanel(scope);
  for (const button of panel?.querySelectorAll<HTMLButtonElement>('[data-task-scene]') ?? []) {
    if (!button.disabled && button.getAttribute('aria-expanded') === 'false') act(() => button.click());
  }
};
/** 中文：从活动 Provider 下方的唯一任务参数面板进入设置弹窗。 */
const openTaskParameters = (scope: Element | null | undefined, taskType: string) => {
  const panel = scope?.matches('[data-testid="ai-task-model-settings-panel"]')
    ? scope
    : scope?.querySelector<HTMLElement>('[data-testid="ai-task-model-settings-panel"]');
  expandScenes(panel);
  const trigger = panel?.querySelector<HTMLButtonElement>(`[data-ai-task-type="${taskType}"] [data-testid="ai-task-parameters-summary"]`);
  expect(trigger).toBeTruthy();
  act(() => trigger?.click());
  return document.querySelector('dialog')!;
};

describe('SettingsProviderSection - Model Selection', () => {
  it('真实卡片通过全局设置动作修改默认思考，不创建任务覆盖', () => {
    const onDefault = vi.fn();
    const onTask = vi.fn();
    const { container } = renderSection({
      activeAiProvider: 'openai',
      aiSelectedModels: { openai: 'gpt-4o-mini', claude: '', aliyun: '', ollama: '' },
      aiByokSelectedKeyIds: { openai: 'test-key' },
      aiDefaultReasoning: { mode: 'enabled' },
      onAiDefaultReasoningChange: onDefault,
      onAiTaskParameterOverrideChange: onTask,
      aiModelCapabilitiesBySource: { openai: { byok: {
        [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'test-key' })]: {
          'gpt-4o-mini': { reasoning: { supported: true, control: 'toggle', defaultEnabled: true } },
        },
      } } },
    });
    expandParameterPanel(container);
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ai-default-parameters-summary"]')?.click());
    const dialog = document.querySelector('dialog')!;
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Thinking' }));
    expect(onDefault).toHaveBeenLastCalledWith({ mode: 'disabled' });
    expect(onTask).not.toHaveBeenCalled();
  });
  it.each([true, false])('真实设置区接住模型思考意图 %s 并展示公共有效预算', reasoningEnabled => {
    const { container } = renderSection({
      activeAiProvider: 'openai',
      aiSelectedModels: { openai: 'gpt-4o-mini', claude: '', aliyun: '', ollama: '' },
      aiModelOptions: { openai: ['gpt-4o-mini'], claude: [], aliyun: [], ollama: [] },
      aiDefaultMaxOutputTokens: 8192,
      aiDefaultReasoning: { mode: reasoningEnabled ? 'enabled' : 'disabled' },
      aiByokSelectedKeyIds: { openai: 'test-key' },
      aiModelCapabilitiesBySource: { openai: { byok: {
        [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'test-key' })]: {
          'gpt-4o-mini': { generationLimit: 'separate', maxOutputTokens: 65536,
            contextWindowTokens: 262144, reasoning: { supported: true, defaultEnabled: false, maxOutputTokens: 1024 } },
        },
      } } },
    });
    expandParameterPanel(container);
    for (const taskType of SUPPORTED_AI_TASK_TYPES) {
      const dialog = openTaskParameters(container, taskType);
      const element = dialog.querySelector('[data-ai-task-resource-capability]')!;
      expect(element.textContent).toContain(String(reasoningEnabled ? 5120 : 8192));
      fireEvent.keyDown(window, { key: 'Escape' });
    }
  });
  it('默认额度显示唯一 Store 数值，通过原有动作提交快捷档位', () => {
    const onChange = vi.fn();
    const { container } = renderSection({ aiDefaultMaxOutputTokens: 1234, onAiDefaultMaxOutputTokensChange: onChange });
    expandParameterPanel(container);
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ai-default-parameters-summary"]')?.click());
    const dialog = document.querySelector('dialog')!;
    expect(within(dialog).getByRole('slider').getAttribute('aria-valuetext')).toBe('1234');
    fireEvent.click(within(dialog).getByRole('button', { name: /：16384$/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(16384);
  });
  it('全局旧值不受当前模型上限改写，控件不再提供非法数字输入', () => {
    const onChange = vi.fn();
    const { container } = renderSection({ aiDefaultMaxOutputTokens: 100000, onAiDefaultMaxOutputTokensChange: onChange });
    expandParameterPanel(container);
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ai-default-parameters-summary"]')?.click());
    const dialog = document.querySelector('dialog')!;
    expect(within(dialog).queryByRole('spinbutton')).toBeNull();
    expect(within(dialog).getByRole('slider').getAttribute('aria-valuetext')).toBe('100000');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('invokes onAiModelChange when a model is selected', async () => {
    const { container, onAiModelChange } = renderSection({
      aiModelOptions: {
        openai: ['gpt-4o-mini', 'gpt-4o'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
    });
    const select = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] [data-testid="provider-model-trigger"]'
    );
    if (!select) {
      throw new Error('Model select not found');
    }

    fireEvent.click(select);
    fireEvent.click(container.querySelector('[data-provider-model-option="gpt-4o"]')!);

    expect(onAiModelChange).toHaveBeenCalledWith('openai', 'gpt-4o');
  });

  it('invokes onEmbeddingModelChange when an embedding model is selected', async () => {
    const { container, onEmbeddingModelChange } = renderSection();
    const select = container.querySelector<HTMLButtonElement>(
      '[data-embedding-provider-id="ollama"] [data-testid="provider-model-trigger"]'
    );
    if (!select) {
      throw new Error('Embedding model select not found');
    }

    fireEvent.click(select);
    fireEvent.click(container.querySelector('[data-provider-model-option="embeddinggemma"]')!);

    expect(onEmbeddingModelChange).toHaveBeenCalledWith(
      'ollama',
      'embeddinggemma'
    );
  });

  it('filters long model catalogs while retaining the current model selection', async () => {
    const modelOptions = [
      'qwen3.8-max',
      'qwen3.8-flash',
      ...Array.from({ length: 40 }, (_, index) => `qwen-model-${index}`),
    ];
    const { container, onAiModelChange } = renderSection({
      aiModelOptions: {
        openai: modelOptions,
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'qwen3.8-max',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });
    const trigger = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] [data-testid="provider-model-trigger"]'
    );
    expect(trigger).not.toBeNull();
    if (!trigger) {
      throw new Error('Long model catalog picker trigger not found');
    }
    act(() => trigger.click());
    const search = container.querySelector(
      '[data-testid="provider-model-search"]'
    ) as HTMLInputElement | null;
    const selectedModelOption = container.querySelector(
      '[data-provider-model-option="qwen3.8-max"]'
    );

    expect(search).not.toBeNull();
    expect(selectedModelOption).not.toBeNull();
    if (!search) {
      throw new Error('Long model catalog search controls not found');
    }

    await act(async () => {
      fireEvent.change(search, { target: { value: 'flash' } });
    });

    expect(trigger.textContent).toContain('qwen3.8-max');
    expect(selectedModelOption?.getAttribute('aria-selected')).toBe('true');
    expect(
      container.querySelector('[data-provider-model-option="qwen3.8-flash"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-provider-model-option="qwen-model-1"]')
    ).toBeNull();
    expect(onAiModelChange).not.toHaveBeenCalled();
  });

  it('shows an empty-search result message without discarding the current model', async () => {
    const { container } = renderSection({
      aiModelOptions: {
        openai: [
          'qwen3.8-max',
          ...Array.from({ length: 30 }, (_, i) => `qwen-${i}`),
        ],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'qwen3.8-max',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });
    const trigger = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] [data-testid="provider-model-trigger"]'
    );
    expect(trigger).not.toBeNull();
    if (!trigger) {
      throw new Error('Long model catalog picker trigger not found');
    }
    act(() => trigger.click());
    const search = container.querySelector(
      '[data-testid="provider-model-search"]'
    ) as HTMLInputElement | null;

    expect(search).not.toBeNull();
    if (!search) {
      throw new Error('Long model catalog search control not found');
    }

    await act(async () => {
      fireEvent.change(search, { target: { value: 'no-such-model' } });
    });

    expect(within(container).getByText(SETTINGS_PAGE_TEXT.providerSettings.available.modelSearchNoResults).textContent).toBe(
      SETTINGS_PAGE_TEXT.providerSettings.available.modelSearchNoResults
    );
    expect(
      container.querySelector('[data-provider-model-option="qwen3.8-max"]')
    ).not.toBeNull();
  });

  it('does not show model search for a short catalog', () => {
    const { container } = renderSection({
      aiModelOptions: {
        openai: ['gpt-4o-mini', 'gpt-4o'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
    });

    expect(
      container.querySelector('[data-testid="provider-model-search"]')
    ).toBeNull();
  });

  it('renders task model overrides once below the provider grid for the selected binding', () => {
    const { container } = renderSection({
      textAvailableProviders: ['openai', 'ollama'],
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['gpt-4o-mini', 'gpt-4.1'],
        claude: [],
        aliyun: [],
        ollama: ['gemma3:27b'],
      },
      aiSelectedModels: {
        openai: 'gpt-4o-mini',
        claude: '',
        aliyun: '',
        ollama: 'gemma3:27b',
      },
      aiTaskModelOverrides: {
        'interview-answer': null,
        'interview-context-resume': 'gpt-4.1',
        'interview-context-job': null,
        'replay-card-review': 'gpt-4.1',
        'replay-session-review': null,
      },
    });

    const openAiCard = container.querySelector('[data-provider-id="openai"]');
    const ollamaCard = container.querySelector('[data-provider-id="ollama"]');

    expect(openAiCard?.querySelector('[data-testid="task-model-settings"]')).toBeNull();
    expect(ollamaCard?.querySelector('[data-testid="task-model-settings"]')).toBeNull();
    const panel = container.querySelector('[data-testid="ai-task-model-settings-panel"]');
    expect(panel?.querySelector('[data-testid="task-model-settings"]')).toBeNull();
    expandParameterPanel(panel);
    expect(panel?.querySelector('[data-testid="task-model-settings"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-testid="task-model-settings"]')).toHaveLength(1);

    expandScenes(panel);

    expect(panel?.textContent).toContain('Resume Extraction');
    expect(panel?.textContent).toContain('Replay Card Review');
    expect(panel?.textContent).toContain('Replay Session Review');
    const cardGrid = container.querySelector('[data-testid="settings-text-cards"]');
    if (!cardGrid || !panel) {
      throw new Error('Provider card grid and task parameter panel are required');
    }
    // 中文：卡片对齐交给共用网格样式，不再保留冲突的顶部对齐工具类。
    expect(cardGrid.className).toContain('settings-service-cards');
    expect(cardGrid.className).not.toContain('items-start');
    const panelFollowsCards =
      cardGrid.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(Boolean(panelFollowsCards)).toBe(true);
  });

  it('任务自选模型不在当前来源目录时保留选择并明确提示重新选择', () => {
    const { container } = renderSection({
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['gpt-4o-mini'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'gpt-4o-mini',
        claude: '',
        aliyun: '',
        ollama: '',
      },
      aiTaskModelOverrides: {
        'interview-answer': null,
        'interview-context-resume': null,
        'interview-context-job': null,
        'replay-card-review': 'gpt-4o',
        'replay-session-review': null,
      },
      aiTaskModelOverrideUnavailable: { 'replay-card-review': true },
    });
    expandScenes(container);

    const taskRow = openTaskParameters(container, 'replay-card-review');
    const modelSelect = taskRow?.querySelector(
      '[data-ai-task-model="true"] select'
    ) as HTMLSelectElement | null;
    const unavailableOption = modelSelect?.querySelector(
      'option[value="gpt-4o"]'
    ) as HTMLOptionElement | null;

    expect(modelSelect?.value).toBe('gpt-4o');
    expect(unavailableOption?.disabled).toBe(true);
    expect(taskRow?.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides
        .modelUnavailable
    );
  });

  it('长任务模型目录可搜索，并只在选择后写回任务覆盖模型', async () => {
    const modelOptions = [
      'gpt-4.1',
      ...Array.from({ length: 35 }, (_, index) => `qwen-model-${index}`),
    ];
    const { container, onAiTaskModelOverrideChange } = renderSection({
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: modelOptions,
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'gpt-4.1',
        claude: '',
        aliyun: '',
        ollama: '',
      },
      aiTaskModelOverrides: {
        'interview-answer': null,
        'interview-context-resume': 'qwen-model-1',
        'interview-context-job': null,
      },
    });
    expandScenes(container);

    const taskRow = openTaskParameters(container, 'interview-context-resume');
    const trigger = taskRow?.querySelector<HTMLButtonElement>(
      '[data-testid="provider-model-trigger"]'
    );
    expect(trigger).not.toBeNull();
    if (!trigger) {
      throw new Error('Task model picker trigger not found');
    }
    act(() => trigger.click());
    const search = taskRow?.querySelector(
      '[data-testid="provider-model-search"]'
    ) as HTMLInputElement | null;

    expect(search).not.toBeNull();
    expect(trigger.textContent).toContain('qwen-model-1');
    if (!search) {
      throw new Error('Task model search controls not found');
    }

    await act(async () => {
      fireEvent.change(search, { target: { value: 'qwen-model-2' } });
    });

    expect(trigger.textContent).toContain('qwen-model-1');
    expect(
      taskRow?.querySelector('[data-provider-model-option="qwen-model-2"]')
    ).not.toBeNull();
    expect(
      taskRow?.querySelector('[data-provider-model-option="qwen-model-3"]')
    ).toBeNull();
    expect(onAiTaskModelOverrideChange).not.toHaveBeenCalled();

    fireEvent.click(
      taskRow?.querySelector('[data-provider-model-option="qwen-model-2"]')!
    );

    expect(onAiTaskModelOverrideChange).toHaveBeenCalledWith(
      'interview-context-resume',
      'qwen-model-2'
    );
  });

  it('renders replay task model overrides from component defaults', () => {
    const { container } = renderSection({
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['gpt-4o-mini', 'gpt-4.1'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'gpt-4o-mini',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });

    expandScenes(container);

    expect(container.textContent).toContain('Replay Card Review');
    expect(container.textContent).toContain('Replay Session Review');
  });

  it('keeps component default task overrides aligned with supported tasks', () => {
    expect(Object.keys(EMPTY_AI_TASK_MODEL_OVERRIDES).sort()).toEqual(
      [...SUPPORTED_AI_TASK_TYPES].sort()
    );
  });

  it('全部任务包含实时回答，都显示继承或自定义生成上限', () => {
    const { container } = renderSection({
      aiModelCapabilitiesBySource: { openai: { byok: {
        [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'default' })]: {
          'gpt-4o-mini': { maxOutputTokens: 8192, contextWindowTokens: 128000 },
        },
      } } },
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['gpt-4o-mini'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'gpt-4o-mini',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });
    expandScenes(container);

    expect(
      container.querySelectorAll('[data-testid="ai-task-parameters-summary"]')
    ).toHaveLength(SUPPORTED_AI_TASK_TYPES.length);
    expect(
      container.querySelector(
        '[data-ai-task-type="interview-answer"] [data-testid="ai-task-parameters-summary"]'
      )
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-ai-task-type="replay-card-review"] [data-testid="ai-task-parameters-summary"]'
      )
    ).not.toBeNull();
  });

  it('场景任务列表不嵌套参数卡片或数值输入', () => {
    const { container } = renderSection({
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['gpt-4o-mini'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'gpt-4o-mini',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });
    expandScenes(container);

    expect(container.querySelectorAll('[data-ai-task-type]')).toHaveLength(SUPPORTED_AI_TASK_TYPES.length);
    expect(container.querySelectorAll('[data-ai-task-type] input')).toHaveLength(0);
  });

  it('编辑窗口保留已保存生成意图与迁移输入限制', async () => {
    const { container, onAiTaskParameterOverrideChange } = renderSection({
      aiByokSelectedKeyIds: { ollama: 'test-key' },
      aiModelCapabilitiesBySource: { ollama: { byok: {
        [createCapabilityCredentialKey({ secretsProfileId: 'default', credentialId: 'test-key' })]: {
          'gemma3:4b': { contextWindowTokens: 32768 },
        },
      } } },
      activeAiProvider: 'ollama',
      textAvailableProviders: ['ollama'],
      aiModelOptions: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: ['gemma3:4b'],
      },
      aiSelectedModels: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: 'gemma3:4b',
      },
      aiTaskParameterConfig: {
        'ai:ollama:llm:byok:default:test-key:gemma3%3A4b': {
          'gemma3:4b': {
            'interview-context-job': {
              inputCeilingTokens: 4096,
              contextWindowTokens: 16384,
              maxOutputTokens: 8192,
            },
          },
        },
      },
    });
    expandScenes(container);
    const dialog = openTaskParameters(container, 'interview-context-job');
    const slider = within(dialog).getByRole('slider', { name: 'Custom context limit' });
    expect(slider.getAttribute('aria-valuetext')).toBe('16384');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Custom context limit：32768' }));

    expect(onAiTaskParameterOverrideChange).toHaveBeenLastCalledWith(
      'ai:ollama:llm:byok:default:test-key:gemma3%3A4b',
      'gemma3:4b',
      'interview-context-job',
      {
        inputCeilingTokens: 4096,
        contextWindowTokens: 32768,
        maxOutputTokens: 8192,
      }
    );
  });

  it('按当前Provider、模型与任务保存自定义预算', async () => {
    const { container, onAiTaskParameterOverrideChange } = renderSection({
      activeAiProvider: 'ollama',
      textAvailableProviders: ['ollama'],
      aiModelOptions: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: ['qwen3:8b'],
      },
      aiSelectedModels: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: 'qwen3:8b',
      },
      aiByokSelectedKeyIds: {
        openai: 'default',
        claude: '',
        aliyun: '',
        ollama: 'test-key',
      },
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [createCapabilityCredentialKey({
              secretsProfileId: 'default',
              credentialId: 'test-key',
            })]: {
              'qwen3:8b': {
                inputModalities: ['text'],
                contextWindowTokens: 8192,
                maxOutputTokens: 2048,
                runtimeContextWindowConfigurable: true,
              },
            },
          },
        },
      },
    });
    expandScenes(container);

    const dialog = openTaskParameters(container, 'replay-card-review');
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Follow default generation limit' }));

    expect(onAiTaskParameterOverrideChange).toHaveBeenCalledWith(
      'ai:ollama:llm:byok:default:test-key:qwen3%3A8b',
      'qwen3:8b',
      'replay-card-review',
      {
        maxOutputTokens: 2048,
      }
    );
    expect(
      dialog.querySelectorAll(
        '[data-ai-task-resource-field]'
      )
    ).toHaveLength(1);
  });

  it('模型能力未知时全部任务隐藏数值编辑，不写入自定义副本', async () => {
    const { container, onAiTaskParameterOverrideChange } = renderSection({
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['private-model'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: 'private-model',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });
    expandScenes(container);
    const panel = container.querySelector('[data-testid="ai-task-model-settings-panel"]');
    const mode = panel?.querySelector(
      '[data-ai-task-type="replay-card-review"] [data-ai-task-resource-mode="true"]'
    ) as HTMLSelectElement | null;
    expect(mode).toBeNull();
    expect(onAiTaskParameterOverrideChange).not.toHaveBeenCalled();
    const inputs = panel?.querySelectorAll<HTMLInputElement>(
      '[data-ai-task-type="replay-card-review"] [data-ai-task-resource-field]'
    );
    expect(inputs).toHaveLength(0);
    expect(panel?.querySelectorAll('[data-ai-task-resource-field]')).toHaveLength(0);
    expect(
      panel?.querySelector(
        '[data-ai-task-type="replay-card-review"] [data-testid="ai-task-parameters-summary"]'
      )
    ).not.toBeNull();
  });

  it('任务模型直接选择目录项和继承默认，保存值与弹窗同步', () => {
    const { container, onAiTaskModelOverrideChange } = renderSection({ activeAiProvider: 'openai', aiModelOptions: { openai: ['gpt-4o-mini', 'gpt-4.1'] }, aiSelectedModels: { openai: 'gpt-4o-mini' } });
    const dialog = openTaskParameters(container, 'interview-context-resume');
    const model = dialog.querySelector<HTMLSelectElement>('[data-ai-task-model] select')!;
    expect(model.value).toBe('');
    fireEvent.change(model, { target: { value: 'gpt-4.1' } });
    expect(model.value).toBe('gpt-4.1');
    fireEvent.change(model, { target: { value: '' } });
    expect(onAiTaskModelOverrideChange.mock.calls).toEqual([['interview-context-resume', 'gpt-4.1'], ['interview-context-resume', null]]);
  });
  it('只有默认模型时仍可显式选择同一模型，不产生虚构替代项', () => {
    const { container, onAiTaskModelOverrideChange } = renderSection({ activeAiProvider: 'openai', aiModelOptions: { openai: ['gpt-4o-mini'] }, aiSelectedModels: { openai: 'gpt-4o-mini' } });
    const dialog = openTaskParameters(container, 'interview-context-resume');
    const model = dialog.querySelector<HTMLSelectElement>('[data-ai-task-model] select')!;
    expect([...model.options].map(option => option.value)).toEqual(['', 'gpt-4o-mini']);
    expect(onAiTaskModelOverrideChange).not.toHaveBeenCalled();
  });

  it('renders server-managed aliyun embedding model option', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['aliyun'],
      activeEmbeddingProvider: 'aliyun',
      embeddingProviderOrigins: {
        openai: null,
        ollama: null,
        aliyun: 'server',
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        ollama: { byok: false, server: false },
        aliyun: { byok: true, server: true },
      },
      embeddingModelOptions: {
        aliyun: ['text-embedding-v4'],
      },
      embeddingSelectedModels: {
        aliyun: 'text-embedding-v4',
      },
      embeddingProviderErrors: {
        aliyun: null,
      },
    });
    const select = container.querySelector<HTMLButtonElement>(
      '[data-embedding-provider-id="aliyun"] [data-testid="provider-model-trigger"]'
    );
    expect(select?.textContent).toContain('text-embedding-v4');
    fireEvent.click(select!);
    expect(container.querySelector('[data-provider-model-option="text-embedding-v4"]')).not.toBeNull();
  });

  it('shows obvious hint when selected provider has no model selected', () => {
    const { container } = renderSection({
      textAvailableProviders: ['openai'],
      activeAiProvider: 'openai',
      aiModelOptions: {
        openai: ['gpt-4o-mini', 'gpt-4o'],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });
    expect(container.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.modelRequiredHint
    );
  });

  it('shows model required hint for selected server-managed aliyun card', () => {
    const { container } = renderSection({
      textAvailableProviders: ['aliyun'],
      activeAiProvider: 'aliyun',
      aiProviderOrigins: {
        openai: null,
        claude: null,
        aliyun: 'server',
        ollama: null,
      },
      aiProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        claude: { byok: true, server: false },
        aliyun: { byok: true, server: true },
        ollama: { byok: true, server: false },
      },
      aiModelOptions: {
        openai: [],
        claude: [],
        aliyun: ['qwen-flash', 'qwen3-max'],
        ollama: [],
      },
      aiSelectedModels: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: '',
      },
    });

    const aliyunCard = container.querySelector('[data-provider-id="aliyun"]');
    expect(aliyunCard?.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.modelRequiredHint
    );
  });

  it('shows embedding model required hint when selected provider has no model', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['ollama'],
      activeEmbeddingProvider: 'ollama',
      embeddingProviderOrigins: {
        openai: null,
        ollama: 'byok',
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        ollama: { byok: true, server: false },
      },
      embeddingModelOptions: {
        ollama: ['embeddinggemma'],
      },
      embeddingSelectedModels: {
        ollama: '',
      },
      byokCredentialSummariesByProvider: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: [
          {
            credentialId: 'default1',
            displayMask: '****abcd',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        ],
      },
      aiByokSelectedKeyIds: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: 'default1',
      },
    });
    const embeddingCard = container.querySelector(
      '[data-embedding-provider-id="ollama"]'
    );
    if (!embeddingCard) {
      throw new Error('Embedding provider card not found');
    }
    expect(embeddingCard.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.modelRequiredHint
    );
  });

  it('模型缺失仍允许表达选择意图，并保留需要补选模型的提示', () => {
    // 中文：选择意图与可用性分离；这里不发起真实服务请求。
    const onSelect = vi.fn();
    const { container } = renderSection({
      onEmbeddingProviderChange: onSelect,
      embeddingAvailableProviders: ['ollama', 'aliyun'],
      activeEmbeddingProvider: 'ollama',
      embeddingProviderOrigins: {
        openai: null,
        ollama: 'byok',
        aliyun: 'server',
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        ollama: { byok: true, server: false },
        aliyun: { byok: true, server: true },
      },
      embeddingModelOptions: {
        ollama: ['embeddinggemma'],
        aliyun: ['text-embedding-v4'],
      },
      embeddingSelectedModels: {
        ollama: 'embeddinggemma',
        aliyun: '',
      },
    });
    const aliyunCard = container.querySelector(
      '[data-embedding-provider-id="aliyun"]'
    );
    expect(aliyunCard?.getAttribute('tabindex')).toBe('0');
    fireEvent.click(aliyunCard!);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('aliyun');
    expect(aliyunCard?.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.modelRequiredHint
    );
  });
});

describe('SettingsProviderSection - Core UI Rendering', () => {
  it('renders openai embedding provider when openai is available', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: '',
      },
      embeddingProviderLastValidatedAt: {
        openai: null,
      },
      embeddingProviderErrors: {
        openai: null,
      },
    });
    const embeddingCard = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    expect(embeddingCard).not.toBeNull();
    expect(embeddingCard?.textContent).toContain('OpenAI');
  });

  it('renders OCR domain as built-in local capability instead of empty error', () => {
    const { container } = renderSection({
      textAvailableProviders: ['openai'],
      embeddingAvailableProviders: ['ollama'],
      sttAvailableProviders: ['macos'],
    });

    expect(container.textContent).toContain('Text Models');
    expect(container.textContent).toContain('Embedding');
    expect(container.textContent).toContain('Speech-to-Text');
    expect(container.textContent).toContain('OCR');
    expect(container.textContent).toContain('Tesseract');
    expect(container.textContent).toContain('PP-OCRv6 Small');
    expect(container.textContent).not.toContain(
      'No OCR providers yet. Validate a provider below to add one.'
    );
  });

  it('renders error styling when provider error flag is set', () => {
    const { container } = renderSection({
      aiProviderErrors: {
        openai: 'provider_not_configured',
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    if (!card) {
      throw new Error('Provider card not found');
    }
    expect(card.getAttribute('data-health-error')).toBe('true');
    expect(card.querySelector('[data-tone="warning"]')).not.toBeNull();
  });

  it('renders provider-specific error message for openai embedding card', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      activeEmbeddingProvider: 'openai',
      embeddingProviderErrors: {
        openai: 'provider_not_configured',
      },
      embeddingProviderLastValidatedAt: {
        openai: null,
      },
      embeddingModelOptions: {
        openai: ['text-embedding-3-small'],
      },
      embeddingSelectedModels: {
        openai: '',
      },
    });

    const openAiEmbeddingCard = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    expect(openAiEmbeddingCard?.textContent).toContain(
      'Model is not available for this OpenAI credential.'
    );
    expect(openAiEmbeddingCard?.textContent).not.toContain(
      'Model not found for this Ollama server.'
    );
  });

  it('renders claude card without explicit byok map props', () => {
    const { container } = renderSection({
      textAvailableProviders: ['claude'],
      activeAiProvider: 'claude',
      aiProviderOrigins: {
        openai: null,
        claude: 'server',
        aliyun: null,
        ollama: null,
      },
      aiProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        claude: { byok: true, server: true },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: false },
      },
      aiModelOptions: {
        openai: [],
        claude: ['claude-3-5-sonnet-20240620'],
        aliyun: [],
        ollama: [],
      },
      aiSelectedModels: {
        openai: '',
        claude: 'claude-3-5-sonnet-20240620',
        aliyun: '',
        ollama: '',
      },
      providerLastValidatedAt: {
        openai: null,
        claude: Date.now(),
        aliyun: null,
        ollama: null,
      },
      aiProviderErrors: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      byokCredentialSummariesByProvider: undefined,
      aiByokSelectedKeyIds: undefined,
      embeddingByokSelectedKeyIds: undefined,
    });

    const claudeCard = container.querySelector('[data-provider-id="claude"]');
    expect(claudeCard).not.toBeNull();
    expect(claudeCard?.textContent).toContain('Claude');
  });
});
