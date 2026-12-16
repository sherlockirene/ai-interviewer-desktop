// 复习专用语音设备与能力型录音控制，不暴露底层 provider。
import { createI18nTextProxy } from 'i18n/proxyText';
import { LoaderCircle, Mic, Radio, RefreshCw, Send, Square } from 'lucide-react';
import * as React from 'react';
import { SttCapturePanel } from 'renderer/features/interview/ui/pendingQuestionPanel/SttCapturePanel';
import { usePendingAutoCommit } from 'renderer/features/interview/ui/pendingQuestionPanel/usePendingAutoCommit';
import { useSttWaveform } from 'renderer/features/interview/ui/pendingQuestionPanel/useSttWaveform';
import { useLocalSttLevelTelemetry } from 'renderer/features/interview/ui/useLocalSttLevelTelemetry';
import { PracticeAutoAnswerContext } from './PracticeAutoAnswerContext';
import type { PracticeSpeechDisplayModel } from '../../model/reviewPlanDisplayModels';

/** 复习语音控制器参数。 */
export interface PracticeSpeechControlsProps {
  disabled?: boolean;
  isStopping?: boolean;
  /** 已按底层 provider 能力归一化的语音展示状态。 */
  speech: PracticeSpeechDisplayModel;
  /** 用户切换本次复习使用的输入设备。 */
  onSelectDevice: (deviceId: string) => void;
  /** 用户开始或结束本次本地录音。 */
  onToggleCapture: () => void;
  /** 用户把已累积的本地音频提交给非实时识别能力。 */
  onSubmitBufferedAudio: () => void;
  /** 用户在能力或设备恢复后重新检测复习语音可用性。 */
  onRetryAvailability: () => void | Promise<void>;
  /** 清空累积模式尚未提交的音频窗口。 */
  onClearBufferedAudio?: () => void;
  /** 播放、暂停或跳转累积音频预览。 */
  onPreviewBufferedAudio?: (input: {
    /** 音频预览动作。 */
    mode: 'play' | 'pause';
    /** 可选的预览起点秒数。 */
    startSeconds?: number;
  }) => void;
  /** 静音达到既有阈值时自动提交当前累积音频。 */
  onAutoSubmitBufferedAudio?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.practiceSpeech', {
  device: 'Review input device',
  autoAnswer: 'Automatic voice input',
  listening: 'Listening, start speaking',
  reading: 'Reading the question, start answering at any time',
  ready: 'Start when you are ready',
  stopped: 'Answering stopped',
  unavailable: 'Microphone unavailable',
  microphone: 'Microphone',
  microphoneSettings: 'Microphone settings',
  chooseMicrophone: 'Choose microphone',
  level: 'Microphone input level',
  startAnswer: 'Start voice input',
  stopAnswer: 'Stop voice input',
  stoppingAnswer: 'Ending voice input…',
  mode: {
    continuous_session: 'Live transcription',
    buffered_submit: 'Record then transcribe',
  },
  explanation: {
    continuous_session:
      'The recognition session stays active until you stop; final text and audio are saved then.',
    buffered_submit:
      'Record and accumulate local audio first, then submit it for recognition.',
  },
  continuousAction: {
    idle: 'Start live transcription',
    capturing: 'Stop live transcription',
    stopped: 'Restart live transcription',
    unavailable: 'Voice unavailable',
    error: 'Retry live transcription',
  },
  bufferedAction: {
    idle: 'Start recording',
    capturing: 'End this recording',
    stopped: 'Continue recording',
    unavailable: 'Recording unavailable',
    error: 'Retry recording',
  },
  submit: 'Submit for transcription',
  retryRecognition: 'Retry transcription',
  recognizing: 'Transcribing',
  segmentUnit: 'segments',
  selectDevice: 'Select input device',
  retryAvailability: 'Detect again',
  noDevice: 'No input device found',
});

