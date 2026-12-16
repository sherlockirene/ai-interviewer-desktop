/**
 * SettingsPage Interview Context Integration Tests
 *
 * Integration tests verifying the complete interview context settings flow:
 * - Toggle interview context feature on/off
 * - Toggle auto-extract on/off
 * - Settings persistence
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import type { AiProviderId } from 'shared/ai/types';
import type { SttProviderId } from 'shared/stt/types';
import { SettingsPage } from '..';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import {
  createEmptyAiModelOptions,
  createEmptyAiSelectedModels,
  createEmptyAiProviderErrors,
} from 'renderer/features/settings/__fixtures__/providerFixtures';

describe('SettingsPage Interview Context Integration', () => {
  const defaultProps = {
    /** 中文：本组验收面试与记忆分类，不依赖旧的全量首屏。 */
    initialSectionId: 'knowledge-base' as const,
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    activeAiProvider: null,
    availableAiProviders: [] as AiProviderId[],
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    sttAvailableProviders: [] as SttProviderId[],
    sttLastValidatedAt: {
      macos: null,
      openai: null,
      'tencent-asr': null,
    },
    sttAutoCommitSilenceMs: 900,
    sttAutoCommitMinChars: 6,
    questionFormatStrategy: 'basic' as const,
    overlayOpacity: 85,
    alwaysOnTop: false,
    hotkeyHint: 'Shift + Cmd + O',
    aiRequestTimeoutMs: 2000,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 3,
    longTermMemoryTopK: 3,
    knowledgeBases: [],
    systemPrompt: 'Default system prompt',
    onToggleLongTermMemory: vi.fn(),
    onToggleAutoSend: vi.fn(),
    onAiProviderChange: vi.fn(),
    onSttProviderRemove: vi.fn(),
    onSttAutoCommitSilenceMsChange: vi.fn(),
    onSttAutoCommitMinCharsChange: vi.fn(),
    onQuestionFormatStrategyChange: vi.fn(),
    aiModelOptions: createEmptyAiModelOptions(),
    aiSelectedModels: createEmptyAiSelectedModels(),
    aiProviderErrors: createEmptyAiProviderErrors(),
    onAiModelSelect: vi.fn(),
    embeddingAvailableProviders: [],
    activeEmbeddingProvider: null,
    embeddingProviderLastValidatedAt: { ollama: null },
    embeddingModelOptions: { ollama: [] },
    embeddingSelectedModels: { ollama: '' },
    embeddingProviderErrors: { ollama: null },
    onEmbeddingModelSelect: vi.fn(),
    onEmbeddingProviderChange: vi.fn(),
    onAvailableProviderRemove: vi.fn(),
    onOverlayOpacityChange: vi.fn(),
    onToggleAlwaysOnTop: vi.fn(),
    onAiRequestTimeoutMsChange: vi.fn(),
    onToggleShortTermMemory: vi.fn(),
    onShortTermMemoryCountChange: vi.fn(),
    onLongTermMemoryTopKChange: vi.fn(),
    onToggleKnowledgeBaseSearch: vi.fn(),
    onRemoveKnowledgeBase: vi.fn(),
    onUpdateKnowledgeBaseName: vi.fn(),
    onImportKnowledgeBaseFiles: vi.fn(),
    onSystemPromptChange: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Interview Context Toggle Rendering', () => {
    it('should render interview context feature toggle under memory section', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={false}
          />
        </MemoryRouter>
      );

      const memorySectionIndex = html.indexOf('data-settings-memory-section');
      const interviewToggleIndex = html.indexOf('data-interview-context-toggle');

      expect(memorySectionIndex).toBeGreaterThanOrEqual(0);
      expect(html).toContain('data-interview-context-toggle');
      expect(interviewToggleIndex).toBeGreaterThan(memorySectionIndex);
    });

    it('should display interview context toggle with correct label', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={false}
          />
        </MemoryRouter>
      );

      expect(/Enable Interview Context|启用面试上下文/.test(html)).toBe(true);
    });

    it('should not render auto extract toggle with data attribute', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={true}
          />
        </MemoryRouter>
      );

      expect(html).not.toContain('data-interview-context-auto-extract');
    });

    it('should not display auto extract toggle label', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={true}
          />
        </MemoryRouter>
      );

      expect(html).not.toContain('Auto extract resume and job');
    });
  });

  describe('Interview Context Toggle States', () => {
    it('should render only the interview context toggle checkbox', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={false}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle');
      expect(html).not.toContain('data-interview-context-auto-extract');
    });

    it('should include only the interview context toggle data attribute', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={false}
            interviewContextAutoExtract={true}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle=');
      expect(html).not.toContain('data-interview-context-auto-extract=');
    });

    it('should omit auto-extract toggle when feature is off', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={false}
            interviewContextAutoExtract={true}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle');
      expect(html).not.toContain('data-interview-context-auto-extract');
    });

    it('should omit auto-extract toggle when feature is on', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={false}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle');
      expect(html).not.toContain('data-interview-context-auto-extract');
    });
  });

  describe('Interview Context Callback Props', () => {
    it('should accept interviewContextEnabled prop', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle');
    });

    it('should accept interviewContextAutoExtract prop without rendering a toggle', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={false}
          />
        </MemoryRouter>
      );

      expect(html).not.toContain('data-interview-context-auto-extract');
    });

    it('should accept onToggleInterviewContextEnabled callback', () => {
      const onToggleInterviewContextEnabled = vi.fn();

      // Should render without errors when callback is provided
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={false}
            onToggleInterviewContextEnabled={onToggleInterviewContextEnabled}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle');
    });

    it('should accept onToggleInterviewContextAutoExtract callback without rendering a toggle', () => {
      const onToggleInterviewContextAutoExtract = vi.fn();

      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={false}
            onToggleInterviewContextAutoExtract={onToggleInterviewContextAutoExtract}
          />
        </MemoryRouter>
      );

      expect(html).not.toContain('data-interview-context-auto-extract');
    });
  });

  describe('Settings Integration Flow', () => {
    it('should render only the interview context toggle in the settings page', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={true}
          />
        </MemoryRouter>
      );

      expect(html).toContain('data-interview-context-toggle');
      expect(/Enable Interview Context|启用面试上下文/.test(html)).toBe(true);
      expect(html).not.toContain('data-interview-context-auto-extract');
    });

    it('should render memory capacity controls without a disclosure row', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage
            {...defaultProps}
            interviewContextEnabled={true}
            interviewContextAutoExtract={true}
          />
        </MemoryRouter>
      );

      // The toggles should be part of the settings page structure
      expect(/Enable Interview Context|启用面试上下文/.test(html)).toBe(true);

      // 中文：当前信息架构归入面试与记忆，不依赖已移除的重复行为标题。
      expect(html).toContain('data-settings-memory-section');
      expect(html).not.toContain('data-testid="memory-capacity-summary"');
      expect(html).toContain(
        `aria-label="${SETTINGS_PAGE_TEXT.advanced.memory.shortTermCountLabel}"`
      );
      expect(html).toContain(
        `aria-label="${SETTINGS_PAGE_TEXT.advanced.memory.longTermTopKLabel}"`
      );
    });

    it('should keep rendering stable for all interview context prop combinations', () => {
      const stateCombinations = [
        { enabled: false, autoExtract: false },
        { enabled: false, autoExtract: true },
        { enabled: true, autoExtract: false },
        { enabled: true, autoExtract: true },
      ];

      for (const { enabled, autoExtract } of stateCombinations) {
        const html = renderToString(
          <MemoryRouter>
            <SettingsPage
              {...defaultProps}
              interviewContextEnabled={enabled}
              interviewContextAutoExtract={autoExtract}
            />
          </MemoryRouter>
        );

        expect(html).toContain('data-interview-context-toggle');
        expect(html).not.toContain('data-interview-context-auto-extract');
      }
    });

    it('should render correctly without interview context props (backward compatibility)', () => {
      const html = renderToString(
        <MemoryRouter>
          <SettingsPage {...defaultProps} />
        </MemoryRouter>
      );

      // Should still render without errors
      expect(/Enable Interview Context|启用面试上下文/.test(html)).toBe(true);
      expect(html).not.toContain('data-interview-context-auto-extract');
    });
  });
});
