import type { AiQuestionInput } from 'lib/ai/types';
import * as React from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { IMAGE_INPUT_UNAVAILABLE_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/modelCapabilityNotifications';
import { MODEL_REASONING_NOT_SUPPORTED_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
import { retrySelectedModelCapabilities } from 'renderer/application/runtime/bootstrap/modelCapabilityRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { PendingQuestion } from 'renderer/application/types/InterviewApplicationTypes';
import { useShortcutActionWiring } from 'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useOcrAvailability } from 'renderer/features/localModels/useOcrAvailability';
import type { OcrImageInput, OcrResult } from 'shared/ocr/types';
import type { SttServiceExecutionKind } from 'shared/stt/providerCapabilities';
import type { LocalAudioDeviceOption } from './pendingQuestionPanel/LocalAudioCaptureControl';
import type { PendingQuestionEditorProps } from './pendingQuestionPanel/PendingQuestionEditor';
import { PendingQuestionPanelView } from './pendingQuestionPanel/PendingQuestionPanelView';
import {
  formatVADConfigSummary,
  toRefinePatchBins,
} from './pendingQuestionPanel/capturePanelUtils';
import { PENDING_QUESTION_PANEL_TEXT } from './pendingQuestionPanel/pendingQuestionPanelText';
import {
  type PendingQuestionFailure,
  createPendingQuestionRecoveryId,
} from './pendingQuestionPanel/pendingQuestionRecovery';
import { STT_CAPTURE_PANEL_TEXT } from './pendingQuestionPanel/sttCapturePanelText';
import { resolveSttPresentationPolicy } from './pendingQuestionPanel/sttPresentationPolicy';
import { usePendingCaptureUiState } from './pendingQuestionPanel/usePendingCaptureUiState';
import {
  readPendingModelCapabilities,
  usePendingModelCapabilities,
} from './pendingQuestionPanel/usePendingModelCapabilities';
import { usePendingQuestionDraft } from './pendingQuestionPanel/usePendingQuestionDraft';
import { usePendingQuestionSubmit } from './pendingQuestionPanel/usePendingQuestionSubmit';
import { usePendingScreenshotCapture } from './pendingQuestionPanel/usePendingScreenshotCapture';
import { usePendingScreenshotManager } from './pendingQuestionPanel/usePendingScreenshotManager';
import { useSttWaveform } from './pendingQuestionPanel/useSttWaveform';
import { useLocalSttLevelTelemetry } from './useLocalSttLevelTelemetry';

const TEXT = PENDING_QUESTION_PANEL_TEXT;

export type PendingSttState = 'idle' | 'capturing' | 'error';

export interface PendingQuestionPanelProps {
  pendingQuestion?: PendingQuestion;
  selectedSessionId?: string | null;
  onEnsureSessionId?: () => Promise<string | null>;
  sttState?: PendingSttState;
  /** 当前 STT 启停操作，用于在底层音频 IO 期间锁定按钮。 */
  sttOperation?: 'idle' | 'starting' | 'stopping';
  partialTranscript?: string | null;
  finalTranscript?: string | null;
  onChange?: (text: string) => void;
  /** 中文：发送返回 false 表示可恢复失败；void 或其他结果视为已受理，保留旧调用方兼容。 */
  onGetAnswer?: (
    question: string,
    aiInput?: AiQuestionInput,
    recoveryId?: string,
    sttSessionIdentity?: string | null
  ) => unknown;
  /** 中文：读取活动 STT 生命周期身份；失败后可精确恢复原录音边界。 */
  getSttSessionIdentity?: () => string | null;
  /** 中文：由稳定页面桥接层持有的失败轮次，面板卸载后仍可重试。 */
  failedSubmissionState?: PendingQuestionFailure | null;
  /** 中文：将失败轮次变化写回稳定页面桥接层。 */
  onFailedSubmissionChange?: (value: PendingQuestionFailure | null) => void;
  /** 中文：恢复原提问；返回 false 表示仍失败，其余结果表示已受理。 */
  onRetryFailedSubmission?: (value: PendingQuestionFailure) => unknown;
  /** 中文：丢弃失败题并释放与该题对应的暂存音频证据。 */
  onDiscardFailedSubmission?: (
    value: PendingQuestionFailure
  ) => void | Promise<void>;
  /** 中文：在发送前建立应用层边界，清理旧 STT 结果但保持原生会话监听。 */
  onPrepareQuestionSend?: () => Promise<void>;
  onOverwrite?: (value: string) => void;
  onMerge?: (value: string) => void;
  onClear?: () => void;
  onIgnore?: () => void;
  onUndo?: () => void;
  onResetTranscript?: () => void;
  sttAudioLevel?: number;
  sttSpeechActive?: boolean;
  sttWindowBufferedSec?: number;
  sttCloudBufferedSec?: number;
  sttCloudTrackVersion?: number;
  sttWindowDurationSec?: number;
  sttCommitInFlight?: boolean;
  sttCommitFailed?: boolean;
  sttPreviewError?: string | null;
  /** 中文：当前冻结 STT Service 的执行形态，决定文本和浮层展示方式。 */
  sttExecutionKind?: SttServiceExecutionKind | null;
  showRefineDiagnostics?: boolean;
  onCommitWindow?: () => void;
  onPreviewAudio?: (input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => void;
  onDebugRefineNow?: () => void;
  onToggleStt?: () => void;
  onCaptureScreenshot?: () =>
    | Promise<OcrImageInput | undefined>
    | OcrImageInput
    | undefined;
  /** OCR 识别；由运行时注入，面板不直接选择或创建 Provider。 */
  onRecognizeScreenshot?: (input: OcrImageInput) => Promise<OcrResult>;
  sttControlEnabled?: boolean;
  sttControlHint?: string;
  modeLabel?: string;
  helperText?: string;
  sendLabel?: string;
  /** 新会话空态使用更明确的首题输入提示。 */
  initialQuestion?: boolean;
  submitDisabled?: boolean;
  /** 复盘提交编排仍在运行；防止发送按钮在建卡或 AI 请求期间恢复可点。 */
  submitInFlight?: boolean;
  localAudioCaptureEnabled?: boolean;
  localAudioDeviceId?: string | null;
  localAudioInputDetected?: boolean;
  remoteAudioDeviceId?: string | null;
  localAudioDevices?: LocalAudioDeviceOption[];
  /** 中文：己方来源权限状态；不包含 Quick Control 的对方来源。 */
  localAudioPermission?: SttSourcePermissionState;
  onLocalAudioCaptureEnabledChange?: (enabled: boolean) => void;
  onLocalAudioDeviceChange?: (deviceId: string | null) => void;
  /** 中文：请求己方来源所需系统权限。 */
  onRequestLocalAudioPermission?: () => void | Promise<void>;
  /** 受控强制显示 local 设备浮层（整页定格 story/宣传片用）。 */
  localAudioPanelOpen?: boolean;
  /** 受控展开 local 设备下拉。 */
  localAudioDeviceSelectOpen?: boolean;
}

export function PendingQuestionPanel({
  pendingQuestion,
  selectedSessionId = null,
  onEnsureSessionId,
  sttState = 'idle',
  sttOperation = 'idle',
  partialTranscript = null,
  finalTranscript = null,
  onChange,
  onGetAnswer,
  getSttSessionIdentity,
  failedSubmissionState,
  onFailedSubmissionChange,
  onRetryFailedSubmission,
  onDiscardFailedSubmission,
  onPrepareQuestionSend,
  onOverwrite,
  onMerge,
  onClear,
  onIgnore,
  onUndo,
  onResetTranscript,
  sttAudioLevel,
  sttSpeechActive,
  sttWindowBufferedSec,
  sttCloudBufferedSec,
  sttCloudTrackVersion,
  sttWindowDurationSec = 60,
  sttCommitInFlight = false,
  sttCommitFailed = false,
  sttPreviewError = null,
  sttExecutionKind,
  showRefineDiagnostics,
  onCommitWindow,
  onPreviewAudio,
  onDebugRefineNow,
  onToggleStt,
  onCaptureScreenshot,
  onRecognizeScreenshot,
  sttControlEnabled = true,
  sttControlHint,
  modeLabel,
  helperText,
  sendLabel,
  initialQuestion = false,
  submitDisabled = false,
  submitInFlight = false,
  localAudioCaptureEnabled = false,
  localAudioDeviceId = null,
  localAudioInputDetected = false,
  remoteAudioDeviceId = null,
  localAudioDevices = [],
  localAudioPermission,
  onLocalAudioCaptureEnabledChange,
  onLocalAudioDeviceChange,
  onRequestLocalAudioPermission,
  localAudioPanelOpen,
  localAudioDeviceSelectOpen,
}: PendingQuestionPanelProps) {
  const { t } = useTranslation('interview');
  const ocrAvailability = useOcrAvailability();
  const {
    sttAudioLevel: effectiveSttAudioLevel,
    sttSpeechActive: effectiveSttSpeechActive,
    sttWindowBufferedSec: effectiveSttWindowBufferedSec,
    sttCloudBufferedSec: effectiveSttCloudBufferedSec,
    sttStableBufferedSec: effectiveSttStableBufferedSec,
    sttCloudTrackVersion: effectiveSttCloudTrackVersion,
    sttWaveformBins,
    sttRefineState,
    sttRefinePatch,
  } = useLocalSttLevelTelemetry({
    pendingSttAudioLevel: sttAudioLevel,
    pendingSttSpeechActive: sttSpeechActive,
    pendingSttWindowBufferedSec: sttWindowBufferedSec,
    pendingSttCloudBufferedSec: sttCloudBufferedSec,
    pendingSttCloudTrackVersion: sttCloudTrackVersion,
  });
  const effectiveCaptureBufferedSec =
    effectiveSttCloudBufferedSec > 0
      ? effectiveSttCloudBufferedSec
      : effectiveSttWindowBufferedSec;

  const {
    screenshotMode,
    setScreenshotMode,
    capturedScreenshots,
    removeScreenshot,
    appendScreenshot,
    persistScreenshots,
  } = usePendingScreenshotManager();
  const [previewIndex, setPreviewIndex] = React.useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  /** 中文：上一轮失败且用户已经开始下一轮时，分别保留两轮输入。 */
  const [localFailedSubmission, setLocalFailedSubmission] =
    React.useState<PendingQuestionFailure | null>(null);
  const isFailedSubmissionControlled =
    typeof onFailedSubmissionChange === 'function';
  const failedSubmission = isFailedSubmissionControlled
    ? (failedSubmissionState ?? null)
    : localFailedSubmission;
  const setFailedSubmission = isFailedSubmissionControlled
    ? onFailedSubmissionChange
    : setLocalFailedSubmission;
  const screenshotImages = React.useMemo(
    () => capturedScreenshots.map(item => item.previewUrl),
    [capturedScreenshots]
  );
  const handleClosePreview = React.useCallback(() => {
    setPreviewIndex(null);
  }, []);
  const {
    selectedAiBinding,
    selectedAiProviderId,
    selectedAiModel,
    selectedAiCapabilityProfile,
    defaultReasoning,
    taskParameters,
    setAiTaskParameterOverride,
    qaPolicy,
    directImageSupported,
    discoveryStatus,
    canRetryCapabilities,
    selectionKey,
  } = usePendingModelCapabilities();
  React.useEffect(() => {
    if (!directImageSupported && screenshotMode === 'multimodal_direct' && ocrAvailability === 'available')
      setScreenshotMode('ocr_then_text');
    if (directImageSupported && screenshotMode === 'ocr_then_text' && ocrAvailability === 'unavailable')
      setScreenshotMode('multimodal_direct');
  }, [directImageSupported, screenshotMode, setScreenshotMode, ocrAvailability]);
  const reasoningSupported =
    selectedAiCapabilityProfile.reasoning.state === 'supported' ||
    selectedAiCapabilityProfile.reasoning.state === 'fixed';
  const reasoningFixed =
    selectedAiCapabilityProfile.reasoning.state === 'fixed';
  // 中文：按钮与发送仅投影公共策略，不在页面再次合并或翻译思考意图。
  const reasoningEnabled = qaPolicy.reasoning?.enabled ?? false;
  const reasoningInput = qaPolicy.reasoning;
  const notifyDirectImageUnsupported = React.useCallback(() => {
    getNotificationRuntime().center.notify(
      IMAGE_INPUT_UNAVAILABLE_NOTIFICATION
    );
  }, []);
  const notifyReasoningUnsupported = React.useCallback(() => {
    getNotificationRuntime().center.notify(
      MODEL_REASONING_NOT_SUPPORTED_NOTIFICATION
    );
  }, []);
  const handleToggleReasoning = React.useCallback(() => {
    if (
      !selectedAiProviderId ||
      !selectedAiModel ||
      !reasoningSupported ||
      reasoningFixed
    ) {
      notifyReasoningUnsupported();
      return;
    }
    if (!selectedAiBinding) return;
    setAiTaskParameterOverride(
      selectedAiBinding.bindingId,
      selectedAiModel,
      'interview-answer',
      {
        ...taskParameters[selectedAiBinding.bindingId]?.[selectedAiModel]?.[
          'interview-answer'
        ],
        reasoning: {
          ...(taskParameters[selectedAiBinding.bindingId]?.[selectedAiModel]?.[
            'interview-answer'
          ]?.reasoning ?? defaultReasoning),
          mode: reasoningEnabled ? 'disabled' : 'enabled',
        },
      }
    );
  }, [
    notifyReasoningUnsupported,
    reasoningEnabled,
    reasoningFixed,
    reasoningSupported,
    selectedAiModel,
    selectedAiProviderId,
    selectedAiBinding,
    taskParameters,
    defaultReasoning,
    setAiTaskParameterOverride,
  ]);

  // Use ref to break hook ordering dependencies
  const pausePreviewPlaybackRef = React.useRef<() => void>(() => {});
  const submittedDraftTextRef = React.useRef<string | null>(null);

  const { resolveDirectModeAiInput, createSendHandler } =
    usePendingQuestionSubmit({
      screenshotMode,
      capturedScreenshots,
      onGetAnswer,
      onResetTranscript,
      pausePreviewPlayback: pausePreviewPlaybackRef.current,
      reasoning: reasoningInput,
    });
  const sttPresentation = resolveSttPresentationPolicy(sttExecutionKind);

  const {
    textareaRef,
    sttActionRef,
    draftText,
    editorText,
    provisionalText,
    liveTranscript,
    activeSttAction,
    textareaHeight,
    isTextareaScrollable,
    hasTranscript,
    trimmedDraft,
    setActiveSttAction,
    setDraftTextValue,
    clearDraftAfterSubmit,
    handleDraftChange,
    handleDraftBlur,
    handleClearQuestion,
    handleApplySttAction,
    handleTranscriptKeyDown,
  } = usePendingQuestionDraft({
    pendingQuestionText: pendingQuestion?.text ?? '',
    partialTranscript: partialTranscript ?? '',
    finalTranscript: finalTranscript ?? '',
    inlinePartial: sttPresentation.inlinePartial,
    onChange,
    onOverwrite,
    onMerge,
    onClear,
    onIgnore,
    onUndo,
    onResetTranscript,
    shouldSkipBlurCommit: text => {
      if (submittedDraftTextRef.current !== text) {
        return false;
      }
      submittedDraftTextRef.current = null;
      return true;
    },
  });

  const handleSend = React.useCallback(async () => {
    if (isSubmitting) {
      return;
    }
    // 中文：先保护附件与草稿；切换模式不能让已有图片悄悄从请求消失。
    const hasScreenshots = capturedScreenshots.length > 0;
    const sentScreenshotIds = capturedScreenshots.map(item => item.id);
    const canSendImages = () => {
      const current = readPendingModelCapabilities();
      return (
        current.selectionKey === selectionKey &&
        current.directImageSupported &&
        screenshotMode === 'multimodal_direct'
      );
    };
    if (hasScreenshots && !canSendImages()) {
      notifyDirectImageUnsupported();
      return;
    }
    flushSync(() => setIsSubmitting(true));
    submittedDraftTextRef.current = draftText;
    try {
      const prepareResult = onPrepareQuestionSend?.();
      if (prepareResult) {
        await prepareResult;
      }
      pausePreviewPlaybackRef.current();
      let savedUrlMap: Map<string, string> | undefined;
      if (
        directImageSupported &&
        screenshotMode === 'multimodal_direct' &&
        capturedScreenshots.length > 0
      ) {
        const sessionId =
          selectedSessionId ?? (await onEnsureSessionId?.()) ?? null;
        if (sessionId) {
          savedUrlMap = await persistScreenshots(sessionId);
        }
      }
      if (hasScreenshots && !canSendImages()) {
        notifyDirectImageUnsupported();
        return;
      }
      const directInput = resolveDirectModeAiInput(trimmedDraft, savedUrlMap);
      const retryInput =
        reasoningInput !== undefined
          ? {
              ...(directInput ?? { question: trimmedDraft }),
              reasoning: reasoningInput,
            }
          : directInput;
      clearDraftAfterSubmit();
      let sent: unknown;
      const recoveryId = createPendingQuestionRecoveryId();
      const sttSessionIdentity = getSttSessionIdentity?.() ?? null;
      try {
        sent = await createSendHandler(
          trimmedDraft,
          savedUrlMap,
          recoveryId,
          sttSessionIdentity
        )();
      } catch {
        // 中文：发送链已负责错误提示；异常时按失败处理并保留原轮输入。
        sent = false;
      }
      if (sent === false) {
        setFailedSubmission({
          text: draftText,
          aiInput: retryInput,
          screenshotIds: sentScreenshotIds,
          recoveryId,
          sttSessionIdentity,
        });
        return;
      }
      sentScreenshotIds.forEach(removeScreenshot);
    } finally {
      setIsSubmitting(false);
    }
  }, [
    capturedScreenshots,
    clearDraftAfterSubmit,
    createSendHandler,
    directImageSupported,
    draftText,
    isSubmitting,
    onEnsureSessionId,
    onPrepareQuestionSend,
    persistScreenshots,
    screenshotMode,
    selectedSessionId,
    trimmedDraft,
    selectionKey,
    setDraftTextValue,
    textareaRef,
    notifyDirectImageUnsupported,
    removeScreenshot,
    reasoningInput,
    resolveDirectModeAiInput,
    getSttSessionIdentity,
    setFailedSubmission,
  ]);

  const retryFailedSubmission = React.useCallback(async () => {
    if (
      !failedSubmission ||
      failedSubmission.retryUnavailable ||
      isSubmitting ||
      !onGetAnswer
    )
      return;
    setIsSubmitting(true);
    try {
      const result = await Promise.resolve(
        onRetryFailedSubmission
          ? onRetryFailedSubmission(failedSubmission)
          : onGetAnswer(
              failedSubmission.text,
              failedSubmission.aiInput,
              failedSubmission.recoveryId,
              failedSubmission.sttSessionIdentity
            )
      ).catch(() => false);
      if (result !== false) {
        failedSubmission.screenshotIds?.forEach(removeScreenshot);
        setFailedSubmission(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    failedSubmission,
    isSubmitting,
    onGetAnswer,
    onRetryFailedSubmission,
    removeScreenshot,
    setFailedSubmission,
  ]);

  const discardFailedSubmission = React.useCallback(async () => {
    if (!failedSubmission || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onDiscardFailedSubmission?.(failedSubmission);
      failedSubmission.screenshotIds?.forEach(removeScreenshot);
      setFailedSubmission(null);
    } finally {
      setIsSubmitting(false);
    }
  }, [
    failedSubmission,
    isSubmitting,
    onDiscardFailedSubmission,
    removeScreenshot,
    setFailedSubmission,
  ]);

  // Use ref to ensure shortcut always calls the latest handleSend (avoids stale closure)
  const handleSendRef = React.useRef(handleSend);
  handleSendRef.current = handleSend;

  const handleDraftKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> =
    React.useCallback(
      event => {
        if (event.key === 'Enter' && event.metaKey) {
          event.preventDefault();
          handleSend();
        }
      },
      [handleSend]
    );

  const { captureFeedback, handleCaptureScreenshot } =
    usePendingScreenshotCapture({
      appendScreenshot,
      directImageSupported,
      draftText,
      onCaptureScreenshot,
      onRecognizeScreenshot,
      notifyDirectImageUnsupported,
      ocrAvailable: ocrAvailability === 'available',
      screenshotMode,
      setDraftTextValue,
    });

  useShortcutActionWiring({
    onAiSend: () => handleSendRef.current(),
    onScreenshot: handleCaptureScreenshot,
  });

  const statusLabel = TEXT.transcript.status[sttState];
  const refinePatchBins = React.useMemo(() => {
    return toRefinePatchBins({
      patch: sttRefinePatch,
      windowSec: sttWindowDurationSec,
    });
  }, [sttRefinePatch, sttWindowDurationSec]);
  const {
    cumulativeWaveform,
    liveWaveform,
    speechActivity,
    stableWaveform,
    pendingWaveform,
  } = useSttWaveform({
    sttState,
    sttAudioLevel: effectiveSttAudioLevel,
    sttSpeechActive: effectiveSttSpeechActive,
    sttWindowBufferedSec: effectiveSttWindowBufferedSec,
    sttStableBufferedSec: effectiveSttStableBufferedSec,
    sttWaveformBins,
    sttWindowDurationSec,
    sttRefineState,
    sttRefinePatchBins: refinePatchBins,
  });
  const showRefineDiagnosticsFromSettings = useSettingsStore(
    state => state.sttTuningConfig.showRefineDiagnostics
  );
  const sttVadEngine = useSettingsStore(state => state.sttVadEngine);
  const sttVadCompactEnabled = useSettingsStore(
    state => state.sttVadCompactEnabled
  );
  const sttSentenceWindowSecFromSettings = useSettingsStore(
    state => state.sttSentenceWindowSec
  );
  const sttSentenceMinSpeechMsFromSettings = useSettingsStore(
    state => state.sttSentenceMinSpeechMs
  );
  const sttTuningConfig = useSettingsStore(state => state.sttTuningConfig);
  const effectiveShowRefineDiagnostics =
    showRefineDiagnostics ?? showRefineDiagnosticsFromSettings;
  const vadConfigSummary = React.useMemo(
    () =>
      formatVADConfigSummary({
        vadEngine: sttVadEngine,
        vadCompactEnabled: sttVadCompactEnabled,
        captureWindowSec:
          sttWindowDurationSec > 0
            ? sttWindowDurationSec
            : sttSentenceWindowSecFromSettings,
        minSpeechMs: sttSentenceMinSpeechMsFromSettings,
        eventDrivenEnabled: sttTuningConfig.eventDrivenEnabled,
        fallbackIntervalSec: sttTuningConfig.fallbackIntervalSec,
        refineSliceSec: sttTuningConfig.refineSliceSec,
        minUnrefinedSec: sttTuningConfig.minUnrefinedSec,
        rightEdgeProtectionSec: sttTuningConfig.rightEdgeProtectionSec,
        maxQueuePending: sttTuningConfig.maxQueuePending,
      }),
    [
      sttVadEngine,
      sttVadCompactEnabled,
      sttWindowDurationSec,
      sttSentenceWindowSecFromSettings,
      sttSentenceMinSpeechMsFromSettings,
      sttTuningConfig.eventDrivenEnabled,
      sttTuningConfig.fallbackIntervalSec,
      sttTuningConfig.refineSliceSec,
      sttTuningConfig.minUnrefinedSec,
      sttTuningConfig.rightEdgeProtectionSec,
      sttTuningConfig.maxQueuePending,
    ]
  );
  const showCapturePanel =
    sttPresentation.showAudioCapturePanel &&
    (sttState === 'capturing' ||
      effectiveCaptureBufferedSec > 0 ||
      sttCommitInFlight ||
      sttCommitFailed);
  const previewPlayable =
    effectiveCaptureBufferedSec > 0 && typeof onPreviewAudio === 'function';
  const {
    detailsExpanded,
    previewPlaying,
    previewPositionSec,
    previewDurationSec,
    refineSummary,
    handleToggleDetails,
    handlePreviewPlayToggle,
    handlePreviewPositionChange,
    handleClearBuffer,
    handleCommitWindow,
    pausePreviewPlayback,
  } = usePendingCaptureUiState({
    sttState,
    effectiveCaptureBufferedSec,
    showCapturePanel,
    previewPlayable,
    sttRefinePatch,
    onPreviewAudio,
    onResetTranscript,
    onCommitWindow,
  });
  // Sync ref for submit hook
  pausePreviewPlaybackRef.current = pausePreviewPlayback;
  const [sttCollapsed, setSttCollapsed] = React.useState(false);

  const captureAutoCommitEnabled = useSettingsStore(
    state => state.autoQuestionEnabled
  );
  const setCaptureAutoCommitEnabled = useSettingsStore(
    state => state.setAutoQuestionEnabled
  );

  const showDebugRefineButton =
    import.meta.env.MODE !== 'production' && effectiveShowRefineDiagnostics;

  const isSttCapturing = sttState === 'capturing';
  // macOS 原生识别是实时流式 STT：收音与转写同时发生，只有单一
  // "正在聆听"状态；capturing 时 pending 区开头的小麦克风电平条
  // 随收音电平跳动。
  const micIndicator =
    sttPresentation.showMicIndicator && isSttCapturing
      ? {
          level: effectiveSttAudioLevel,
          label: TEXT.actions.sttListening,
        }
      : null;
  const canSubmit =
    trimmedDraft.length > 0 ||
    effectiveCaptureBufferedSec > 0 ||
    sttCommitFailed ||
    (directImageSupported &&
      screenshotMode === 'multimodal_direct' &&
      capturedScreenshots.length > 0);

  React.useEffect(() => {
    void window.App?.shortcut?.setContext?.({
      canSubmitPendingQuestion: canSubmit,
    });
    return () => {
      void window.App?.shortcut?.setContext?.({
        canSubmitPendingQuestion: false,
      });
    };
  }, [canSubmit]);

  const editor: PendingQuestionEditorProps = {
    text: {
      label: TEXT.editor.label,
      modeLabel,
      placeholder: initialQuestion
        ? TEXT.editor.initialQuestionPlaceholder
        : TEXT.editor.placeholder,
      ariaLabel: TEXT.editor.ariaLabel,
      sendAiRequestLabel: TEXT.actions.sendAiRequest,
      sendLabel,
      commitAndSendLabel: TEXT.actions.commitAndSend,
      screenshotLabel: TEXT.actions.screenshot,
      directImageLabel: TEXT.actions.directImage,
      ocrThenAskLabel: TEXT.actions.ocrThenAsk,
      reasoningModeLabel: TEXT.actions.reasoningMode,
      reasoningCompactLabel: TEXT.actions.reasoningCompact,
      reasoningFixedLabel: reasoningEnabled
        ? TEXT.actions.reasoningFixedOn
        : TEXT.actions.reasoningFixedOff,
      localAudioCaptureLabel: TEXT.actions.localAudioCapture,
      localAudioDeviceLabel: TEXT.actions.localAudioDevice,
      localAudioSelectDeviceLabel: TEXT.actions.localAudioSelectDevice,
      localAudioNoDeviceLabel: TEXT.actions.localAudioNoDevice,
      localAudioPermissionChecking: TEXT.actions.localAudioPermissionChecking,
      localAudioPermissionReady: TEXT.actions.localAudioPermissionReady,
      localAudioPermissionRequired: TEXT.actions.localAudioPermissionRequired,
      localAudioPermissionUnavailable:
        TEXT.actions.localAudioPermissionUnavailable,
      localAudioPermissionRequest: TEXT.actions.localAudioPermissionRequest,
      localAudioPermissionOpenSettings:
        TEXT.actions.localAudioPermissionOpenSettings,
      localAudioPermissionRetry: TEXT.actions.localAudioPermissionRetry,
      localAudioPermissionSwitchSource:
        TEXT.actions.localAudioPermissionSwitchSource,
      localAudioPermissionStatusLabels:
        TEXT.actions.localAudioPermissionStatusLabels,
      localAudioArmedLabel: TEXT.actions.localAudioArmed,
      localAudioCapturingLabel: TEXT.actions.localAudioCapturing,
      localAudioInputDetectedLabel: TEXT.actions.localAudioInputDetected,
      sttStartLabel: TEXT.actions.sttStart,
      sttStopLabel: TEXT.actions.sttStop,
      partialTranscriptLabel: TEXT.actions.partialTranscriptLabel,
      clearLabel: TEXT.actions.clear,
      helperText,
    },
    draftText: editorText,
    provisionalText,
    textareaRef,
    textareaHeight,
    isTextareaScrollable,
    canSubmit: canSubmit && !failedSubmission,
    submitDisabled,
    isSubmitting: isSubmitting || submitInFlight,
    sttOperation,
    sttControlEnabled,
    isSttCapturing,
    sttControlHint,
    screenshotMode,
    ocrAvailable: ocrAvailability === 'available',
    ocrHint: ocrAvailability === 'available' ? undefined : t(`statusBar.ocr.${ocrAvailability}`),
    directImageSupported,
    directImageHint: directImageSupported
      ? undefined
      : !selectedAiBinding
        ? TEXT.actions.selectModelFirst
        : discoveryStatus === 'loading'
          ? TEXT.actions.capabilityChecking
          : discoveryStatus === 'error'
            ? TEXT.actions.capabilityCheckFailed
            : selectedAiCapabilityProfile.imageInput.state === 'unsupported'
              ? TEXT.actions.imageCapabilityUnsupported
              : TEXT.actions.imageCapabilityUnknown,
    reasoningHint: !selectedAiBinding
      ? TEXT.actions.selectModelFirst
      : discoveryStatus === 'loading' && !reasoningSupported
        ? TEXT.actions.capabilityChecking
        : discoveryStatus === 'error' && !reasoningSupported
          ? TEXT.actions.capabilityCheckFailed
          : selectedAiCapabilityProfile.reasoning.state === 'unsupported'
            ? TEXT.actions.reasoningCapabilityUnsupported
            : !reasoningSupported
              ? selectedAiCapabilityProfile.reasoning.available
                ? TEXT.actions.reasoningControlUnknown
                : TEXT.actions.reasoningCapabilityUnknown
              : undefined,
    onRetryCapabilities:
      canRetryCapabilities &&
      (discoveryStatus === 'error' ||
        selectedAiCapabilityProfile.imageInput.state === 'unknown' ||
        selectedAiCapabilityProfile.reasoning.state === 'unknown')
        ? retrySelectedModelCapabilities
        : undefined,
    retryCapabilitiesLabel: TEXT.actions.retryCapabilities,
    reasoningSupported,
    reasoningEnabled,
    reasoningFixed,
    localAudioCaptureEnabled,
    localAudioDeviceId,
    localAudioInputDetected,
    remoteAudioDeviceId,
    localAudioDevices,
    localAudioPermission,
    micIndicator,
    localAudioPanelOpen,
    localAudioDeviceSelectOpen,
    onChange: handleDraftChange,
    onBlur: handleDraftBlur,
    onKeyDown: handleDraftKeyDown,
    onClear: handleClearQuestion,
    onCaptureScreenshot: handleCaptureScreenshot,
    onScreenshotModeChange: mode => {
      if (mode === 'multimodal_direct' && !directImageSupported) {
        notifyDirectImageUnsupported();
        return;
      }
      setScreenshotMode(mode);
    },
    onToggleReasoning: handleToggleReasoning,
    onLocalAudioCaptureEnabledChange,
    onLocalAudioDeviceChange,
    onRequestLocalAudioPermission,
    onToggleStt,
    onGetAnswer: handleSend,
  };

  const capturePanelProps = {
    level: effectiveSttAudioLevel,
    bufferedSec: effectiveCaptureBufferedSec,
    windowSec: sttWindowDurationSec,
    cumulativeWaveform,
    liveWaveform,
    speechActivity,
    stableWaveform,
    pendingWaveform,
    commitInFlight: sttCommitInFlight,
    commitFailed: sttCommitFailed,
    sendEnabled: canSubmit,
    autoCommitEnabled: captureAutoCommitEnabled,
    previewPlayable,
    detailsExpanded,
    previewPositionSec,
    previewDurationSec,
    previewPlaying,
    previewErrorMessage: sttPreviewError,
    refineState: sttRefineState,
    refinePatchBins,
    refineSummaryText: STT_CAPTURE_PANEL_TEXT.refineSummary(
      refineSummary.dropMs,
      refineSummary.tightenCount,
      refineSummary.unchangedCount
    ),
    vadConfigSummary,
    showRefineDiagnostics: effectiveShowRefineDiagnostics,
    showDebugRefineButton,
    onDebugRefineNow,
    onClear: handleClearBuffer,
    onToggleDetails: handleToggleDetails,
    onPreviewPlayToggle: handlePreviewPlayToggle,
    onPreviewPositionChange: handlePreviewPositionChange,
    onToggleAutoCommit: setCaptureAutoCommitEnabled,
    autoCommitLabel: STT_CAPTURE_PANEL_TEXT.autoQuestionLabel,
    collapsed: sttCollapsed,
    onToggleCollapse: () => setSttCollapsed(previous => !previous),
  };

  return (
    <PendingQuestionPanelView
      selectedSessionId={selectedSessionId}
      hasTranscript={hasTranscript}
      showTranscriptOverlay={sttPresentation.showTranscriptOverlay}
      transcript={{
        text: {
          heading: TEXT.transcript.heading,
          shortcutHint: TEXT.transcript.shortcutHint,
          status: TEXT.transcript.status,
          actions: TEXT.sttActions,
        },
        statusLabel,
        liveTranscript,
        activeSttAction,
        sttActionRef,
        onKeyDown: handleTranscriptKeyDown,
        onApplyAction: handleApplySttAction,
        onSelectAction: setActiveSttAction,
      }}
      screenshot={{
        items: capturedScreenshots,
        mode: screenshotMode,
        feedback: captureFeedback,
        images: screenshotImages,
        previewIndex,
        openLabel: index =>
          t('imageLightbox.openImage', {
            index: index + 1,
          }),
        imageAlt: (index, total) =>
          t('imageLightbox.imageAlt', {
            index: index + 1,
            total,
          }),
        onOpen: index => setPreviewIndex(index),
        onDelete: removeScreenshot,
        onClose: handleClosePreview,
      }}
      editor={editor}
      failedSubmission={
        failedSubmission
          ? {
              text:
                failedSubmission.text || TEXT.actions.automaticQuestionFallback,
              disabled: isSubmitting,
              retryUnavailable: failedSubmission.retryUnavailable,
              retry: () => {
                void retryFailedSubmission();
              },
              discard: () => {
                void discardFailedSubmission();
              },
            }
          : undefined
      }
      capturePanel={{
        visible: showCapturePanel,
        props: capturePanelProps,
      }}
    />
  );
}
