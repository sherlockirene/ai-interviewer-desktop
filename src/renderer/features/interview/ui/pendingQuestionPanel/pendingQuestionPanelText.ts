// pendingQuestionPanelText defines UI copy for PendingQuestionPanel.
import { createI18nTextProxy } from 'i18n/proxyText';

const PENDING_QUESTION_PANEL_TEXT_FALLBACK = {
  editor: {
    label: 'Editable Pending Question Text Area',
    placeholder: 'Edit or paste the pending question...',
    initialQuestionPlaceholder: 'Enter or paste a question…',
    ariaLabel: 'Pending question input',
    candidateAnswerDraftLabel: '候选人回答草稿',
    missingActiveCardHint: '请先创建或选择当前问题卡',
  },
  actions: {
    sendAiRequest: 'Send AI request',
    retryPreviousQuestion: 'Retry previous question',
    previousQuestionFailed: 'Previous question was not sent',
    discardFailedQuestion: 'Discard',
    automaticRetryUnavailable: '语音会话已结束；请丢弃此轮后重新提问。',
    automaticQuestionFallback: '语音提问',
    submitForAssessment: '提交并评分',
    commitAndSend: 'Commit and send',
    screenshot: 'Capture screenshot',
    directImage: 'Direct image',
    selectModelFirst: 'Select an AI model first.',
    imageCapabilityUnsupported:
      'This model does not support image input. Use OCR or choose a vision model.',
    imageCapabilityUnknown: 'Image input capability has not been confirmed.',
    reasoningCapabilityUnsupported: 'This model does not support reasoning.',
    reasoningCapabilityUnknown: 'Reasoning capability has not been confirmed.',
    reasoningControlUnknown:
      'This model supports reasoning, but its controls have not been confirmed.',
    capabilityChecking: 'Checking model capabilities…',
    capabilityCheckFailed:
      'Could not check model capabilities. Retry to check again.',
    retryCapabilities: 'Retry capability check',
    ocrThenAsk: 'OCR then ask',
    reasoningMode: '思考模式',
    reasoningCompact: '思考',
    reasoningFixedOn: '思考模式：固定开启',
    reasoningFixedOff: '思考模式：固定关闭',
    localAudioCapture: '捕获己方音频',
    localAudioDevice: '己方音频设备',
    localAudioSelectDevice: '请选择本地麦克风',
    localAudioNoDevice: '暂无可用设备',
    localAudioArmed: '己方音频待捕获',
    localAudioCapturing: '己方音频捕获中',
    localAudioInputDetected: '检测到音频输入',
    localAudioPermissionChecking: 'Checking microphone permission',
    localAudioPermissionReady: 'Microphone permission ready',
    localAudioPermissionRequired: 'Microphone permission is required',
    localAudioPermissionUnavailable: 'Microphone is unavailable',
    localAudioPermissionRequest: 'Allow microphone permission',
    localAudioPermissionOpenSettings: 'Open System Settings',
    localAudioPermissionRetry: 'Check again',
    localAudioPermissionSwitchSource: 'Choose another audio source',
    localAudioPermissionStatusLabels: {
      checking: 'Checking',
      needsVerification: 'Verify source',
      available: 'Ready',
      needsUserAction: 'Action required',
      unavailable: 'Unavailable',
    },
    captureFailed: 'Screenshot capture failed. Try again.',
    ocrProviderNotConfigured:
      'No usable OCR service is selected. Choose one in Settings; local OCR models must be downloaded and deployed first.',
    ocrRecognitionFailed: 'OCR recognition failed. Try again.',
    ocrEmptyResult: 'The screenshot was captured, but no text was recognized.',
    sttStart: 'Start STT listening',
    sttStop: 'Stop STT listening',
    sttListening: '正在聆听',
    partialTranscriptLabel: 'Live partial transcript',
    clear: 'Clear',
    removeScreenshot: 'Remove screenshot',
  },
  modeSwitch: {
    label: 'Question mode',
    direct: {
      label: '直接问图',
      hint: '视觉理解更强',
    },
    ocr: {
      label: 'OCR后提问',
      hint: '稳定可编辑',
    },
  },
  transcript: {
    heading: 'STT Live Transcript Overlay',
    shortcutHint: '←/→ Select • Enter Apply • Esc Ignore',
    status: {
      capturing: 'Listening',
      idle: 'Idle',
      error: 'Error',
    },
  },
  sttActions: {
    overwrite: 'Overwrite',
    merge: 'Merge',
    ignore: 'Ignore',
    undo: 'Undo',
  },
} as const;

export const PENDING_QUESTION_PANEL_TEXT = createI18nTextProxy(
  'interview',
  'pendingQuestionPanel',
  PENDING_QUESTION_PANEL_TEXT_FALLBACK
);
