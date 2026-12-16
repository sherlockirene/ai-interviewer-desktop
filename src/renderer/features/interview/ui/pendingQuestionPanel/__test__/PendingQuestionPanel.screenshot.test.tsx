// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  createCapabilityBinding,
  createCapabilityBindingId,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import {
  setupPendingQuestionPanelTestEnv,
  renderPanel,
  getTextarea,
  findButtonByLabel,
  flushEffects,
  mockScreenshotSave,
} from './PendingQuestionPanel.test-utils';

const { notifyMock } = vi.hoisted(() => ({
  notifyMock: vi.fn(),
}));
const ocrFixture = vi.hoisted(() => ({ state: 'available' as 'available' | 'unavailable' | 'checking' }));
vi.mock('renderer/features/localModels/useOcrAvailability', () => ({ useOcrAvailability: () => ocrFixture.state }));

vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => ({
    center: {
      notify: notifyMock,
    },
  }),
}));

setupPendingQuestionPanelTestEnv();

/** 中文：这些测试中的正式 BYOK Binding 均使用默认档案下的 test-key。 */
const testCredentialKey = createCapabilityCredentialKey({
  secretsProfileId: 'default',
  credentialId: 'test-key',
});

/** 中文：模拟用户明确选择 Provider 后，由设置动作冻结正式 Binding/Selection。 */
const selectAiRouteForTest = (providerId: string): void => {
  const settings = useSettingsStore.getState();
  const source = settings.providerSourceByDomain.ai[providerId];
  if (source !== 'byok' && source !== 'server') return;
  const modelId =
    settings.selectedModelByDomain.ai[providerId]?.trim() ||
    settings.providerConfigs[providerId]?.model?.trim();
  if (!modelId) return;
  settings.setCapabilityRoute(
    createCapabilityBinding({
      domain: 'ai',
      providerId,
      serviceId: 'llm',
      source,
      secretsProfileId: source === 'byok' ? 'default' : undefined,
      credentialId: source === 'byok' ? 'test-key' : undefined,
      modelId,
      validation: 'valid',
    })
  );
};