/** 按稳定能力模式呈现语音操作，provider 仅留在运行时路由。 */
export const PracticeSpeechControls = (
  /** 当前语音能力与稳定交互回调。 */ {
    speech,
    disabled = false,
    isStopping = false,
    onSelectDevice,
    onToggleCapture,
    onSubmitBufferedAudio,
    onRetryAvailability,
    onClearBufferedAudio,
    onPreviewBufferedAudio,
    onAutoSubmitBufferedAudio,
  }: PracticeSpeechControlsProps
) => {
  const autoAnswer = React.useContext(PracticeAutoAnswerContext);
  const telemetry = useLocalSttLevelTelemetry({});
  const {
    cumulativeWaveform,
    liveWaveform,
    speechActivity,
    stableWaveform,
    pendingWaveform,
  } = useSttWaveform({
    sttState: speech.captureStatus === 'capturing' ? 'capturing' : 'idle',
    sttAudioLevel: telemetry.sttAudioLevel,
    sttSpeechActive: telemetry.sttSpeechActive,
    sttWindowBufferedSec: telemetry.sttWindowBufferedSec,
    sttStableBufferedSec: telemetry.sttStableBufferedSec,
    sttWindowDurationSec: 60,
    sttWaveformBins: telemetry.sttWaveformBins,
    sttRefineState: telemetry.sttRefineState,
  });
  const [detailsExpanded, setDetailsExpanded] = React.useState(false);
  const [deviceOpen, setDeviceOpen] = React.useState(false);
  const [detecting, setDetecting] = React.useState(false);
  const deviceSettingsRef = React.useRef<HTMLDivElement>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsPinned = React.useRef(false);
  const openSettings = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setDeviceOpen(true);
  };
  const closeSettings = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    settingsPinned.current = false;
    setDeviceOpen(false);
  };
  const scheduleCloseSettings = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      if (!settingsPinned.current) setDeviceOpen(false);
    }, 180);
  };
  React.useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);
  React.useEffect(() => {
    if (!deviceOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!deviceSettingsRef.current?.contains(event.target as Node)) closeSettings();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSettings();
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [deviceOpen]);
  const [previewPlaying, setPreviewPlaying] = React.useState(false);
  const [previewPositionSec, setPreviewPositionSec] = React.useState(0);
  const { captureAutoCommitEnabled, setCaptureAutoCommitEnabled } =
    usePendingAutoCommit({
      sttState: speech.captureStatus === 'capturing' ? 'capturing' : 'idle',
      sttCommitInFlight: speech.recognitionStatus === 'recognizing',
      effectiveCaptureBufferedSec: telemetry.sttWindowBufferedSec,
      effectiveSttSpeechActive: telemetry.sttSpeechActive,
      effectiveSttAudioLevel: telemetry.sttAudioLevel,
      sttAutoCommitSilenceMs: 2000,
      onCommitWindow: () => onAutoSubmitBufferedAudio?.(),
    });
  const selectedDevice =
    speech.devices.find(device => device.selected)?.id ?? '';
  const isCapturing = speech.captureStatus === 'capturing';
  const isRecognizing = speech.recognitionStatus === 'recognizing';
  const isCaptureDisabled =
    disabled || isStopping ||
    speech.captureStatus === 'unavailable' ||
    speech.devices.length === 0 ||
    isRecognizing;
  const captureLabel =
    speech.mode === 'continuous_session'
      ? TEXT.continuousAction[speech.captureStatus]
      : TEXT.bufferedAction[speech.captureStatus];
  const canSubmitBufferedAudio =
    speech.mode === 'buffered_submit' &&
    speech.captureStatus === 'stopped' &&
    Boolean(speech.accumulatedAudio?.segmentCount) &&
    !isRecognizing;
  const inputLevel = Number.isFinite(telemetry.sttAudioLevel)
    ? Math.max(0, Math.min(1, telemetry.sttAudioLevel))
    : 0;
  if (autoAnswer && speech.mode === 'continuous_session') {
    return (
      <section className="practice-voice-bar" data-practice-speech-controls>
        <div className="practice-voice-status" aria-live="polite">
          {isStopping
            ? TEXT.stoppingAnswer
            : isCapturing
            ? TEXT.listening
            : speech.captureStatus === 'error'
              ? (speech.statusMessage ?? TEXT.unavailable)
              : speech.availability !== 'available'
                ? TEXT.unavailable
                : autoAnswer.reading
                  ? TEXT.reading
                  : speech.captureStatus === 'stopped'
                    ? TEXT.stopped
                    : TEXT.ready}
          {isCapturing && !isStopping && (
            <span className="practice-voice-level" aria-label={TEXT.level}>
              {[8, 12, 17, 12, 8].map((height, index) => (
                <i
                  key={index}
                  aria-hidden="true"
                  style={{ height: `${3 + (height - 3) * inputLevel}px` }}
                />
              ))}
            </span>
          )}
        </div>
        <div className="practice-voice-actions">
          <div className="practice-voice-settings-wrap" ref={deviceSettingsRef} tabIndex={isCaptureDisabled ? 0 : undefined} aria-label={isCaptureDisabled ? TEXT.microphoneSettings : undefined} onMouseEnter={openSettings} onMouseLeave={scheduleCloseSettings} onFocus={openSettings}>
            {deviceOpen && (
              <div className="practice-voice-popover">
                <strong>{TEXT.microphone}</strong>
                <div className="practice-voice-device-row">
                <select
                  aria-label={TEXT.chooseMicrophone}
                  value={selectedDevice}
                  disabled={isCapturing || !speech.devices.length}
                  onChange={event => { settingsPinned.current = true; onSelectDevice(event.target.value); }}
                >
                  {speech.devices.length ? (
                    speech.devices.map(device => (
                      <option key={device.id} value={device.id}>
                        {device.label}
                      </option>
                    ))
                  ) : (
                    <option value="">{TEXT.noDevice}</option>
                  )}
                </select>
                <button
                  type="button"
                  className="practice-voice-refresh"
                  aria-label={TEXT.retryAvailability}
                  title={TEXT.retryAvailability}
                  disabled={isCapturing || detecting}
                  aria-busy={detecting}
                  onClick={async () => {
                    settingsPinned.current = true;
                    setDetecting(true);
                    try { await onRetryAvailability(); } finally { setDetecting(false); }
                  }}
                >
                  {detecting ? <LoaderCircle size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <RefreshCw size={16} aria-hidden="true" />}
                </button>
                </div>
                <button type="button" role="switch" aria-label={TEXT.autoAnswer} aria-checked={autoAnswer.enabled} onClick={() => { settingsPinned.current = true; autoAnswer.setEnabled(!autoAnswer.enabled); }} className="practice-voice-auto">
                  {TEXT.autoAnswer}
                  <span className="practice-voice-switch"><i /></span>
                </button>
              </div>
            )}
          <button
            type="button"
            className={
              isCapturing
                ? 'practice-voice-button is-capturing'
                : 'practice-voice-button'
            }
            data-toggle-practice-capture
            aria-busy={isStopping}
            aria-label={isStopping ? TEXT.stoppingAnswer : isCapturing ? TEXT.stopAnswer : TEXT.startAnswer}
            title={isStopping ? TEXT.stoppingAnswer : isCapturing ? TEXT.stopAnswer : TEXT.startAnswer}
            disabled={isCaptureDisabled}
            onClick={onToggleCapture}
          >
            {isStopping ? <LoaderCircle size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : isCapturing ? <span className="practice-voice-stop-glyph" aria-hidden="true" /> : <Mic size={16} />}
          </button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section
      className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-3 py-2.5"
      data-practice-speech-controls
      data-practice-speech-availability={speech.availability}
    >
      <div className="flex flex-wrap items-center gap-3">
        {autoAnswer && (
          <button
            type="button"
            role="switch"
            aria-label={TEXT.autoAnswer}
            aria-checked={autoAnswer.enabled}
            onClick={() => autoAnswer.setEnabled(!autoAnswer.enabled)}
          >
            {TEXT.autoAnswer} {autoAnswer.enabled ? '开' : '关'}
          </button>
        )}
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
          <Radio aria-hidden="true" className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-44 flex-1">
          <strong className="text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
            {TEXT.mode[speech.mode]}
          </strong>
          <p className="mt-0.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.explanation[speech.mode]}
          </p>
        </div>

        {speech.mode === 'buffered_submit' && speech.accumulatedAudio ? (
          <span className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]">
            {speech.accumulatedAudio.segmentCount} {TEXT.segmentUnit}
            <span className="mx-1.5 text-[var(--ui-text-subtle)]">·</span>
            {speech.accumulatedAudio.durationLabel}
          </span>
        ) : null}

        <label className="min-w-44">
          <span className="sr-only">{TEXT.device}</span>
          <select
            className="w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] outline-none focus:border-[var(--ui-status-info-border)]"
            data-practice-audio-device
            disabled={isCapturing || speech.devices.length === 0}
            onChange={event => onSelectDevice(event.currentTarget.value)}
            title={TEXT.device}
            value={selectedDevice}
          >
            {speech.devices.length === 0 ? (
              <option value="">{TEXT.selectDevice}</option>
            ) : (
              speech.devices.map(device => (
                <option key={device.id} value={device.id}>
                  {device.label}
                </option>
              ))
            )}
          </select>
        </label>

        <button
          aria-label={TEXT.retryAvailability}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--ui-border)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
          data-retry-practice-speech-availability
          disabled={isCapturing || isRecognizing}
          onClick={onRetryAvailability}
          title={TEXT.retryAvailability}
          type="button"
        >
          <RefreshCw aria-hidden="true" className="h-3 w-3" />
        </button>

        <button
          className={[
            'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[length:var(--ui-font-size-10px)] font-medium transition-colors',
            isCapturing
              ? 'border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]'
              : 'border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)]',
            'disabled:cursor-not-allowed disabled:opacity-45',
          ].join(' ')}
          data-toggle-practice-capture
          aria-busy={isStopping}
          disabled={isCaptureDisabled}
          onClick={onToggleCapture}
          type="button"
        >
          {isStopping ? (
            <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
          ) : isCapturing ? (
            <Square aria-hidden="true" className="h-3 w-3 fill-current" />
          ) : (
            <Mic aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          {isStopping ? TEXT.stoppingAnswer : captureLabel}
        </button>

        {speech.mode === 'buffered_submit' ? (
          <button
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-2.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-success)] disabled:cursor-not-allowed disabled:opacity-40"
            data-submit-practice-audio
            disabled={!canSubmitBufferedAudio}
            onClick={onSubmitBufferedAudio}
            type="button"
          >
            <Send aria-hidden="true" className="h-3 w-3" />
            {isRecognizing
              ? TEXT.recognizing
              : speech.recognitionStatus === 'error'
                ? TEXT.retryRecognition
                : TEXT.submit}
          </button>
        ) : null}
      </div>
      {speech.mode === 'buffered_submit' ? (
        <div className="mt-2 border-t border-[var(--ui-border)] pt-2">
          <SttCapturePanel
            autoCommitEnabled={captureAutoCommitEnabled}
            bufferedSec={telemetry.sttWindowBufferedSec}
            commitFailed={speech.recognitionStatus === 'error'}
            commitInFlight={isRecognizing}
            cumulativeWaveform={cumulativeWaveform}
            detailsExpanded={detailsExpanded}
            level={telemetry.sttAudioLevel}
            liveWaveform={liveWaveform}
            onClear={() => onClearBufferedAudio?.()}
            onPreviewPlayToggle={() => {
              const nextPlaying = !previewPlaying;
              setPreviewPlaying(nextPlaying);
              onPreviewBufferedAudio?.({
                mode: nextPlaying ? 'play' : 'pause',
                startSeconds: previewPositionSec,
              });
            }}
            onPreviewPositionChange={seconds => {
              setPreviewPositionSec(seconds);
              onPreviewBufferedAudio?.({
                mode: previewPlaying ? 'play' : 'pause',
                startSeconds: seconds,
              });
            }}
            onToggleAutoCommit={setCaptureAutoCommitEnabled}
            onToggleDetails={() => setDetailsExpanded(value => !value)}
            pendingWaveform={pendingWaveform}
            previewDurationSec={telemetry.sttWindowBufferedSec}
            previewPlayable={telemetry.sttWindowBufferedSec > 0}
            previewPlaying={previewPlaying}
            previewPositionSec={previewPositionSec}
            refineState={telemetry.sttRefineState}
            sendEnabled={canSubmitBufferedAudio}
            speechActivity={speechActivity}
            stableWaveform={stableWaveform}
            windowSec={60}
          />
        </div>
      ) : null}
    </section>
  );
};
