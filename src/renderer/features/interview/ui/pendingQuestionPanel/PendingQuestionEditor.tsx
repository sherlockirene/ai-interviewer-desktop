// PendingQuestionEditor renders the draft editor controls.

import {
  Camera,
  LoaderCircle,
  MessageCircleX,
  Mic,
  RefreshCw,
  Send,
} from 'lucide-react';
import * as React from 'react';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import type { SttSourcePermissionStatusLabels } from 'renderer/features/stt/model/sttSourcePermissionModel';
import {
  AudioDeviceContext,
  ConnectedAudioDeviceControl,
} from './ConnectedAudioDeviceControl';
import {
  LocalAudioCaptureControl,
  type LocalAudioDeviceOption,
} from './LocalAudioCaptureControl';
import { PendingReasoningToggle } from './PendingReasoningToggle';
import { SttMicLevelIndicator } from './SttMicLevelIndicator';

export interface PendingQuestionEditorText {
  label: string;
  modeLabel?: string;
  placeholder: string;
  ariaLabel: string;
  sendAiRequestLabel: string;
  sendLabel?: string;
  commitAndSendLabel: string;
  screenshotLabel: string;
  directImageLabel: string;
  ocrThenAskLabel: string;
  reasoningModeLabel: string;
  /** 紧凑可见标签；完整状态仍由模式标签、固定标签与 hint 描述。 */
  reasoningCompactLabel?: string;
  /** 中文：固定思考模式的明确状态，由外层能力投影提供文案。 */
  reasoningFixedLabel?: string;
  localAudioCaptureLabel: string;
  localAudioDeviceLabel: string;
  localAudioSelectDeviceLabel: string;
  localAudioNoDeviceLabel: string;
  /** 中文：己方来源权限和实际能力状态文案。 */
  localAudioPermissionChecking: string;
  localAudioPermissionReady: string;
  localAudioPermissionRequired: string;
  localAudioPermissionUnavailable: string;
  localAudioPermissionRequest: string;
  localAudioPermissionOpenSettings: string;
  localAudioPermissionRetry: string;
  localAudioPermissionSwitchSource: string;
  /** 中文：己方来源权限状态的短标签。 */
  localAudioPermissionStatusLabels: SttSourcePermissionStatusLabels;
  localAudioArmedLabel: string;
  localAudioCapturingLabel: string;
  localAudioInputDetectedLabel: string;
  sttStartLabel: string;
  sttStopLabel: string;
  partialTranscriptLabel?: string;
  clearLabel: string;
  helperText?: string;
}

export type PendingScreenshotMode = 'multimodal_direct' | 'ocr_then_text';

