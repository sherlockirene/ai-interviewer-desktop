/**
 * buildCoreViewModelInput InterviewContext Tests (Red Phase)
 *
 * These tests verify that buildCoreViewModelInput returns the interview context
 * fields from the settings store. This is the Red phase - tests should fail
 * because the function doesn't include these fields yet.
 */

import { describe, expect, it, vi } from 'vitest';

import { buildCoreViewModelInput } from '../settingsCore.viewModelInput';

// Minimal mock input for testing interview context fields
const createMockInput = (overrides?: {
  interviewContextEnabled?: boolean;
  onToggleInterviewContextEnabled?: () => void;
  interviewContextAutoExtract?: boolean;
  onToggleInterviewContextAutoExtract?: () => void;
}) => ({
  providerValidation: {
    providerState: {
      validation: {},
      lastValidatedAt: {},
      availableProviders: [],
      activeProvider: null,
    },
  },
  sttValidation: {
    sttValidationState: { lastValidatedAt: {} },
    activeSttValidation: { status: 'idle' as const },
    macosAuthStatus: 'unknown' as const,
    macosAuthErrorCode: null,
    sttValidationProvider: 'none' as const,
    tencentSecretId: '',
    tencentSecretKey: '',
    handleSttRemove: vi.fn(),
    handleSttValidate: vi.fn(),
    refreshMacosAuthStatus: vi.fn(),
    requestMacosAuthorization: vi.fn(),
    handleSttValidationProviderChange: vi.fn(),
    handleTencentSecretIdChange: vi.fn(),
    handleTencentSecretKeyChange: vi.fn(),
  },
  capabilityBindings: {
    aiProviderOrigins: {},
    aiProviderSourceCapabilities: {},
    handleAvailableProviderRemove: vi.fn(),
    byokKeysSummary: {
      summaries: {},
      selectedKeyIdByAiProvider: {},
      selectedKeyIdByEmbeddingProvider: {},
      setSelectedKeyId: vi.fn(),
      copySelectedKey: vi.fn(),
      deleteSelectedKey: vi.fn(),
    },
    byokAddBindings: {
      onByokAddProviderChange: vi.fn(),
      onByokAddLabelChange: vi.fn(),
    },
    byokAddFieldValues: {},
      setByokAddFieldValue: vi.fn(),
    byokProfileSwitcher: {
      profiles: [],
      activeProfileId: 'default',
      errorMessage: null,
    },
    byokProfileBindings: {
      onByokActiveProfileChange: vi.fn(),
      onByokProfileCreate: vi.fn(),
      onByokProfileRename: vi.fn(),
      onByokProfileDelete: vi.fn(),
    },
    embeddingProviderOrigins: {},
    embeddingProviderSourceCapabilities: {},
    embeddingSourceBindings: {
      onEmbeddingProviderSourceChange: vi.fn(),
    },
    sttSelectionBindings: {
      onSttCapabilitySelect: vi.fn(),
    },
    providerHealth: {
      ai: {},
      embedding: {},
      stt: {},
    },
  },
  derived: {
    aiModelOptions: {},
    aiSelectedModels: {},
    embeddingAvailableProviders: [],
    embeddingModelOptions: {},
    embeddingSelectedModels: {},
  },
  handlers: {
    handleAiModelSelect: vi.fn(),
    handleEmbeddingProviderSelect: vi.fn(),
    handleEmbeddingModelSelect: vi.fn(),
    handleOverlayOpacityChange: vi.fn(),
    handleToggleAlwaysOnTop: vi.fn(),
    handleToggleLongTermMemory: vi.fn(),
    handleToggleKnowledgeBaseSearch: vi.fn(),
    handleRemoveKnowledgeBase: vi.fn(),
    handleUpdateKnowledgeBaseName: vi.fn(),
    handleImportKnowledgeBaseFiles: vi.fn(),
  },
  values: {
    sttAvailableProviders: [],
    sttAutoCommitSilenceMs: 900,
    sttAutoCommitMinChars: 6,
    sttSentenceWindowSec: 60,
    sttSentenceTrimLeadingSilence: true,
    sttSentenceMinSpeechMs: 300,
    sttVadEngine: 'energy' as const,
    sttVadCompactEnabled: true,
    sttTuningConfig: {},
    sttTuningPresetSelection: 'balanced' as const,
    sttTuningCustomSnapshot: {},
    questionFormatStrategy: 'basic' as const,
    overlayOpacity: 85,
    alwaysOnTop: false,
    hotkeyHint: 'Shift + Cmd + O',
    language: 'auto' as const,
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 3,
    longTermMemoryTopK: 3,
    aiRequestTimeoutMs: 10000,
    systemPrompt: '',
    aiAvailableProviders: [],
    embeddingModelErrorCodes: {},
    activeEmbeddingProvider: null,
    knowledgeBases: [],
    interviewContextEnabled: overrides?.interviewContextEnabled ?? false,
    interviewContextAutoExtract: overrides?.interviewContextAutoExtract ?? true,
  },
  callbacks: {
    onToggleAutoSend: vi.fn(),
    onQuestionFormatStrategyChange: vi.fn(),
    onSttAutoCommitSilenceMsChange: vi.fn(),
    onSttAutoCommitMinCharsChange: vi.fn(),
    onSttSentenceWindowSecChange: vi.fn(),
    onSttSentenceTrimLeadingSilenceChange: vi.fn(),
    onSttSentenceMinSpeechMsChange: vi.fn(),
    onSttVadEngineChange: vi.fn(),
    onSttVadCompactEnabledChange: vi.fn(),
    onSttTuningConfigChange: vi.fn(),
    onSttTuningPresetSelectionChange: vi.fn(),
    onSttTuningCustomSnapshotChange: vi.fn(),
    onResetSttTuningConfig: vi.fn(),
    onAiRequestTimeoutMsChange: vi.fn(),
    onToggleShortTermMemory: vi.fn(),
    onShortTermMemoryCountChange: vi.fn(),
    onLongTermMemoryTopKChange: vi.fn(),
    onSystemPromptChange: vi.fn(),
    onAiProviderChange: vi.fn(),
    onToggleInterviewContextEnabled: overrides?.onToggleInterviewContextEnabled,
    onToggleInterviewContextAutoExtract: overrides?.onToggleInterviewContextAutoExtract,
  },
});

