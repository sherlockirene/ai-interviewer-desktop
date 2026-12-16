// Tests for settings section specs and modular rendering contract.
import { describe, expect, expectTypeOf, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import { createSettingsBehaviorSectionSpec } from
  '../sections/behavior';
import { DUMMY_SETTINGS_SECTION_SPEC } from
  '../sections/__examples__/dummy';
import { createSettingsKnowledgeBaseSectionSpec } from
  '../sections/knowledge-base';
import { SETTINGS_PAGE_TEXT } from
  '../text/settingsPageText';
import { createSettingsPromptSectionSpec } from '../sections/prompt';
import { createSettingsProviderSectionSpec } from '../sections/provider';
import { createSettingsUiControlSectionSpec } from '../sections/ui-control';
import {
  buildSettingsSectionsContext,
  createSettingsPageSectionSpecs,
  resolveSettingsSectionsByView,
} from '../SettingsPageSections';
import type { SettingsPageProps } from '../types/SettingsPage.types';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  createEmptyAiModelOptions,
  createEmptyAiSelectedModels,
  createEmptyAiProviderErrors,
} from 'renderer/features/settings/__fixtures__/providerFixtures';

const createBaseProps = (): SettingsPageProps => ({
  longTermMemoryEnabled: false,
  autoSendEnabled: false,
  activeAiProvider: null,
  availableAiProviders: [],
  providerLastValidatedAt: { openai: null, claude: null, aliyun: null, ollama: null },
  sttAvailableProviders: [],
  sttLastValidatedAt: { macos: null, openai: null, 'tencent-asr': null },
  sttAutoCommitSilenceMs: 900,
  sttAutoCommitMinChars: 6,
  questionFormatStrategy: 'basic',
  overlayOpacity: 85,
  alwaysOnTop: false,
  hotkeyHint: 'Shift + Cmd + O',
  aiRequestTimeoutMs: 2000,
  shortTermMemoryEnabled: false,
  shortTermMemoryCount: 3,
  longTermMemoryTopK: 3,
  knowledgeBases: [],
  systemPrompt: 'Default system prompt',
  onToggleLongTermMemory: () => undefined,
  onToggleAutoSend: () => undefined,
  onAiProviderChange: () => undefined,
  onSttProviderRemove: () => undefined,
  onSttAutoCommitSilenceMsChange: () => undefined,
  onSttAutoCommitMinCharsChange: () => undefined,
  onQuestionFormatStrategyChange: () => undefined,
  aiModelOptions: createEmptyAiModelOptions(),
  aiSelectedModels: createEmptyAiSelectedModels(),
  aiProviderErrors: createEmptyAiProviderErrors(),
  onAiModelSelect: () => undefined,
  embeddingAvailableProviders: [],
  activeEmbeddingProvider: null,
  embeddingProviderLastValidatedAt: { ollama: null },
  embeddingModelOptions: { ollama: [] },
  embeddingSelectedModels: { ollama: '' },
  embeddingProviderErrors: { ollama: null },
  onEmbeddingModelSelect: () => undefined,
  onEmbeddingProviderChange: () => undefined,
  onAvailableProviderRemove: () => undefined,
  onOverlayOpacityChange: () => undefined,
  onToggleAlwaysOnTop: () => undefined,
  onAiRequestTimeoutMsChange: () => undefined,
  onToggleShortTermMemory: () => undefined,
  onShortTermMemoryCountChange: () => undefined,
  onLongTermMemoryTopKChange: () => undefined,
  onToggleKnowledgeBaseSearch: () => undefined,
  onRemoveKnowledgeBase: () => undefined,
  onUpdateKnowledgeBaseName: () => undefined,
  onImportKnowledgeBaseFiles: () => undefined,
  onSystemPromptChange: () => undefined,
});

