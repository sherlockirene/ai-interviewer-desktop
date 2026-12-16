import { MemoryRouter } from 'react-router-dom';
import { SettingsFramePresentationProvider } from 'renderer/features/settings/ui/SettingsPage/SettingsFramePresentationContext';
import type { SettingsPageProps } from 'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';
import type { JourneyActions } from 'renderer/videoStories/interview/journey-v1';
import {
  buildJourneyVideoState,
  buildJourneyViewState,
} from 'renderer/videoStories/interview/journey-v1';
import {
  ByokApplicationRoutes,
  type ByokApplicationRoutesProps,
} from './ByokApplicationRoutes';
import {
  BYOK_DEFINITION_COPY_LINES,
  BYOK_HOOK_COPY_LINES,
} from './byokStoryCopy';
import {
  BYOK_DEEPSEEK_API_MODEL_IDS,
  BYOK_DEEPSEEK_FLASH,
} from './byokStoryStages';
import type { ByokStoryStage } from './byokStoryStages';
import {
  type ByokInterviewViewStage,
  buildByokInterviewViewState,
} from './byokViewState';

const noop = (..._args: unknown[]) => undefined;
const DEMO_TIMESTAMP = 1_794_960_000_000;
const DEMO_KEY = 'sk-demo-byok-key-0000000000';
const BYOK_AI_MODEL_OPTIONS: string[] = [...BYOK_DEEPSEEK_API_MODEL_IDS];
const OPENING_FONT_SIZE = 'clamp(38px, min(5.2vw, 8.5vh), 88px)';

const SETTINGS_STAGES: readonly ByokStoryStage[] = [
  'settings-home',
  'ai-services',
  'credential-form',
  'credential-provider-menu',
  'credential-provider-selected',
  'credential-key-entered',
  'credential-validating',
  'credential-saved',
  'credential-closed',
  'model-picker-open',
  'model-selected',
];

const NOOP_ACTIONS: JourneyActions = {
  onSubmitResumeExtract: noop,
  onSubmitJobExtract: noop,
  onToggleStt: noop,
  onGetAnswer: noop,
  onUpdateCandidateAnswer: noop,
  handleOverlayAction: noop,
  onGenerateSessionReview: noop,
  onCancelReviewGeneration: noop,
  onRemoteDeviceSelect: noop,
  onLocalEnabledChange: noop,
  onLocalDeviceChange: noop,
  onQuickControlsCollapsedChange: noop,
  onContextCollapsedChange: noop,
};

type ByokInteractiveActions = Pick<
  SettingsPageProps,
  | 'onAiModelSelect'
  | 'onByokAddProviderChange'
  | 'onByokAddFieldValueChange'
  | 'onByokAddSubmit'
> & { onSendAnswer?: () => void };

const afterCredentialSave = (stage: ByokStoryStage): boolean =>
  stage === 'credential-saved' ||
  stage === 'credential-closed' ||
  stage === 'model-picker-open' ||
  stage === 'model-selected';

