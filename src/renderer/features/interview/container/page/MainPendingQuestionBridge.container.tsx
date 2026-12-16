// MainPendingQuestionBridge wires top pending question UI to mode-aware actions.
import { memo, useEffect, useRef, useState } from 'react';

import type { AiQuestionInput } from 'lib/ai/types';
import {
  buildPendingSubmitAction,
  buildPendingSubmitUiState,
} from 'renderer/application/domain/interviewMode/pendingSubmitAction';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { PendingSttState } from 'renderer/features/interview/ui/PendingQuestionPanel';
import { PendingQuestionPanel } from 'renderer/features/interview/ui/PendingQuestionPanel';
import type { LocalAudioDeviceOption } from 'renderer/features/interview/ui/pendingQuestionPanel/LocalAudioCaptureControl';
import { PENDING_QUESTION_PANEL_TEXT } from 'renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionPanelText';
import {
  type PendingQuestionFailure,
  createPendingQuestionRecoveryId,
} from 'renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionRecovery';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import { subscribeSttCaptureActivity } from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { OcrImageInput, OcrResult } from 'shared/ocr/types';
import type { SttServiceExecutionKind } from 'shared/stt/providerCapabilities';
import { useAutomaticQuestionCaptureSession } from './useAutomaticQuestionCaptureSession';

export interface MainPendingQuestionBridgeProps {
  /** 复盘悬浮层视图态；提供 pending 文本、面试模式和当前卡。 */
  overlayViewState: InterviewViewState;
  /** 主运行时视图态；提供实时 STT 转写和窗口状态。 */
  runtimeViewState: InterviewViewState;
  /** 当前选中的会话 ID；缺失时截图保存流程会通过 onCreateSession 补建。 */
  selectedSessionId: string | null;
  /** 中文：一次性 Pending 草稿提交是否仍在运行；QA 请求不使用此全局锁。 */
  submitInFlight?: boolean;
  /** 新建空会话时，将输入区明确提示为首题入口。 */
  isInitialQuestion?: boolean;
  /** 已解析的 Pending STT 状态；保持主屏原有状态映射逻辑。 */
  pendingSttState: PendingSttState;
  /** 句窗 STT 默认窗口秒数。 */
  sttSentenceWindowSec?: number;
  /** 中文：当前 Route 选定的 STT Service 能力；用于计算待提交音频窗口长度。 */
  sttServiceCapability?: { maxWindowSec?: number } | null;
  /** 中文：当前冻结 STT Route 的执行形态；面板据此决定展示方式。 */
  sttExecutionKind?: SttServiceExecutionKind | null;
  /** 中文：读取活动会话冻结的模式，不能按 Provider 或设置推断。 */
  getSttSessionMode?: () => string;
  /** 中文：读取活动长会话是否能安全取得当前轮的最终识别文本。 */
  canFinalizeCurrentTurn?: () => boolean;
  /** 中文：读取活动会话身份；STT 停止重开后身份变化。 */
  getSttSessionIdentity?: () => string | null;
  /** 中文：当前 STT 路线不支持自动轮次时，通知消息中心。 */
  onAutomaticQuestionUnsupported?: () => void;
  /** STT 控制是否可用。 */
  sttControlEnabled: boolean;
  /** STT 控制不可用时的提示。 */
  sttControlHint: string;
  /** 是否在下一次 STT Start 时伴随捕获己方音频。 */
  localAudioCaptureEnabled: boolean;
  /** 当前选择的己方音频设备 ID。 */
  localAudioDeviceId: string | null;
  /** 是否已经从己方音频流检测到输入。 */
  localAudioInputDetected: boolean;
  /** remote 主链路音频设备 ID；己方设备不能与它相同。 */
  remoteAudioDeviceId: string | null;
  /** 可选择的己方输入设备列表。 */
  localAudioDevices: LocalAudioDeviceOption[];
  /** 中文：己方来源权限状态；不会承载 Quick Control 对方来源状态。 */
  localAudioPermission?: SttSourcePermissionState;
  /** 更新己方音频捕获开关，仅 armed，不直接开始捕获。 */
  onLocalAudioCaptureEnabledChange: (enabled: boolean) => void;
  /** 更新己方音频设备，仅 armed，不直接开始捕获。 */
  onLocalAudioDeviceChange: (deviceId: string | null) => void;
  /** 中文：请求己方来源权限并重新检测。 */
  onRequestLocalAudioPermission?: () => void | Promise<void>;
  /** 缺少会话时创建会话并返回 ID。 */
  onCreateSession: () => Promise<string | null>;
  /** 中文：派发到 replay overlay；false 表示可恢复失败，其他结果表示动作已受理。 */
  onOverlayAction: (
    /** 已经在发送边界建立后执行的业务动作。 */
    action: InterviewUserAction
  ) => Promise<unknown>;
  /** 派发到主运行时的动作。 */
  onRuntimeAction: (action: InterviewUserAction) => Promise<void>;
  /** 切换 STT 监听状态。 */
  onToggleStt: () => void;
  /** 捕获截图；由外层注入以隔离 OCR/截图 IO。 */
  onCaptureScreenshot: () =>
    | Promise<OcrImageInput | undefined>
    | OcrImageInput
    | undefined;
  /** OCR 识别；由主屏运行时注入，桥接层不创建具体 Provider。 */
  onRecognizeScreenshot?: (input: OcrImageInput) => Promise<OcrResult>;
  /** 撤销 STT append。 */
  onUndoSttAppend?: () => void;
  /** 清理 replay STT 上下文。 */
  onResetTranscript: () => void;
}