describe('settings section specs', () => {
  it('does not expose retired credential-entry UI props', () => {
    /** 中文：旧验证表单不再属于设置页的公开展示契约。 */
    type RetiredCredentialUiProps = Extract<
      keyof SettingsPageProps,
      | 'providers'
      | 'providerValidation'
      | 'sttValidationStatus'
      | 'sttValidationError'
      | 'textValidationProvider'
      | 'sttValidationProvider'
      | 'tencentSecretId'
      | 'tencentSecretKey'
      | 'ocrValidationProvider'
      | 'ollamaStatus'
      | 'onProviderKeyChange'
      | 'onProviderValidate'
      | 'onSttValidate'
      | 'onTextValidationProviderChange'
      | 'onSttValidationProviderChange'
      | 'onTencentSecretIdChange'
      | 'onTencentSecretKeyChange'
      | 'onOcrValidationProviderChange'
      | 'onOpenAiBaseUrlChange'
      | 'onOpenAiModelChange'
      | 'onOllamaApiKeyChange'
      | 'onOllamaBaseUrlChange'
      | 'onValidateOllama'
    >;

    expectTypeOf<RetiredCredentialUiProps>().toEqualTypeOf<never>();
  });

  it('allows each section spec to be referenced and rendered independently', () => {
    const context = buildSettingsSectionsContext(createBaseProps());
    const specs = [
      createSettingsProviderSectionSpec(),
      createSettingsBehaviorSectionSpec(),
      createSettingsKnowledgeBaseSectionSpec(),
      createSettingsPromptSectionSpec(),
      createSettingsUiControlSectionSpec(),
    ];

    for (const spec of specs) {
      const html = renderToString(spec.render(context));
      expect(spec.id.length).toBeGreaterThan(0);
      expect(spec.title.length).toBeGreaterThan(0);
      expect(html.length).toBeGreaterThan(0);
    }
  });

  it('keeps dummy section example out of production section list', () => {
    const ids = createSettingsPageSectionSpecs().map(section => section.id);

    expect(DUMMY_SETTINGS_SECTION_SPEC.featureFlag).toBe('example-only');
    expect(ids).not.toContain(DUMMY_SETTINGS_SECTION_SPEC.id);
  });

  it('filters text provider list with domain-aware provider id guard', () => {
    const context = buildSettingsSectionsContext({
      ...createBaseProps(),
      availableAiProviders: ['openai', 'ollama', 'claude', 'custom' as never],
    });

    expect(context.textAvailableProviders).toEqual([
      'openai',
      'ollama',
      'claude',
    ]);
  });

  it('使用上层冻结的 STT Service 模式，不按 Provider 默认 Service 推断', () => {
    const context = buildSettingsSectionsContext({
      ...createBaseProps(),
      /** 中文：模拟上层 Route 已选择句窗 Service。 */
      sttSessionMode: 'sentence_window_commit',
    });

    expect(context.sttSessionMode).toBe('sentence_window_commit');
  });

  it('forwards the selected STT Service through the provider section spec', () => {
    const context = buildSettingsSectionsContext({
      ...createBaseProps(),
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [
        {
          /** 中文：设置区段测试用的有效持续识别绑定。 */
          bindingId: 'stt:tencent-asr:tencent-realtime:byok:account-a:',
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-realtime',
          source: 'byok',
          secretsProfileId: 'account-a',
          credentialId: 'key-a',
          validation: 'valid',
        } satisfies CapabilityBinding,
      ],
      sttCapabilitySelection: {
        domain: 'stt',
        bindingId: 'stt:tencent-asr:tencent-realtime:byok:account-a:',
      },
      onSttServiceChange: () => undefined,
    });

    const html = renderToString(
      createSettingsProviderSectionSpec().render(context)
    );
    expect(html).toMatch(
      /<article(?=[^>]*data-stt-service-id="tencent-realtime")(?=[^>]*data-selected="true")[^>]*>/
    );
  });

  it('uses memory label for knowledge section title', () => {
    const knowledgeSpec = createSettingsKnowledgeBaseSectionSpec();
    expect(knowledgeSpec.title).toBe(SETTINGS_PAGE_TEXT.memory.heading);
  });

  it('supports filtering sections by active navigation view', () => {
    const specs = createSettingsPageSectionSpecs();
    const allSections = resolveSettingsSectionsByView(specs, 'all');
    const behaviorOnly = resolveSettingsSectionsByView(specs, 'behavior');

    expect(allSections).toHaveLength(specs.length);
    expect(behaviorOnly.map(section => section.id)).toEqual(['behavior']);
  });

  it('groups every existing section once into the simplified workspace', () => {
    const specs = createSettingsPageSectionSpecs();
    const views = ['general', 'provider', 'behavior', 'knowledge-base', 'shortcut', 'diagnostics'];
    const groups = views.map(view => resolveSettingsSectionsByView(specs, view));
    expect(groups[0].map(section => section.id)).toEqual(['quit-confirm', 'ui-control']);
    expect(groups[3].map(section => section.id)).toEqual(['knowledge-base', 'prompt']);
    expect(groups[5].map(section => section.id)).toEqual(['stream', 'diagnostics']);
    const ids = groups.flat().map(section => section.id);
    expect(new Set(ids).size).toBe(specs.length);
    expect(ids).toHaveLength(specs.length);
  });
});