const settingsPageProps = (
  stage: ByokStoryStage,
  credentialKeyProgress: number,
  navigationMode: ByokApplicationRoutesProps['navigationMode'],
  actions?: ByokInteractiveActions
): SettingsPageProps => {
  const saved = afterCredentialSave(stage);
  const keyValue =
    stage === 'credential-validating' || stage === 'credential-saved'
      ? DEMO_KEY
      : stage === 'credential-key-entered'
        ? DEMO_KEY.slice(
            0,
            Math.round(
              DEMO_KEY.length * Math.max(0, Math.min(1, credentialKeyProgress))
            )
          )
        : '';
  return {
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    activeAiProvider: saved ? 'deepseek' : null,
    availableAiProviders: saved ? ['deepseek'] : [],
    providerLastValidatedAt: { deepseek: saved ? DEMO_TIMESTAMP : null },
    aiProviderOrigins: { deepseek: saved ? 'byok' : null },
    aiProviderSourceCapabilities: {
      deepseek: { byok: true, server: false },
    },
    sttAvailableProviders: ['macos'],
    sttLastValidatedAt: { macos: null },
    sttAutoCommitSilenceMs: 900,
    sttAutoCommitMinChars: 6,
    questionFormatStrategy: 'basic',
    overlayOpacity: 85,
    alwaysOnTop: false,
    hotkeyHint: 'Shift + Cmd + O',
    aiRequestTimeoutMs: 20_000,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 3,
    longTermMemoryTopK: 3,
    knowledgeBases: [],
    systemPrompt: 'Interview answer demo',
    onToggleLongTermMemory: noop,
    onToggleAutoSend: noop,
    onAiProviderChange: noop,
    onSttProviderRemove: noop,
    onSttAutoCommitSilenceMsChange: noop,
    onSttAutoCommitMinCharsChange: noop,
    onQuestionFormatStrategyChange: noop,
    aiModelOptions: {
      deepseek: BYOK_AI_MODEL_OPTIONS,
    },
    aiSelectedModels: {
      deepseek: stage === 'model-selected' ? BYOK_DEEPSEEK_FLASH.apiId : '',
    },
    aiProviderErrors: { deepseek: null },
    byokCredentialSummariesByProvider: {
      deepseek: saved
        ? [
            {
              credentialId: 'e06-demo-deepseek',
              label: '面试练习',
              displayMask: '•••• 4567',
              createdAt: DEMO_TIMESTAMP,
              updatedAt: DEMO_TIMESTAMP,
            },
          ]
        : [],
    },
    aiByokSelectedKeyIds: {
      deepseek: saved ? 'e06-demo-deepseek' : '',
    },
    byokProfiles: ['default'],
    byokActiveProfileId: 'default',
    byokAddProvider:
      stage === 'credential-form' || stage === 'credential-provider-menu'
        ? 'openai'
        : 'deepseek',
    byokAddLabel: '面试练习',
    byokAddFieldValues: keyValue ? { 'deepseek.apiKey': keyValue } : {},
    byokAddStatus:
      stage === 'credential-validating'
        ? 'validating'
        : stage === 'credential-saved'
          ? 'success'
          : 'idle',
    byokAddErrorMessage: null,
    onAiProviderSourceChange: noop,
    onAiModelSelect: actions?.onAiModelSelect ?? noop,
    onByokActiveProfileChange: noop,
    onByokProfileCreate: noop,
    onByokProfileRename: noop,
    onByokProfileDelete: noop,
    onAiByokKeySelect: noop,
    onByokAddProviderChange: actions?.onByokAddProviderChange ?? noop,
    onByokAddLabelChange: noop,
    onByokAddFieldValueChange: actions?.onByokAddFieldValueChange ?? noop,
    onByokAddSubmit: actions?.onByokAddSubmit ?? noop,
    onByokAddCancel: noop,
    embeddingAvailableProviders: [],
    activeEmbeddingProvider: null,
    embeddingProviderLastValidatedAt: {},
    embeddingModelOptions: {},
    embeddingSelectedModels: {},
    embeddingProviderErrors: {},
    onEmbeddingModelSelect: noop,
    onEmbeddingProviderChange: noop,
    onAvailableProviderRemove: noop,
    onOverlayOpacityChange: noop,
    onToggleAlwaysOnTop: noop,
    onAiRequestTimeoutMsChange: noop,
    onToggleShortTermMemory: noop,
    onShortTermMemoryCountChange: noop,
    onLongTermMemoryTopKChange: noop,
    onToggleKnowledgeBaseSearch: noop,
    onRemoveKnowledgeBase: noop,
    onUpdateKnowledgeBaseName: noop,
    onImportKnowledgeBaseFiles: noop,
    onSystemPromptChange: noop,
    isEmbedded: false,
    initialSectionId:
      stage === 'settings-home' ||
      (navigationMode === 'real' && stage === 'home')
        ? 'account'
        : 'provider',
  };
};

const isInterviewStage = (
  stage: ByokStoryStage
): stage is ByokInterviewViewStage =>
  stage === 'transcribing' ||
  stage === 'pending' ||
  stage === 'answer-streaming' ||
  stage === 'answer-complete' ||
  stage === 'usage-proof';

export interface ByokBaselineProps {
  stage: ByokStoryStage;
  /** Story 使用真实点击导航；正式 Program 仍由阶段确定当前路由。 */
  navigationMode?: ByokApplicationRoutesProps['navigationMode'];
  /** 故事预览中可拖动检查 API Key 的逐步输入效果，范围 0–1。 */
  credentialKeyProgress?: number;
  /** STT 草稿进度；由 E06 Program 边界投影，范围 0–1。 */
  transcriptProgress?: number;
  /** AI 参考回答进度；首段可见后候选人音频即开始。 */
  answerProgress?: number;
  /** Storybook 交互专用的本地 mock 操作，不进入正式 Remotion Program。 */
  interactiveActions?: ByokInteractiveActions;
  onSendAnswer?: () => void;
}