/**
 * Pending 区域只比较自己显示和交互所需的字段；回答流的其他字段变化不能触发它重算。
 */
function areMainPendingQuestionBridgePropsEqual(
  previous: MainPendingQuestionBridgeProps,
  next: MainPendingQuestionBridgeProps
): boolean {
  const previousOverlay = previous.overlayViewState;
  const nextOverlay = next.overlayViewState;
  const previousRuntimeStt = previous.runtimeViewState.stt;
  const nextRuntimeStt = next.runtimeViewState.stt;

  return (
    previousOverlay.pendingQuestion === nextOverlay.pendingQuestion &&
    previousOverlay.interviewMode === nextOverlay.interviewMode &&
    previousOverlay.cards?.activeCardId === nextOverlay.cards?.activeCardId &&
    previousOverlay.stt.commitInFlight === nextOverlay.stt.commitInFlight &&
    previousOverlay.stt.commitFailed === nextOverlay.stt.commitFailed &&
    previous.runtimeViewState.stt.operation ===
      next.runtimeViewState.stt.operation &&
    previousRuntimeStt.partialText === nextRuntimeStt.partialText &&
    previousRuntimeStt.finalText === nextRuntimeStt.finalText &&
    previousRuntimeStt.windowBufferedSec === nextRuntimeStt.windowBufferedSec &&
    previousRuntimeStt.windowDurationSec === nextRuntimeStt.windowDurationSec &&
    previous.selectedSessionId === next.selectedSessionId &&
    previous.submitInFlight === next.submitInFlight &&
    previous.isInitialQuestion === next.isInitialQuestion &&
    previous.pendingSttState === next.pendingSttState &&
    previous.sttSentenceWindowSec === next.sttSentenceWindowSec &&
    previous.sttServiceCapability?.maxWindowSec ===
      next.sttServiceCapability?.maxWindowSec &&
    previous.sttExecutionKind === next.sttExecutionKind &&
    previous.getSttSessionMode === next.getSttSessionMode &&
    previous.canFinalizeCurrentTurn === next.canFinalizeCurrentTurn &&
    previous.getSttSessionIdentity === next.getSttSessionIdentity &&
    previous.onAutomaticQuestionUnsupported ===
      next.onAutomaticQuestionUnsupported &&
    previous.sttControlEnabled === next.sttControlEnabled &&
    previous.sttControlHint === next.sttControlHint &&
    previous.localAudioCaptureEnabled === next.localAudioCaptureEnabled &&
    previous.localAudioDeviceId === next.localAudioDeviceId &&
    previous.localAudioInputDetected === next.localAudioInputDetected &&
    previous.remoteAudioDeviceId === next.remoteAudioDeviceId &&
    previous.localAudioDevices === next.localAudioDevices &&
    previous.localAudioPermission === next.localAudioPermission &&
    previous.onLocalAudioCaptureEnabledChange ===
      next.onLocalAudioCaptureEnabledChange &&
    previous.onLocalAudioDeviceChange === next.onLocalAudioDeviceChange &&
    previous.onRequestLocalAudioPermission ===
      next.onRequestLocalAudioPermission &&
    previous.onCreateSession === next.onCreateSession &&
    previous.onOverlayAction === next.onOverlayAction &&
    previous.onRuntimeAction === next.onRuntimeAction &&
    previous.onToggleStt === next.onToggleStt &&
    previous.onCaptureScreenshot === next.onCaptureScreenshot &&
    previous.onRecognizeScreenshot === next.onRecognizeScreenshot &&
    previous.onUndoSttAppend === next.onUndoSttAppend &&
    previous.onResetTranscript === next.onResetTranscript
  );
}