export interface PendingQuestionEditorProps {
  text: PendingQuestionEditorText;
  draftText: string;
  provisionalText?: string;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  textareaHeight: number | null;
  isTextareaScrollable: boolean;
  canSubmit: boolean;
  submitDisabled?: boolean;
  /** 发送前置持久化正在进行，阻止重复提交。 */
  isSubmitting?: boolean;
  /** 当前 STT 启停操作；操作期间禁止再次切换。 */
  sttOperation?: 'idle' | 'starting' | 'stopping';
  sttControlEnabled: boolean;
  isSttCapturing: boolean;
  sttControlHint?: string;
  screenshotMode?: PendingScreenshotMode;
  /** 中文：能力与查询状态由公共投影提供，控件不自行推断 Provider。 */
  directImageSupported?: boolean;
  directImageHint?: string;
  ocrAvailable?: boolean;
  ocrHint?: string;
  reasoningHint?: string;
  retryCapabilitiesLabel?: string;
  onRetryCapabilities?: () => void | Promise<void>;
  /** 中文：当前模型是否确认支持 reasoning；未知或不支持时保留禁用入口。 */
  reasoningSupported?: boolean;
  reasoningEnabled?: boolean;
  /** 中文：当前模型 reasoning 固定开启或关闭时，禁用用户切换。 */
  reasoningFixed?: boolean;
  localAudioCaptureEnabled?: boolean;
  localAudioDeviceId?: string | null;
  localAudioInputDetected?: boolean;
  remoteAudioDeviceId?: string | null;
  localAudioDevices?: LocalAudioDeviceOption[];
  /** 中文：己方来源权限状态；不包含对方来源状态。 */
  localAudioPermission?: SttSourcePermissionState;
  /** transcript-only STT 收音电平指示；null/undefined 不渲染。 */
  micIndicator?: {
    /** 0–1 电平，驱动电平条高度。 */
    level: number;
    /** 无障碍标签：正在聆听（实时 STT 单一状态）。 */
    label: string;
  } | null;
  /** 受控强制显示 local 设备浮层（整页定格 story/宣传片用）。 */
  localAudioPanelOpen?: boolean;
  /** 受控展开 local 设备下拉。 */
  localAudioDeviceSelectOpen?: boolean;
  onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onBlur?: () => void;
  onKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement>;
  onClear: () => void;
  onCaptureScreenshot?: () => void | Promise<void>;
  onScreenshotModeChange?: (mode: PendingScreenshotMode) => void;
  onToggleReasoning?: () => void;
  onLocalAudioCaptureEnabledChange?: (enabled: boolean) => void;
  onLocalAudioDeviceChange?: (deviceId: string | null) => void;
  /** 中文：请求己方来源所需系统权限。 */
  onRequestLocalAudioPermission?: () => void | Promise<void>;
  onToggleStt?: () => void;
  onGetAnswer: () => void;
}