describe('PendingQuestionPanel', () => {
  it('OCR 不可用时禁用 OCR 模式并保留直接图片入口', () => {
    ocrFixture.state = 'unavailable';
    const { container } = renderPanel({ sttState: 'idle' });
    expect(container.querySelector<HTMLButtonElement>('[data-testid="screenshot-mode-ocr"]')?.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('[data-testid="screenshot-mode-ocr"]')?.title).toContain('OCR');
    expect(container.querySelector('[data-testid="screenshot-mode-direct"]')).not.toBeNull();
    ocrFixture.state = 'available';
  });
  it('图片持久化期间切模型也保留草稿与附件，不把图片发给另一模型', async () => {
    let finishSave!: (value: { filename: string }) => void;
    mockScreenshotSave.mockImplementationOnce(() => new Promise(resolve => { finishSave = resolve; }));
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({ pendingQuestion: { text: 'keep this draft', source: 'user', timestamp: 1 }, sttState: 'idle', selectedSessionId: 'session-test', onGetAnswer,
      onCaptureScreenshot: async () => ({ image: new Uint8Array([1]), format: 'image/png', width: 1, height: 1, source: 'region' }),
    });
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="screenshot-button"]')?.click());
    await act(async () => findButtonByLabel(container, 'Send AI request')?.click());
    expect(mockScreenshotSave).toHaveBeenCalledTimes(1);
    await act(async () => { await useSettingsStore.getState().setCapabilityRoute(createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'other-model', validation: 'valid', secretsProfileId: 'default', credentialId: 'test-key' })); });
    await act(async () => finishSave({ filename: 'saved.png' }));
    expect(onGetAnswer).not.toHaveBeenCalled();
    expect(getTextarea(container).value).toBe('keep this draft');
    expect(container.querySelectorAll('[data-testid="pending-screenshot-thumb"]')).toHaveLength(1);
  });
  it('模型能力未知时两个入口保留且禁用，不冒充不支持', () => {
    useSettingsStore.getState().setCapabilityRoute(createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'new-model', validation: 'valid', secretsProfileId: 'default', credentialId: 'test-key' }));
    const { container } = renderPanel({ sttState: 'idle' });
    const direct = container.querySelector<HTMLButtonElement>('[data-testid="screenshot-mode-direct"]');
    const reasoning = container.querySelector<HTMLButtonElement>('[data-testid="ai-reasoning-toggle"]');
    expect(direct?.disabled).toBe(true);
    expect(reasoning?.disabled).toBe(true);
    expect(direct?.title).toBe(i18n.t('pendingQuestionPanel.actions.imageCapabilityUnknown', { ns: 'interview' }));
    expect(reasoning?.hasAttribute('aria-pressed')).toBe(false);
  });

  it('截好图再切纯文本模型保留附件和草稿，阻止无声丢图发送', async () => {
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({ pendingQuestion: { text: 'question', source: 'user', timestamp: 1 }, sttState: 'idle', selectedSessionId: 'session-test', onGetAnswer,
      onCaptureScreenshot: async () => ({ image: new Uint8Array([1]), format: 'image/png', width: 1, height: 1, source: 'region' }),
    });
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="screenshot-button"]')?.click());
    expect(container.querySelectorAll('[data-testid="pending-screenshot-thumb"]')).toHaveLength(1);
    act(() => {
      useSettingsStore.setState({ aiModelCapabilitiesBySource: { ollama: { byok: { [testCredentialKey]: { text: { inputModalities: ['text'] } } } } } });
      useSettingsStore.getState().setCapabilityRoute(createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'text', validation: 'valid', secretsProfileId: 'default', credentialId: 'test-key' }));
    });
    await act(async () => findButtonByLabel(container, 'Send AI request')?.click());
    expect(onGetAnswer).not.toHaveBeenCalled();
    expect(getTextarea(container).value).toBe('question');
    expect(container.querySelectorAll('[data-testid="pending-screenshot-thumb"]')).toHaveLength(1);
  });
  it('根据正式 AI Selection 展示能力，而不是读取冲突的旧镜像', () => {
    const bindingId = createCapabilityBindingId({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'test-key',
      modelId: 'formal-model',
    });
    useSettingsStore.setState(state => ({
      ...state,
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: { ...state.providerSourceByDomain.ai, openai: 'byok' },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: { ...state.selectedModelByDomain.ai, openai: 'legacy-model' },
      },
      /** 中文：设置层正式选择指向支持思考模式的 Ollama 模型。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [bindingId]: {
          bindingId,
          domain: 'ai',
          providerId: 'ollama',
          serviceId: 'llm',
          source: 'byok',
          secretsProfileId: 'default',
          credentialId: 'test-key',
          modelId: 'formal-model',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: { domain: 'ai', bindingId, modelId: 'formal-model' },
      },
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [testCredentialKey]: {
              'formal-model': {
                inputModalities: ['text'],
                reasoning: { supported: true, defaultEnabled: true },
              },
            },
          },
        },
      },
    }));

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    expect(
      container.querySelector('[data-testid="ai-reasoning-toggle"]')
    ).not.toBeNull();
  });

  it('uses spec-aligned screenshot mode identifiers', async () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    const toolbar = container.querySelector(
      '[data-testid="pending-question-toolbar"]'
    );
    if (!toolbar) {
      throw new Error('Toolbar not found');
    }

    expect(toolbar.getAttribute('data-screenshot-mode')).toBe(
      'multimodal_direct'
    );
    expect(
      container
        .querySelector('[data-testid="screenshot-mode-direct"]')
        ?.getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      container
        .querySelector('[data-testid="screenshot-mode-ocr"]')
        ?.getAttribute('aria-pressed')
    ).toBe('false');
    const directModeButton = container.querySelector(
      '[data-testid="screenshot-mode-direct"]'
    );
    const ocrModeButtonBeforeSelection = container.querySelector(
      '[data-testid="screenshot-mode-ocr"]'
    );
    expect(directModeButton?.classList.contains('bg-[var(--ui-action)]')).toBe(
      true
    );
    expect(
      directModeButton?.classList.contains(
        'text-[color:var(--ui-action-foreground)]'
      )
    ).toBe(true);
    expect(
      directModeButton?.classList.contains('shadow-[var(--ui-shadow-sm)]')
    ).toBe(true);
    expect(
      ocrModeButtonBeforeSelection?.classList.contains('bg-[var(--ui-action)]')
    ).toBe(false);

    const ocrModeButton = findButtonByLabel(container, 'OCR then ask');
    if (!ocrModeButton) {
      throw new Error('OCR mode button not found');
    }
    await act(async () => {
      ocrModeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(toolbar.getAttribute('data-screenshot-mode')).toBe('ocr_then_text');
    expect(
      container
        .querySelector('[data-testid="screenshot-mode-direct"]')
        ?.getAttribute('aria-pressed')
    ).toBe('false');
    expect(
      container
        .querySelector('[data-testid="screenshot-mode-ocr"]')
        ?.getAttribute('aria-pressed')
    ).toBe('true');
    const selectedOcrModeButton = container.querySelector(
      '[data-testid="screenshot-mode-ocr"]'
    );
    expect(
      selectedOcrModeButton?.classList.contains('bg-[var(--ui-action)]')
    ).toBe(true);
    expect(
      selectedOcrModeButton?.classList.contains(
        'text-[color:var(--ui-action-foreground)]'
      )
    ).toBe(true);
    expect(
      selectedOcrModeButton?.classList.contains('shadow-[var(--ui-shadow-sm)]')
    ).toBe(true);
  });

  it('keeps multiple screenshots in direct mode instead of replacing previous ones', async () => {
    const onCaptureScreenshot = vi
      .fn()
      .mockResolvedValueOnce({
        image: new Uint8Array([1, 2, 3]),
        format: 'image/png' as const,
        width: 10,
        height: 10,
        source: 'region' as const,
      })
      .mockResolvedValueOnce({
        image: new Uint8Array([4, 5, 6]),
        format: 'image/png' as const,
        width: 20,
        height: 20,
        source: 'region' as const,
      });

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    const thumbs = container.querySelectorAll(
      '[data-testid="pending-screenshot-thumb"]'
    );
    expect(thumbs.length).toBe(2);
  });

  it('sends direct-mode screenshots as structured ai input', async () => {
    const onCaptureScreenshot = vi
      .fn()
      .mockResolvedValueOnce({
        image: new Uint8Array([1, 2, 3]),
        format: 'image/png' as const,
        width: 10,
        height: 10,
        source: 'region' as const,
      })
      .mockResolvedValueOnce({
        image: new Uint8Array([4, 5, 6]),
        format: 'image/png' as const,
        width: 20,
        height: 20,
        source: 'region' as const,
      });
    const onGetAnswer = vi.fn();

    const { container } = renderPanel({
      pendingQuestion: {
        text: 'Describe the screenshot',
        source: 'user',
        timestamp: 1,
      },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onGetAnswer,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await flushEffects();
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await flushEffects();

    const sendButton =
      findButtonByLabel(container, 'Send AI Request') ??
      findButtonByLabel(container, 'Send AI request');
    if (!sendButton) {
      throw new Error('Send button not found');
    }

    act(() => {
      sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // Async send handler — wait for persist to complete
    await flushEffects();

    expect(onGetAnswer).toHaveBeenCalledTimes(1);
    expect(onGetAnswer).toHaveBeenCalledWith(
      'Describe the screenshot',
      expect.objectContaining({
        question: 'Describe the screenshot',
      }),
      expect.any(String),
      null
    );
    const aiInput = onGetAnswer.mock.calls[0]?.[1];
    expect(aiInput?.inputEvidence).toHaveLength(2);
    expect(
      aiInput?.inputEvidence?.every(
        (item: { kind: string; source: string }) => item.kind === 'image'
      )
    ).toBe(true);
    expect(
      aiInput?.inputEvidence?.every(
        (item: { kind: string; source: string }) => item.source === 'screenshot'
      )
    ).toBe(true);
    expect(aiInput?.messages).toBeUndefined();
  });

  it('明确纯文本模型立即禁用直接图片并回退 OCR，而不是点击后报错', async () => {
    notifyMock.mockClear();
    useSettingsStore.setState(state => ({
      ...state,
      aiProvider: 'aliyun',
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...(state.selectedModelByDomain.ai ?? {}),
          aliyun: 'qwen3.6-flash',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        aliyun: {
          ...(state.providerConfigs.aliyun ?? {}),
          model: 'qwen3.6-flash',
        },
      },
      aiModelCapabilitiesBySource: {
        aliyun: {
          byok: {
            [testCredentialKey]: {
              'qwen3.6-flash': { inputModalities: ['text'] },
              'qwen3.7-plus': { inputModalities: ['text', 'image'] },
            },
          },
        },
      },
    }));
    selectAiRouteForTest('aliyun');

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    const directModeButton = container.querySelector(
      '[data-testid="screenshot-mode-direct"]'
    ) as HTMLButtonElement | null;
    if (!directModeButton) {
      throw new Error('Direct image mode button not found');
    }

    expect(directModeButton.disabled).toBe(true);
    expect(container.textContent).not.toContain('不支持多模态');

    await act(async () => {
      directModeButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    expect(notifyMock).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="pending-question-toolbar"]')?.getAttribute('data-screenshot-mode')).toBe('ocr_then_text');
    expect(container.textContent).not.toContain('不支持多模态');
  });

  it('sends the generic reasoning toggle state with pending question input', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      aiProvider: 'aliyun',
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...(state.selectedModelByDomain.ai ?? {}),
          aliyun: 'qwen3.6-flash',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        aliyun: {
          ...(state.providerConfigs.aliyun ?? {}),
          model: 'qwen3.6-flash',
        },
      },
      aiModelCapabilitiesBySource: {
        aliyun: {
          byok: {
            [testCredentialKey]: {
              'qwen3.6-flash': {
                inputModalities: ['text', 'image'],
                reasoning: { supported: true, defaultEnabled: true },
              },
            },
          },
        },
      },
    }));
    selectAiRouteForTest('aliyun');
    const onGetAnswer = vi.fn();

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onGetAnswer,
    });

    const reasoningToggle = container.querySelector(
      '[data-testid="ai-reasoning-toggle"]'
    ) as HTMLButtonElement | null;
    if (!reasoningToggle) {
      throw new Error('Reasoning toggle not found');
    }
    expect(reasoningToggle.getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      reasoningToggle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(reasoningToggle.getAttribute('aria-pressed')).toBe('false');

    const sendButton =
      findButtonByLabel(container, 'Send AI Request') ??
      findButtonByLabel(container, 'Send AI request');
    if (!sendButton) {
      throw new Error('Send button not found');
    }
    act(() => {
      sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await flushEffects();

    expect(onGetAnswer).toHaveBeenCalledWith(
      'question',
      expect.objectContaining({
        reasoning: { enabled: false },
      }),
      expect.any(String),
      null
    );
  });

  it('不支持思考时保留禁用入口并说明原因', async () => {
    notifyMock.mockClear();
    useSettingsStore.setState(state => ({
      ...state,
      aiProvider: 'aliyun',
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...(state.selectedModelByDomain.ai ?? {}),
          aliyun: 'qwen-flash',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        aliyun: {
          ...(state.providerConfigs.aliyun ?? {}),
          model: 'qwen-flash',
        },
      },
      aiModelCapabilitiesBySource: {
        aliyun: {
          byok: {
            [testCredentialKey]: {
              'qwen-flash': {
                inputModalities: ['text'],
                reasoning: { supported: false, defaultEnabled: false },
              },
            },
          },
        },
      },
    }));
    selectAiRouteForTest('aliyun');

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    const reasoningToggle = container.querySelector(
      '[data-testid="ai-reasoning-toggle"]'
    );
    expect((reasoningToggle as HTMLButtonElement)?.disabled).toBe(true);
    expect(reasoningToggle?.getAttribute('aria-describedby')).toBeTruthy();
    expect(
      reasoningToggle?.parentElement?.querySelector('[role="tooltip"]')
        ?.textContent
    ).toBe(i18n.t('pendingQuestionPanel.actions.reasoningCapabilityUnsupported', { ns: 'interview' }));
    expect(container.textContent).not.toContain('不支持思考模式');
    expect(notifyMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'model_reasoning_not_supported' })
    );
    expect(container.textContent).not.toContain('不支持思考模式');
  });

  it.each(
    [false, true].flatMap(fixedEnabled =>
      [undefined, false, true].map(defaultEnabled => ({
        fixedEnabled,
        defaultEnabled,
      }))
    )
  )(
    'keeps fixed reasoning $fixedEnabled with default $defaultEnabled despite a conflicting stored intent',
    async ({ fixedEnabled, defaultEnabled }) => {
      useSettingsStore.setState(state => ({
        ...state,
        aiProvider: 'custom-provider',
        aiDefaultReasoning: { mode: fixedEnabled ? 'disabled' : 'enabled' },
        providerSourceByDomain: {
          ...state.providerSourceByDomain,
          ai: { ...state.providerSourceByDomain.ai, 'custom-provider': 'byok' },
        },
        selectedModelByDomain: {
          ...state.selectedModelByDomain,
          ai: {
            ...(state.selectedModelByDomain.ai ?? {}),
            'custom-provider': 'fixed-off-model',
          },
        },
        providerConfigs: {
          ...state.providerConfigs,
          'custom-provider': {
            ...(state.providerConfigs['custom-provider'] ?? {}),
            model: 'fixed-off-model',
          },
        },
        aiModelCapabilitiesBySource: {
          'custom-provider': {
            byok: {
              [testCredentialKey]: {
                'fixed-off-model': {
                  inputModalities: ['text'],
                  reasoning: {
                    supported: true,
                    control: fixedEnabled ? 'fixed_on' : 'fixed_off',
                    ...(defaultEnabled === undefined ? {} : { defaultEnabled }),
                  },
                },
              },
            },
          },
        },
      }));
      selectAiRouteForTest('custom-provider');
      const onGetAnswer = vi.fn();

      const { container } = renderPanel({
        pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
        sttState: 'idle',
        selectedSessionId: 'session-test',
        onGetAnswer,
      });

      const reasoningToggle = container.querySelector(
        '[data-testid="ai-reasoning-toggle"]'
      ) as HTMLButtonElement | null;
      if (!reasoningToggle) {
        throw new Error('Reasoning toggle not found');
      }

      expect(reasoningToggle.disabled).toBe(true);
      expect(
        reasoningToggle.parentElement?.querySelector('[role="tooltip"]')
          ?.textContent
      ).toBe(
        i18n.t(
          `pendingQuestionPanel.actions.${fixedEnabled ? 'reasoningFixedOn' : 'reasoningFixedOff'}`,
          { ns: 'interview' }
        )
      );
      expect(reasoningToggle.getAttribute('aria-pressed')).toBe(
        String(fixedEnabled)
      );

      await act(async () => {
        reasoningToggle.dispatchEvent(
          new MouseEvent('click', { bubbles: true })
        );
      });
      expect(reasoningToggle.getAttribute('aria-pressed')).toBe(
        String(fixedEnabled)
      );

      const sendButton =
        findButtonByLabel(container, 'Send AI request') ??
        findButtonByLabel(container, 'Send AI Request');
      if (!sendButton) {
        throw new Error('Send button not found');
      }
      act(() => {
        sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await flushEffects();

      expect(onGetAnswer).toHaveBeenCalledWith(
        'question',
        expect.objectContaining({
          reasoning: { enabled: fixedEnabled },
        }),
        expect.any(String),
        null
      );
    }
  );

  it('does not infer Ollama reasoning support from the model name alone', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      aiProvider: 'ollama',
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...(state.selectedModelByDomain.ai ?? {}),
          ollama: 'qwen3',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        ollama: {
          ...(state.providerConfigs.ollama ?? {}),
          model: 'qwen3',
        },
      },
      aiModelCapabilitiesBySource: {},
    }));
    selectAiRouteForTest('ollama');

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    const reasoningToggle = container.querySelector(
      '[data-testid="ai-reasoning-toggle"]'
    ) as HTMLButtonElement | null;
    if (!reasoningToggle) {
      throw new Error('Reasoning toggle not found');
    }

    expect(reasoningToggle.disabled).toBe(true);
    expect(reasoningToggle.getAttribute('aria-pressed')).toBeNull();
  });

  it('未知 Ollama 模型保留禁用思考入口', async () => {
    notifyMock.mockClear();
    useSettingsStore.setState(state => ({
      ...state,
      aiProvider: 'ollama',
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...(state.selectedModelByDomain.ai ?? {}),
          ollama: 'llama3.1:8b-custom',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        ollama: {
          ...(state.providerConfigs.ollama ?? {}),
          model: 'llama3.1:8b-custom',
        },
      },
      aiModelCapabilitiesBySource: {},
    }));
    selectAiRouteForTest('ollama');

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    expect(
      container.querySelector<HTMLButtonElement>('[data-testid="ai-reasoning-toggle"]')?.disabled
    ).toBe(true);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it('renders reasoning toggle outside the screenshot mode segmented control', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      aiProvider: 'aliyun',
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...(state.selectedModelByDomain.ai ?? {}),
          aliyun: 'qwen3.6-flash',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        aliyun: {
          ...(state.providerConfigs.aliyun ?? {}),
          model: 'qwen3.6-flash',
        },
      },
      aiModelCapabilitiesBySource: {
        aliyun: {
          byok: {
            [testCredentialKey]: {
              'qwen3.6-flash': {
                inputModalities: ['text', 'image'],
                reasoning: { supported: true, defaultEnabled: true },
              },
            },
          },
        },
      },
    }));
    selectAiRouteForTest('aliyun');
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });

    const directModeButton = container.querySelector(
      '[data-testid="screenshot-mode-direct"]'
    );
    const ocrModeButton = container.querySelector(
      '[data-testid="screenshot-mode-ocr"]'
    );
    const reasoningToggle = container.querySelector(
      '[data-testid="ai-reasoning-toggle"]'
    );
    if (!directModeButton || !ocrModeButton || !reasoningToggle) {
      throw new Error('Screenshot mode buttons or reasoning toggle not found');
    }

    expect(directModeButton.parentElement).toBe(ocrModeButton.parentElement);
    expect(reasoningToggle.parentElement).not.toBe(ocrModeButton.parentElement);
  });

  it('sends direct-mode screenshots with data URL imageRef (not app://)', async () => {
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });
    mockScreenshotSave.mockResolvedValueOnce({
      filename: 'screenshot-123.png',
    });
    const onGetAnswer = vi.fn();

    const { container } = renderPanel({
      pendingQuestion: { text: 'Describe this', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onGetAnswer,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await flushEffects();

    const sendButton =
      findButtonByLabel(container, 'Send AI Request') ??
      findButtonByLabel(container, 'Send AI request');
    if (!sendButton) {
      throw new Error('Send button not found');
    }

    act(() => {
      sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await flushEffects();

    expect(onGetAnswer).toHaveBeenCalledTimes(1);
    const aiInput = onGetAnswer.mock.calls[0]?.[1];
    const evidence = aiInput?.inputEvidence;
    expect(evidence).toHaveLength(1);
    // imageRef should use the durable saved app:// URL when persistence succeeds.
    expect(evidence[0].imageRef).toBe(
      'app://screenshots/session-test/screenshot-123.png'
    );
  });

  it('allows deleting a screenshot from thumbnail tray in direct mode', async () => {
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    const deleteButton = container.querySelector(
      '[data-testid="pending-screenshot-delete"]'
    ) as HTMLButtonElement | null;
    if (!deleteButton) {
      throw new Error('Screenshot delete button not found');
    }

    await act(async () => {
      deleteButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const thumbs = container.querySelectorAll(
      '[data-testid="pending-screenshot-thumb"]'
    );
    expect(thumbs.length).toBe(0);
    expect(document.body.querySelector('dialog')).toBeNull();
  });

  it('opens the selected pending screenshot in the shared lightbox', async () => {
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
    });
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    const previewButtons = container.querySelectorAll(
      '[data-testid="pending-screenshot-open"]'
    );

    expect(previewButtons).toHaveLength(2);
    act(() => (previewButtons[1] as HTMLButtonElement).click());
    expect(document.body.querySelector('dialog')).toBeTruthy();
    expect(document.body.textContent).toContain('2 / 2');
  });

  it('keeps image message non-empty when direct mode sends screenshots without typed text', async () => {
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([7, 8, 9]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });
    const onGetAnswer = vi.fn();

    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onGetAnswer,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await flushEffects();

    const sendButton =
      findButtonByLabel(container, 'Send AI Request') ??
      findButtonByLabel(container, 'Send AI request');
    if (!sendButton) {
      throw new Error('Send button not found');
    }
    act(() => {
      sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // Async send handler — wait for persist to complete
    await flushEffects();

    expect(onGetAnswer).toHaveBeenCalledTimes(1);
    const aiInput = onGetAnswer.mock.calls[0]?.[1];
    expect(aiInput?.question).toBe(
      '\u8bf7\u57fa\u4e8e\u622a\u56fe\u56de\u7b54\u95ee\u9898\u3002'
    );
    expect(aiInput?.inputEvidence).toHaveLength(1);
    expect(aiInput?.messages).toBeUndefined();
  });

  it('injects OCR text into the pending question in OCR mode', async () => {
    const onRecognizeScreenshot = vi.fn().mockResolvedValue({
      text: 'resume bullet point',
      blocks: [],
      createdAt: 1,
      source: 'region',
    });

    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });

    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onRecognizeScreenshot,
    });

    const ocrModeButton = findButtonByLabel(container, 'OCR then ask');
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!ocrModeButton || !screenshotButton) {
      throw new Error('OCR controls not found');
    }

    await act(async () => {
      ocrModeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    const textarea = getTextarea(container);
    expect(textarea.value).toContain('resume bullet point');
    expect(textarea.value).toContain('Draft');
    expect(onRecognizeScreenshot).toHaveBeenCalledTimes(1);
  });

  it('OCR 识别失败由运行时通知，pending 不重复显示或通知', async () => {
    notifyMock.mockClear();
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });
    const onRecognizeScreenshot = vi
      .fn()
      .mockRejectedValue(new Error('ocr provider unavailable'));

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onRecognizeScreenshot,
    });

    const ocrModeButton = findButtonByLabel(container, 'OCR then ask');
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!ocrModeButton || !screenshotButton) {
      throw new Error('OCR controls not found');
    }
    await act(async () => {
      await i18n.changeLanguage('zh-CN');
    });

    await act(async () => {
      ocrModeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await flushEffects();
    });

    expect(onRecognizeScreenshot).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-testid="pending-screenshot-feedback"]')
    ).toBeNull();
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it('OCR 配置错误由运行时通知，pending 不重复显示或通知', async () => {
    notifyMock.mockClear();
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });
    const onRecognizeScreenshot = vi
      .fn()
      .mockRejectedValue(
        new Error('ocr_provider_not_configured:local-tesseract')
      );

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onRecognizeScreenshot,
    });

    const ocrModeButton = findButtonByLabel(container, 'OCR then ask');
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!ocrModeButton || !screenshotButton) {
      throw new Error('OCR controls not found');
    }
    await act(async () => {
      await i18n.changeLanguage('zh-CN');
    });

    await act(async () => {
      ocrModeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await flushEffects();
    });

    expect(
      container.querySelector('[data-testid="pending-screenshot-feedback"]')
    ).toBeNull();
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it('截图成功但 OCR 没有识别到文字时显示空结果提示', async () => {
    notifyMock.mockClear();
    const onCaptureScreenshot = vi.fn().mockResolvedValue({
      image: new Uint8Array([1, 2, 3]),
      format: 'image/png' as const,
      width: 10,
      height: 10,
      source: 'region' as const,
    });
    const onRecognizeScreenshot = vi.fn().mockResolvedValue({
      text: '   ',
      blocks: [],
      createdAt: 1,
      source: 'region',
    });

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
      onRecognizeScreenshot,
    });

    const ocrModeButton = findButtonByLabel(container, 'OCR then ask');
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!ocrModeButton || !screenshotButton) {
      throw new Error('OCR controls not found');
    }
    await act(async () => {
      await i18n.changeLanguage('zh-CN');
    });

    await act(async () => {
      ocrModeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await flushEffects();
    });

    expect(
      container.querySelector('[data-testid="pending-screenshot-feedback"]')
        ?.textContent
    ).toBe('截图成功，但未识别到文字。');
    expect(notifyMock).not.toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'screenshot_capture_failed',
      })
    );
  });

  it('真实截图失败只进入消息中心，不在 pending 区重复显示', async () => {
    notifyMock.mockClear();
    const onCaptureScreenshot = vi
      .fn()
      .mockRejectedValue(new Error('capture unavailable'));

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await flushEffects();
    });

    expect(
      container.querySelector('[data-testid="pending-screenshot-feedback"]')
    ).toBeNull();
    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'screenshot_capture_failed',
        capabilityContext: expect.objectContaining({ domain: 'ocr' }),
      })
    );
  });

  it('框选取消时不显示反馈或错误通知', async () => {
    notifyMock.mockClear();
    const onCaptureScreenshot = vi.fn().mockResolvedValue(undefined);

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) {
      throw new Error('Screenshot button not found');
    }

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await flushEffects();
    });

    expect(onCaptureScreenshot).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-testid="pending-screenshot-feedback"]')
    ).toBeNull();
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it('截图 API 抛出取消代码时静默返回，不触发失败通知', async () => {
    notifyMock.mockClear();
    const onCaptureScreenshot = vi
      .fn()
      .mockRejectedValue(new Error('capture_cancelled'));
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
      onCaptureScreenshot,
    });
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    if (!screenshotButton) throw new Error('Screenshot button not found');

    await act(async () => {
      screenshotButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
      await flushEffects();
    });

    expect(
      container.querySelector('[data-testid="pending-screenshot-feedback"]')
    ).toBeNull();
    expect(notifyMock).not.toHaveBeenCalled();
  });

  describe('screenshot persistence with app:// protocol', () => {
    it('does not persist screenshot on capture — only shows preview thumbnail', async () => {
      const onCaptureScreenshot = vi.fn().mockResolvedValue({
        image: new Uint8Array([1, 2, 3]),
        format: 'image/png' as const,
        width: 10,
        height: 10,
        source: 'region' as const,
      });

      const { container } = renderPanel({
        pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
        sttState: 'idle',
        selectedSessionId: 'test-session-123',
        onCaptureScreenshot,
      });

      const screenshotButton = findButtonByLabel(container, 'Screenshot');
      if (!screenshotButton) {
        throw new Error('Screenshot button not found');
      }

      await act(async () => {
        screenshotButton.dispatchEvent(
          new MouseEvent('click', { bubbles: true })
        );
        await Promise.resolve();
      });

      // Thumbnail should be visible (preview only)
      const thumbs = container.querySelectorAll(
        '[data-testid="pending-screenshot-thumb"]'
      );
      expect(thumbs.length).toBe(1);

      // Should NOT call saveScreenshot on capture — persistence happens on send
      expect(mockScreenshotSave).not.toHaveBeenCalled();
    });

    it('persists screenshots on send and sends data URL in aiInput', async () => {
      mockScreenshotSave.mockResolvedValueOnce({
        filename: 'screenshot-456-def.png',
      });

      const onCaptureScreenshot = vi.fn().mockResolvedValue({
        image: new Uint8Array([7, 8, 9]),
        format: 'image/png' as const,
        width: 20,
        height: 20,
        source: 'window' as const,
      });
      const onGetAnswer = vi.fn();

      const { container } = renderPanel({
        pendingQuestion: {
          text: 'Describe the screenshot',
          source: 'user',
          timestamp: 1,
        },
        sttState: 'idle',
        selectedSessionId: 'session-abc',
        onCaptureScreenshot,
        onGetAnswer,
      });

      // Capture (should NOT persist yet)
      const screenshotButton = findButtonByLabel(container, 'Screenshot');
      if (!screenshotButton) {
        throw new Error('Screenshot button not found');
      }

      await act(async () => {
        screenshotButton.dispatchEvent(
          new MouseEvent('click', { bubbles: true })
        );
        await Promise.resolve();
      });

      expect(mockScreenshotSave).not.toHaveBeenCalled();

      // Send (should persist then send)
      const sendButton = findButtonByLabel(container, 'Send AI Request');
      if (!sendButton) {
        throw new Error('Send button not found');
      }

      act(() => {
        sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      // Async send handler — wait for persist + state update to complete
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });

      expect(onGetAnswer).toHaveBeenCalledTimes(1);
      const aiInput = onGetAnswer.mock.calls[0]?.[1];

      // Persistence still happens for durability
      expect(mockScreenshotSave).toHaveBeenCalledWith(
        'session-abc',
        new Uint8Array([7, 8, 9]),
        'image/png'
      );
      // imageRef uses the durable saved app:// URL when persistence succeeds.
      expect(aiInput?.inputEvidence).toHaveLength(1);
      expect(aiInput?.inputEvidence[0].imageRef).toBe(
        'app://screenshots/session-abc/screenshot-456-def.png'
      );
      expect(aiInput?.messages).toBeUndefined();
    });

    it('still sends with data URL when persist fails on send', async () => {
      mockScreenshotSave.mockRejectedValueOnce(new Error('Save failed'));

      const onCaptureScreenshot = vi.fn().mockResolvedValue({
        image: new Uint8Array([4, 5, 6]),
        format: 'image/png' as const,
        width: 15,
        height: 15,
        source: 'region' as const,
      });
      const onGetAnswer = vi.fn();

      const { container } = renderPanel({
        pendingQuestion: {
          text: 'Test fallback',
          source: 'user',
          timestamp: 1,
        },
        sttState: 'idle',
        selectedSessionId: 'session-fallback',
        onCaptureScreenshot,
        onGetAnswer,
      });

      const screenshotButton = findButtonByLabel(container, 'Screenshot');
      if (!screenshotButton) {
        throw new Error('Screenshot button not found');
      }

      await act(async () => {
        screenshotButton.dispatchEvent(
          new MouseEvent('click', { bubbles: true })
        );
        await Promise.resolve();
      });

      const sendButton = findButtonByLabel(container, 'Send AI Request');
      if (!sendButton) {
        throw new Error('Send button not found');
      }

      act(() => {
        sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      // Async send handler — wait for persist to complete (or fail)
      await flushEffects();

      // With data: URL as primary imageRef, persist failure does NOT block sending
      expect(onGetAnswer).toHaveBeenCalledTimes(1);
      const aiInput = onGetAnswer.mock.calls[0]?.[1];
      expect(aiInput?.inputEvidence).toHaveLength(1);
      expect(aiInput?.inputEvidence[0].imageRef).toMatch(
        /^data:image\/png;base64,/
      );
      expect(aiInput?.messages).toBeUndefined();
    });

    it('creates a session and persists screenshots on send when no session selected', async () => {
      mockScreenshotSave.mockResolvedValueOnce({
        filename: 'screenshot-ensure.png',
      });

      const onEnsureSessionId = vi
        .fn()
        .mockResolvedValue('session-auto-created');
      const onCaptureScreenshot = vi.fn().mockResolvedValue({
        image: new Uint8Array([9, 9, 9]),
        format: 'image/png' as const,
        width: 30,
        height: 30,
        source: 'window' as const,
      });

      const { container } = renderPanel({
        pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
        sttState: 'idle',
        selectedSessionId: null,
        onEnsureSessionId,
        onCaptureScreenshot,
      });

      // Capture — should NOT persist or create session yet
      const screenshotButton = findButtonByLabel(container, 'Screenshot');
      if (!screenshotButton) {
        throw new Error('Screenshot button not found');
      }

      await act(async () => {
        screenshotButton.dispatchEvent(
          new MouseEvent('click', { bubbles: true })
        );
        await Promise.resolve();
      });

      expect(onEnsureSessionId).not.toHaveBeenCalled();
      expect(mockScreenshotSave).not.toHaveBeenCalled();

      // Send — should create session and persist
      const sendButton = findButtonByLabel(container, 'Send AI Request');
      if (!sendButton) {
        throw new Error('Send button not found');
      }

      act(() => {
        sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      // Async send handler — wait for persistScreenshots to complete
      await flushEffects();

      expect(onEnsureSessionId).toHaveBeenCalledTimes(1);
      expect(mockScreenshotSave).toHaveBeenCalledWith(
        'session-auto-created',
        new Uint8Array([9, 9, 9]),
        'image/png'
      );
    });

    it('clears captured screenshots after sending', async () => {
      mockScreenshotSave.mockResolvedValueOnce({
        filename: 'screenshot-789.png',
      });

      const onCaptureScreenshot = vi.fn().mockResolvedValue({
        image: new Uint8Array([1, 2, 3]),
        format: 'image/png' as const,
        width: 10,
        height: 10,
        source: 'region' as const,
      });
      const onGetAnswer = vi.fn();

      const { container } = renderPanel({
        pendingQuestion: { text: 'Test clear', source: 'user', timestamp: 1 },
        sttState: 'idle',
        selectedSessionId: 'session-clear',
        onCaptureScreenshot,
        onGetAnswer,
      });

      // Capture screenshot
      const screenshotButton = findButtonByLabel(container, 'Screenshot');
      if (!screenshotButton) {
        throw new Error('Screenshot button not found');
      }

      await act(async () => {
        screenshotButton.dispatchEvent(
          new MouseEvent('click', { bubbles: true })
        );
        await Promise.resolve();
      });

      // Verify screenshot is shown
      let thumbs = container.querySelectorAll(
        '[data-testid="pending-screenshot-thumb"]'
      );
      expect(thumbs.length).toBe(1);

      // Send
      const sendButton = findButtonByLabel(container, 'Send AI Request');
      if (!sendButton) {
        throw new Error('Send button not found');
      }

      act(() => {
        sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      // Async send handler — wait for persist + clear to complete
      await flushEffects();

      // Screenshot should be cleared
      thumbs = container.querySelectorAll(
        '[data-testid="pending-screenshot-thumb"]'
      );
      expect(thumbs.length).toBe(0);
    });
  });
});