const MainPendingQuestionBridgeContent = ({
  overlayViewState,
  runtimeViewState,
  selectedSessionId,
  submitInFlight = false,
  isInitialQuestion = false,
  pendingSttState,
  sttSentenceWindowSec,
  sttServiceCapability,
  sttExecutionKind,
  getSttSessionMode,
  canFinalizeCurrentTurn,
  getSttSessionIdentity,
  onAutomaticQuestionUnsupported,
  sttControlEnabled,
  sttControlHint,
  localAudioCaptureEnabled,
  localAudioDeviceId,
  localAudioInputDetected,
  remoteAudioDeviceId,
  localAudioDevices,
  localAudioPermission,
  onLocalAudioCaptureEnabledChange,
  onLocalAudioDeviceChange,
  onRequestLocalAudioPermission,
  onCreateSession,
  onOverlayAction,
  onRuntimeAction,
  onToggleStt,
  onCaptureScreenshot,
  onRecognizeScreenshot,
  onUndoSttAppend,
  onResetTranscript,
}: MainPendingQuestionBridgeProps) => {
  const activeCardId = overlayViewState.cards?.activeCardId ?? null;
  const interviewMode = overlayViewState.interviewMode ?? 'interviewee';
  /** 中文：按失败完成顺序保留独立轮次，逐项重试或丢弃。 */
  const [failedSubmissions, setFailedSubmissions] = useState<
    PendingQuestionFailure[]
  >([]);
  const failedSubmission = failedSubmissions[0] ?? null;
  const latestAutomaticTextRef = useRef(runtimeViewState.stt.finalText ?? '');
  latestAutomaticTextRef.current = runtimeViewState.stt.finalText ?? '';
  /** 中文：自动请求创建新卡时只更新恢复目标，不重建音频轮次队列。 */
  const activeCardIdRef = useRef(activeCardId);
  activeCardIdRef.current = activeCardId;
  /** 中文：异步失败回调必须核对当前会话，不能落到切换后的目标。 */
  const selectedSessionIdRef = useRef(selectedSessionId);
  selectedSessionIdRef.current = selectedSessionId;
  const previousTargetRef = useRef({ selectedSessionId, activeCardId });
  const autoQuestionEnabled = useSettingsStore(
    state => state.autoQuestionEnabled
  );
  const autoQuestionSilenceMs = useSettingsStore(
    state => state.autoQuestionSilenceMs
  );
  const automaticDispatchRef = useRef(onOverlayAction);
  automaticDispatchRef.current = onOverlayAction;
  const activeSttSessionMode = getSttSessionMode?.();
  const activeSttSessionIdentity = getSttSessionIdentity?.() ?? null;
  useAutomaticQuestionCaptureSession({
    enabled: autoQuestionEnabled,
    silenceMs: autoQuestionSilenceMs,
    capturing: pendingSttState === 'capturing',
    sessionMode: activeSttSessionMode,
    canFinalizeCurrentTurn: canFinalizeCurrentTurn?.() === true,
    interviewMode,
    hasFailedSubmission: Boolean(failedSubmission),
    sessionKey: `${String(selectedSessionId ?? 'no-session')}:${String(activeSttSessionIdentity ?? 'no-stt-session')}`,
    subscribe: subscribeSttCaptureActivity,
    onUnsupported: () => onAutomaticQuestionUnsupported?.(),
    submit: async () => {
      if (!getSttSessionMode?.()) return false;
      const recovery: PendingQuestionFailure = {
        text: latestAutomaticTextRef.current,
        recoveryId: createPendingQuestionRecoveryId(),
        sttSessionIdentity: getSttSessionIdentity?.() ?? null,
        sourceCardId: activeCardIdRef.current,
        requireFinalizedStt: true,
        forceCreateCard: true,
      };
      const retainFailure = () => {
        const sessionChanged =
          selectedSessionId &&
          selectedSessionIdRef.current &&
          selectedSessionId !== selectedSessionIdRef.current;
        if (
          sessionChanged ||
          activeCardIdRef.current !== recovery.sourceCardId
        ) {
          void automaticDispatchRef.current({
            type: 'DISCARD_REPLAY_AUDIO_EVIDENCE',
            recoveryId: recovery.recoveryId,
          });
          return;
        }
        setFailedSubmissions(current => [...current, recovery]);
      };
      try {
        const result = await automaticDispatchRef.current({
          type: 'AI_REQUEST_ANSWER',
          question: '',
          forceCreateCard: true,
          requireFinalizedStt: true,
          queueWhenBusy: true,
          replayEvidenceRecoveryId: recovery.recoveryId,
          replayEvidenceSttSessionIdentity: recovery.sttSessionIdentity,
          replayEvidenceCardId: recovery.sourceCardId,
        });
        if (result === false) retainFailure();
        return result !== false;
      } catch {
        retainFailure();
        return false;
      }
    },
  });

  useEffect(() => {
    const previous = previousTargetRef.current;
    const sessionChanged = Boolean(
      previous.selectedSessionId &&
        selectedSessionId &&
        previous.selectedSessionId !== selectedSessionId
    );
    const cardChanged = previous.activeCardId !== activeCardId;
    previousTargetRef.current = { selectedSessionId, activeCardId };
    if (!failedSubmission || (!sessionChanged && !cardChanged)) return;
    for (const failure of failedSubmissions) {
      void automaticDispatchRef.current({
        type: 'DISCARD_REPLAY_AUDIO_EVIDENCE',
        recoveryId: failure.recoveryId,
      });
    }
    setFailedSubmissions([]);
  }, [selectedSessionId, activeCardId, failedSubmission, failedSubmissions]);
  const pendingSubmitUiState = buildPendingSubmitUiState({
    mode: interviewMode,
    activeCardId,
    text: {
      modeLabel: PENDING_QUESTION_PANEL_TEXT.editor.candidateAnswerDraftLabel,
      missingActiveCardHint:
        PENDING_QUESTION_PANEL_TEXT.editor.missingActiveCardHint,
      submitForAssessment:
        PENDING_QUESTION_PANEL_TEXT.actions.submitForAssessment,
    },
  });

  const setPendingQuestion = (text: string) =>
    onRuntimeAction({
      type: 'SET_PENDING_QUESTION',
      text,
      source: 'user',
    });

  const handleGetAnswer = async (
    text: string,
    aiInput?: AiQuestionInput,
    recoveryId?: string,
    sttSessionIdentity?: string | null
  ) => {
    const result = buildPendingSubmitAction({
      mode: interviewMode,
      text,
      source: overlayViewState.pendingQuestion?.source,
      activeCardId,
      ...(aiInput ? { aiInput } : {}),
    });
    if (result.action) {
      try {
        const action =
          result.action.type === 'AI_REQUEST_ANSWER'
            ? {
                ...result.action,
                replayEvidenceRecoveryId:
                  recoveryId ?? createPendingQuestionRecoveryId(),
                replayEvidenceSttSessionIdentity:
                  sttSessionIdentity !== undefined
                    ? sttSessionIdentity
                    : (getSttSessionIdentity?.() ?? null),
                replayEvidenceCardId: activeCardId,
              }
            : result.action;
        return await onOverlayAction(action);
      } catch {
        // 发送边界已经提前清理；动作层继续展示具体错误，不回填旧 Pending。
        return false;
      }
    }
  };

  const updateFailedSubmission = (value: PendingQuestionFailure | null) => {
    setFailedSubmissions(current =>
      value
        ? [...current, { ...value, sourceCardId: activeCardId }]
        : current.filter(
            failure => failure.recoveryId !== failedSubmission?.recoveryId
          )
    );
  };

  const retryFailedSubmission = async (failure: PendingQuestionFailure) => {
    if (failure.sourceCardId !== activeCardId) return false;
    if (failure.requireFinalizedStt) {
      return await onOverlayAction({
        type: 'AI_REQUEST_ANSWER',
        question: failure.text,
        forceCreateCard: failure.forceCreateCard ?? true,
        requireFinalizedStt: true,
        replayEvidenceRecoveryId: failure.recoveryId,
        replayEvidenceSttSessionIdentity: failure.sttSessionIdentity,
        replayEvidenceCardId: failure.sourceCardId ?? null,
      });
    }
    return await handleGetAnswer(
      failure.text,
      failure.aiInput,
      failure.recoveryId,
      failure.sttSessionIdentity
    );
  };

  const discardFailedSubmission = async (failure: PendingQuestionFailure) => {
    await onOverlayAction({
      type: 'DISCARD_REPLAY_AUDIO_EVIDENCE',
      recoveryId: failure.recoveryId,
    });
  };
  const displayedFailedSubmission = failedSubmission
    ? {
        ...failedSubmission,
        retryUnavailable: Boolean(
          failedSubmission.requireFinalizedStt &&
            failedSubmission.sttSessionIdentity !==
              (getSttSessionIdentity?.() ?? null)
        ),
      }
    : null;

  const prepareQuestionSend = async (): Promise<void> => {
    /** 中文：本地草稿与应用层边界必须在截图持久化/AI 请求等待前同步清理。 */
    onResetTranscript();
    const expectedTimestamp = overlayViewState.pendingQuestion?.timestamp;
    await onRuntimeAction({
      type: 'PREPARE_PENDING_QUESTION_SEND',
      ...(expectedTimestamp !== undefined ? { expectedTimestamp } : {}),
    });
  };

  return (
    <PendingQuestionPanel
      pendingQuestion={overlayViewState.pendingQuestion}
      selectedSessionId={selectedSessionId}
      onEnsureSessionId={async () => {
        if (selectedSessionId) {
          return selectedSessionId;
        }
        return await onCreateSession();
      }}
      sttState={pendingSttState}
      sttOperation={runtimeViewState.stt.operation ?? 'idle'}
      partialTranscript={runtimeViewState.stt.partialText ?? null}
      finalTranscript={runtimeViewState.stt.finalText ?? null}
      sttWindowBufferedSec={runtimeViewState.stt.windowBufferedSec ?? 0}
      sttWindowDurationSec={
        runtimeViewState.stt.windowDurationSec ??
        sttSentenceWindowSec ??
        sttServiceCapability?.maxWindowSec ??
        60
      }
      sttExecutionKind={sttExecutionKind}
      sttCommitInFlight={overlayViewState.stt.commitInFlight ?? false}
      sttCommitFailed={overlayViewState.stt.commitFailed ?? false}
      sttControlEnabled={sttControlEnabled}
      sttControlHint={sttControlHint}
      localAudioCaptureEnabled={localAudioCaptureEnabled}
      localAudioDeviceId={localAudioDeviceId}
      localAudioInputDetected={localAudioInputDetected}
      remoteAudioDeviceId={remoteAudioDeviceId}
      localAudioDevices={localAudioDevices}
      localAudioPermission={localAudioPermission}
      onLocalAudioCaptureEnabledChange={onLocalAudioCaptureEnabledChange}
      onLocalAudioDeviceChange={onLocalAudioDeviceChange}
      onRequestLocalAudioPermission={onRequestLocalAudioPermission}
      modeLabel={pendingSubmitUiState.modeLabel}
      helperText={pendingSubmitUiState.helperText}
      sendLabel={pendingSubmitUiState.sendLabel}
      initialQuestion={isInitialQuestion}
      submitDisabled={pendingSubmitUiState.submitDisabled}
      submitInFlight={submitInFlight}
      onChange={setPendingQuestion}
      onGetAnswer={handleGetAnswer}
      getSttSessionIdentity={getSttSessionIdentity}
      failedSubmissionState={displayedFailedSubmission}
      onFailedSubmissionChange={updateFailedSubmission}
      onRetryFailedSubmission={retryFailedSubmission}
      onDiscardFailedSubmission={discardFailedSubmission}
      onPrepareQuestionSend={prepareQuestionSend}
      onToggleStt={onToggleStt}
      onCaptureScreenshot={onCaptureScreenshot}
      onRecognizeScreenshot={onRecognizeScreenshot}
      onCommitWindow={() => onRuntimeAction({ type: 'STT_WINDOW_COMMIT' })}
      onPreviewAudio={input => {
        if (input?.mode === undefined && input?.startSeconds === undefined) {
          onRuntimeAction({ type: 'STT_WINDOW_PREVIEW' });
          return;
        }
        onRuntimeAction({
          type: 'STT_WINDOW_PREVIEW',
          mode: input?.mode,
          startSeconds: input?.startSeconds,
        });
      }}
      onDebugRefineNow={() =>
        onRuntimeAction({ type: 'STT_WINDOW_DEBUG_REFINE' })
      }
      onOverwrite={setPendingQuestion}
      onMerge={setPendingQuestion}
      onClear={() => onRuntimeAction({ type: 'DISMISS_PENDING_QUESTION' })}
      onUndo={() => onUndoSttAppend?.()}
      onResetTranscript={() => {
        onResetTranscript();
        onRuntimeAction({ type: 'CLEAR_STT_TRANSCRIPT' });
      }}
    />
  );
};

export const MainPendingQuestionBridge = memo(
  MainPendingQuestionBridgeContent,
  areMainPendingQuestionBridgePropsEqual
);