/** E06 自己的帧驱动 Story；设置、面试和 STT 都复用现有产品界面。 */
export const ByokBaseline = ({
  stage,
  navigationMode = 'stage',
  credentialKeyProgress = 1,
  transcriptProgress = 1,
  answerProgress = 1,
  interactiveActions,
  onSendAnswer,
}: ByokBaselineProps) => {
  if (stage === 'byok-hook' || stage === 'byok-definition') {
    const [hookBefore, hookAfter] = BYOK_HOOK_COPY_LINES[0].split('AI 服务');
    return (
      <div
        className="flex h-screen w-screen items-center justify-center bg-[#09090b] px-[10%] text-center text-[#fff9ed]"
        data-video-story-root="interview.byok.v1"
        data-testid={`e06-${stage}`}
        style={{
          fontFamily:
            'Inter, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", system-ui, sans-serif',
        }}
      >
        <p
          className="max-w-[88%] font-semibold leading-[1.2] tracking-[-0.045em]"
          data-testid="byok-opening-copy"
          style={{
            fontSize: OPENING_FONT_SIZE,
            textWrap: 'balance',
          }}
        >
          {stage === 'byok-hook' ? (
            <>
              <span className="block" data-byok-copy-line>
                {hookBefore}
                <span
                  data-testid="byok-hook-highlight"
                  style={{
                    color: '#ffd166',
                    display: 'inline-block',
                    whiteSpace: 'nowrap',
                  }}
                >
                  AI 服务
                </span>
                {hookAfter}
              </span>
              <span className="block" data-byok-copy-line>
                {BYOK_HOOK_COPY_LINES[1]}
              </span>
            </>
          ) : (
            BYOK_DEFINITION_COPY_LINES.map((line, lineIndex) => (
              <span key={line} className="block" data-byok-copy-line>
                {lineIndex === 0 ? (
                  <>
                    <span className="whitespace-nowrap">BYOK</span>
                    {line.slice(4)}
                  </>
                ) : (
                  line
                )}
              </span>
            ))
          )}
        </p>
      </div>
    );
  }

  const listening = stage === 'transcribing' || stage === 'pending';
  const sessionScreen = stage === 'home' || stage === 'interview-ready';
  const sessionState = buildJourneyVideoState(
    stage === 'home' ? 'home' : 'session'
  );
  const viewState = isInterviewStage(stage)
    ? buildByokInterviewViewState(
        stage,
        stage === 'transcribing' ? transcriptProgress : answerProgress
      )
    : buildJourneyViewState(sessionState);
  const journeyState = sessionScreen
    ? sessionState
    : buildJourneyVideoState(listening ? 'listening' : 'answered', {
        activeCardId: viewState.cards?.activeCardId ?? null,
        typedText: listening
          ? (viewState.stt.partialText ?? viewState.stt.finalText ?? '')
          : '',
        aiStreamLen: stage === 'answer-streaming' ? 48 : 320,
        sttLevel: listening ? 0.62 : 0,
        localVoicePulse: stage === 'answer-streaming',
      });
  const framePresentation =
    navigationMode === 'stage'
      ? {
          accountMenuOpen: stage === 'account-menu-open',
          activeSectionId: SETTINGS_STAGES.includes(stage)
            ? stage === 'settings-home'
              ? 'account'
              : 'provider'
            : undefined,
          byokAddFormOpen: [
            'credential-form',
            'credential-provider-menu',
            'credential-provider-selected',
            'credential-key-entered',
            'credential-validating',
            'credential-saved',
          ].includes(stage),
          byokProviderPickerOpen: stage === 'credential-provider-menu',
          modelPickerOpen: stage === 'model-picker-open',
        }
      : null;

  return (
    <SettingsFramePresentationProvider value={framePresentation}>
      <MemoryRouter initialEntries={['/']}>
        <ByokApplicationRoutes
          stage={stage}
          navigationMode={navigationMode}
          settingsProps={settingsPageProps(
            stage,
            credentialKeyProgress,
            navigationMode,
            interactiveActions
          )}
          mainScreenProps={{
            state: journeyState,
            viewState,
            viewMode: 'standard',
            isReplayListCollapsed: false,
            showPhaseBar: false,
            actions: onSendAnswer
              ? { ...NOOP_ACTIONS, onGetAnswer: onSendAnswer }
              : NOOP_ACTIONS,
            onViewModeChange: noop,
            onReplayListCollapsedChange: noop,
            onJumpToPhase: noop,
          }}
        />
      </MemoryRouter>
    </SettingsFramePresentationProvider>
  );
};