describe('buildCoreViewModelInput InterviewContext (Red Phase)', () => {
  it('should return interviewContextEnabled from values', () => {
    // Set values with interviewContextEnabled = true
    const input = createMockInput({ interviewContextEnabled: true });

    // Call the function
    const result = buildCoreViewModelInput(input as unknown as Parameters<typeof buildCoreViewModelInput>[0]);

    // Expect the interviewContextEnabled to be returned
    expect(result.interviewContextEnabled).toBe(true);
  });

  it('should return onToggleInterviewContextEnabled callback', () => {
    const mockToggle = vi.fn();
    const input = createMockInput({ onToggleInterviewContextEnabled: mockToggle });

    const result = buildCoreViewModelInput(input as unknown as Parameters<typeof buildCoreViewModelInput>[0]);

    // Expect the callback to exist and be a function
    expect(result.onToggleInterviewContextEnabled).toBeDefined();
    expect(typeof result.onToggleInterviewContextEnabled).toBe('function');
  });

  it('should return interviewContextAutoExtract from values', () => {
    const input = createMockInput({ interviewContextAutoExtract: false });

    const result = buildCoreViewModelInput(input as unknown as Parameters<typeof buildCoreViewModelInput>[0]);

    expect(result.interviewContextAutoExtract).toBe(false);
  });

  it('should return onToggleInterviewContextAutoExtract callback', () => {
    const mockToggle = vi.fn();
    const input = createMockInput({ onToggleInterviewContextAutoExtract: mockToggle });

    const result = buildCoreViewModelInput(input as unknown as Parameters<typeof buildCoreViewModelInput>[0]);

    expect(result.onToggleInterviewContextAutoExtract).toBeDefined();
    expect(typeof result.onToggleInterviewContextAutoExtract).toBe('function');
  });

  it('should have all interview context fields defined in the return type', () => {
    const input = createMockInput();

    const result = buildCoreViewModelInput(input as unknown as Parameters<typeof buildCoreViewModelInput>[0]);

    // Type check: all these fields should exist
    expect('interviewContextEnabled' in result).toBe(true);
    expect('onToggleInterviewContextEnabled' in result).toBe(true);
    expect('interviewContextAutoExtract' in result).toBe(true);
    expect('onToggleInterviewContextAutoExtract' in result).toBe(true);
  });
});