export const PendingQuestionEditor = ({
  text,
  draftText,
  provisionalText = '',
  textareaRef,
  textareaHeight,
  isTextareaScrollable,
  canSubmit,
  submitDisabled = false,
  isSubmitting = false,
  sttOperation = 'idle',
  sttControlEnabled,
  isSttCapturing,
  sttControlHint,
  screenshotMode = 'multimodal_direct',
  directImageSupported = true,
  directImageHint,
  ocrAvailable = true,
  ocrHint,
  reasoningHint,
  retryCapabilitiesLabel,
  onRetryCapabilities,
  reasoningSupported = true,
  reasoningEnabled = false,
  reasoningFixed = false,
  localAudioCaptureEnabled = false,
  localAudioDeviceId = null,
  localAudioInputDetected = false,
  remoteAudioDeviceId = null,
  localAudioDevices = [],
  localAudioPermission,
  micIndicator = null,
  localAudioPanelOpen,
  localAudioDeviceSelectOpen,
  onChange,
  onBlur,
  onKeyDown,
  onClear,
  onCaptureScreenshot,
  onScreenshotModeChange,
  onToggleReasoning,
  onLocalAudioCaptureEnabledChange,
  onLocalAudioDeviceChange,
  onRequestLocalAudioPermission,
  onToggleStt,
  onGetAnswer,
}: PendingQuestionEditorProps) => {
  const unifiedAudio = React.useContext(AudioDeviceContext);
  /** 中文：启动阶段已经占用一次 STT 入口，按钮此时承担“取消启动”而不是“再次启动”。 */
  const canCancelSttStart = sttOperation === 'starting';
  /** 中文：只有停止中的短暂阶段禁用按钮，避免用户无法打断卡住的底层准备。 */
  const isSttStopping = sttOperation === 'stopping';
  const isSttTransitioning = sttOperation !== 'idle';
  const sttLabel =
    isSttCapturing || canCancelSttStart
      ? text.sttStopLabel
      : text.sttStartLabel;
  const isSttActive = isSttCapturing || canCancelSttStart;
  const sendLabel = isSttCapturing
    ? text.commitAndSendLabel
    : (text.sendLabel ?? text.sendAiRequestLabel);
  const effectiveCanSubmit = canSubmit && !submitDisabled && !isSubmitting;
  const sttButtonClass = isSttActive
    ? [
        'inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--ui-action)] bg-[var(--ui-action)] p-0',
        'text-[color:var(--ui-action-foreground)] transition-all duration-300 ease-out hover:bg-[var(--ui-action-hover)]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'stt-mic-recording scale-105',
      ].join(' ')
    : [
        'inline-flex h-8 w-8 items-center justify-center rounded-full border border-transparent bg-transparent p-0',
        'text-foreground/70 transition-all duration-300 ease-out hover:bg-muted/50',
        'hover:border-border/60 disabled:cursor-not-allowed disabled:opacity-50',
      ].join(' ');
  const sendButtonClass = effectiveCanSubmit
    ? [
        'rounded-full border border-[var(--ui-action)] bg-[var(--ui-action)] p-2',
        'text-[color:var(--ui-action-foreground)] transition hover:bg-[var(--ui-action-hover)]',
        'disabled:cursor-not-allowed disabled:opacity-60',
      ].join(' ')
    : [
        'rounded-full border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-2',
        'text-[color:var(--ui-text-primary)] transition hover:bg-[var(--ui-surface-raised)]',
        'disabled:cursor-not-allowed disabled:opacity-70',
      ].join(' ');

  const handleFocus = React.useCallback(() => {
    window.App.shortcut.setContext({ focusedArea: 'chatInput' });
    console.debug('[shortcut:context] focusedArea: chatInput');
  }, []);

  const handleBlur = React.useCallback(() => {
    onBlur?.();
    window.App.shortcut.setContext({ focusedArea: 'none' });
    console.debug('[shortcut:context] focusedArea: none');
  }, [onBlur]);

  return (
    <div data-testid="pending-question-editor" className="px-3 pt-2 pb-[7px]">
      {(!unifiedAudio && micIndicator) || text.modeLabel || text.helperText ? (
        <div className="mb-1 flex min-h-4 items-center gap-2 px-1 text-[length:var(--ui-font-size-11px)]">
          {!unifiedAudio && micIndicator ? (
            <SttMicLevelIndicator
              level={micIndicator.level}
              label={micIndicator.label}
            />
          ) : null}
          {text.modeLabel ? (
            <span className="font-medium text-[color:var(--ui-text-primary)]">
              {text.modeLabel}
            </span>
          ) : null}
          {text.helperText ? (
            <span className="text-[color:var(--ui-text-secondary)]">
              {text.helperText}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="flex min-h-[32px] items-center gap-3">
        <div className="relative flex flex-1 items-center">
          <label className="sr-only" htmlFor="pending-question-editor">
            {text.label}
          </label>
          <textarea
            ref={textareaRef}
            id="pending-question-editor"
            value={draftText}
            onChange={onChange}
            onBlur={handleBlur}
            onFocus={handleFocus}
            onKeyDown={onKeyDown}
            placeholder={text.placeholder}
            rows={1}
            aria-label={text.ariaLabel}
            data-testid="pending-question-textarea"
            style={{
              height: textareaHeight ? `${textareaHeight}px` : undefined,
              maxHeight: '200px',
              overflowY: isTextareaScrollable ? 'auto' : 'hidden',
            }}
            className={[
              'pending-composer-textarea ui-field-bare w-full resize-none rounded-md bg-transparent px-1 py-2 pr-9',
              'text-sm font-medium leading-5 text-foreground',
              'placeholder:text-muted-foreground/70 focus:outline-none',
              'custom-scrollbar',
              'minimal',
            ].join(' ')}
          />
          {draftText ? (
            <button
              type="button"
              onClick={onClear}
              aria-label={text.clearLabel}
              data-testid="clear-button"
              className={[
                'absolute right-2 top-1/2 -translate-y-1/2',
                'rounded-full border border-transparent bg-transparent p-1',
                'text-muted-foreground/70 transition hover:bg-muted/40',
                'hover:text-foreground hover:border-border/60',
              ].join(' ')}
            >
              <MessageCircleX size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      {provisionalText ? (
        <output
          data-testid="pending-stt-inline-partial"
          aria-label={text.partialTranscriptLabel ?? text.sttStartLabel}
          aria-live="polite"
          className="block max-h-10 overflow-hidden px-1 pb-1 text-xs italic leading-5 text-[color:var(--ui-text-secondary)]"
        >
          {provisionalText}
        </output>
      ) : null}
      <div
        data-testid="pending-question-toolbar"
        data-screenshot-mode={screenshotMode}
        className="mt-auto flex flex-wrap items-center gap-1.5 pt-[3px]"
      >
        <button
          type="button"
          onClick={onCaptureScreenshot}
          disabled={screenshotMode === 'ocr_then_text' && !ocrAvailable}
          aria-label={text.screenshotLabel}
          title={text.screenshotLabel}
          data-testid="screenshot-button"
          className={[
            'rounded-full border border-transparent bg-transparent p-1.5',
            'text-foreground/70 transition hover:bg-muted/50',
            'hover:text-foreground hover:border-border/60',
          ].join(' ')}
        >
          <Camera size={15} aria-hidden="true" />
        </button>
        <div className="inline-flex items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-border/60 bg-[var(--ui-surface-raised)] p-0.5">
            <button
              type="button"
              onClick={() => {
                onScreenshotModeChange?.('multimodal_direct');
              }}
              className={[
                'rounded-full px-2 py-1 text-[length:var(--ui-font-size-11px)] transition disabled:opacity-40 disabled:cursor-not-allowed',
                screenshotMode === 'multimodal_direct'
                  ? 'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)] shadow-[var(--ui-shadow-sm)] hover:bg-[var(--ui-action-hover)]'
                  : 'text-[color:var(--ui-text-primary)] hover:text-[color:var(--ui-text-primary)]',
              ].join(' ')}
              aria-label={text.directImageLabel}
              disabled={!directImageSupported}
              aria-pressed={screenshotMode === 'multimodal_direct'}
              title={directImageHint ?? text.directImageLabel}
              data-testid="screenshot-mode-direct"
            >
              {text.directImageLabel}
            </button>
            <button
              type="button"
              onClick={() => onScreenshotModeChange?.('ocr_then_text')}
              className={[
                'rounded-full px-2 py-1 text-[length:var(--ui-font-size-11px)] transition disabled:opacity-40 disabled:cursor-not-allowed',
                screenshotMode === 'ocr_then_text'
                  ? 'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)] shadow-[var(--ui-shadow-sm)] hover:bg-[var(--ui-action-hover)]'
                  : 'text-[color:var(--ui-text-primary)] hover:text-[color:var(--ui-text-primary)]',
              ].join(' ')}
              aria-label={text.ocrThenAskLabel}
              disabled={!ocrAvailable}
              aria-pressed={screenshotMode === 'ocr_then_text'}
              title={ocrHint ?? text.ocrThenAskLabel}
              data-testid="screenshot-mode-ocr"
            >
              {text.ocrThenAskLabel}
            </button>
          </div>
          <PendingReasoningToggle
            label={text.reasoningModeLabel}
            compactLabel={text.reasoningCompactLabel ?? text.reasoningModeLabel}
            fixedLabel={text.reasoningFixedLabel}
            supported={reasoningSupported}
            enabled={reasoningEnabled}
            fixed={reasoningFixed}
            hint={reasoningHint}
            onToggle={onToggleReasoning}
          />
          {onRetryCapabilities ? (
            <button
              type="button"
              onClick={() => void onRetryCapabilities()}
              title={retryCapabilitiesLabel}
              aria-label={retryCapabilitiesLabel}
              data-testid="model-capability-retry"
              className="rounded-full p-1 text-muted-foreground hover:text-foreground"
            >
              <RefreshCw size={12} aria-hidden="true" />
            </button>
          ) : null}
          {unifiedAudio ? (
            <ConnectedAudioDeviceControl
              listening={isSttCapturing}
              localEnabled={localAudioCaptureEnabled}
              localDeviceId={localAudioDeviceId}
              remoteDeviceId={remoteAudioDeviceId}
              localDevices={localAudioDevices}
              localPermission={localAudioPermission}
              onLocalPermission={onRequestLocalAudioPermission}
              onLocalEnabledChange={
                onLocalAudioCaptureEnabledChange ?? (() => undefined)
              }
              onLocalDeviceChange={
                onLocalAudioDeviceChange ?? (() => undefined)
              }
            />
          ) : (
            <>
              <LocalAudioCaptureControl
                text={{
                  localAudioCaptureLabel: text.localAudioCaptureLabel,
                  localAudioDeviceLabel: text.localAudioDeviceLabel,
                  localAudioSelectDeviceLabel: text.localAudioSelectDeviceLabel,
                  localAudioNoDeviceLabel: text.localAudioNoDeviceLabel,
                  localAudioPermissionChecking:
                    text.localAudioPermissionChecking,
                  localAudioPermissionReady: text.localAudioPermissionReady,
                  localAudioPermissionRequired:
                    text.localAudioPermissionRequired,
                  localAudioPermissionUnavailable:
                    text.localAudioPermissionUnavailable,
                  localAudioPermissionRequest: text.localAudioPermissionRequest,
                  localAudioPermissionOpenSettings:
                    text.localAudioPermissionOpenSettings,
                  localAudioPermissionRetry: text.localAudioPermissionRetry,
                  localAudioPermissionSwitchSource:
                    text.localAudioPermissionSwitchSource,
                  localAudioPermissionStatusLabels:
                    text.localAudioPermissionStatusLabels,
                }}
                enabled={localAudioCaptureEnabled}
                deviceSelectionDisabled={isSttCapturing || isSttTransitioning}
                selectedDeviceId={localAudioDeviceId}
                remoteDeviceId={remoteAudioDeviceId}
                devices={localAudioDevices}
                onEnabledChange={onLocalAudioCaptureEnabledChange}
                onDeviceChange={onLocalAudioDeviceChange}
                permission={localAudioPermission}
                onRequestPermission={onRequestLocalAudioPermission}
                panelOpen={localAudioPanelOpen}
                deviceSelectOpen={localAudioDeviceSelectOpen}
              />
              {localAudioCaptureEnabled ? (
                <span
                  data-testid="local-audio-capture-status"
                  className="text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-secondary)]"
                >
                  {isSttCapturing && localAudioInputDetected
                    ? text.localAudioInputDetectedLabel
                    : isSttCapturing
                      ? text.localAudioCapturingLabel
                      : text.localAudioArmedLabel}
                </span>
              ) : null}
            </>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleStt}
            disabled={!sttControlEnabled || isSttStopping}
            aria-disabled={!sttControlEnabled || isSttStopping}
            aria-label={sttLabel}
            title={sttControlEnabled ? sttLabel : sttControlHint}
            data-testid="stt-button"
            data-operation={sttOperation}
            className={sttButtonClass}
          >
            {isSttTransitioning ? (
              <LoaderCircle
                data-testid="pending-stt-operation-glyph"
                size={15}
                aria-hidden="true"
                className="animate-spin"
              />
            ) : isSttCapturing ? (
              <span
                data-testid="pending-stt-stop-glyph"
                className="inline-block h-3 w-3 rounded-[2px] bg-[var(--ui-action-foreground)]"
                aria-hidden="true"
              />
            ) : (
              <Mic size={15} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onGetAnswer}
            disabled={!effectiveCanSubmit}
            aria-disabled={!effectiveCanSubmit}
            aria-label={sendLabel}
            title={sendLabel}
            data-testid="send-button"
            data-submitting={isSubmitting ? 'true' : 'false'}
            className={sendButtonClass}
          >
            {isSubmitting ? (
              <LoaderCircle
                size={16}
                aria-hidden="true"
                className="animate-spin"
              />
            ) : (
              <Send size={16} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
