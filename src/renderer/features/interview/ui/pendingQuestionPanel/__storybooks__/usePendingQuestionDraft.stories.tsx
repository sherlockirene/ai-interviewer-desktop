// Storybook stories for usePendingQuestionDraft hook in context.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PendingQuestionEditor } from '../PendingQuestionEditor';
import { PendingQuestionTranscriptOverlay } from '../PendingQuestionTranscriptOverlay';
import { PENDING_QUESTION_PANEL_TEXT } from '../pendingQuestionPanelText';
import { usePendingQuestionDraft } from '../usePendingQuestionDraft';

const HookDemo = () => {
  const {
    textareaRef,
    sttActionRef,
    draftText,
    liveTranscript,
    activeSttAction,
    textareaHeight,
    isTextareaScrollable,
    hasTranscript,
    trimmedDraft,
    setActiveSttAction,
    handleDraftChange,
    handleGetAnswer,
    handleClearQuestion,
    handleApplySttAction,
    handleTranscriptKeyDown,
  } = usePendingQuestionDraft({
    pendingQuestionText: 'Tell me about a tricky bug you fixed.',
    partialTranscript: 'How did you diagnose',
    finalTranscript: 'the root cause?',
    onChange: () => undefined,
    onGetAnswer: () => undefined,
    onOverwrite: () => undefined,
    onMerge: () => undefined,
    onClear: () => undefined,
    onIgnore: () => undefined,
    onUndo: () => undefined,
    onResetTranscript: () => undefined,
  });

  const handleDraftKeyDown: React.KeyboardEventHandler<
    HTMLTextAreaElement
  > = event => {
    if (event.key === 'Enter' && event.metaKey) {
      event.preventDefault();
      handleGetAnswer();
    }
  };

  return (
    <section className="relative w-130">
      {hasTranscript ? (
        <PendingQuestionTranscriptOverlay
          text={{
            heading: PENDING_QUESTION_PANEL_TEXT.transcript.heading,
            shortcutHint: PENDING_QUESTION_PANEL_TEXT.transcript.shortcutHint,
            status: PENDING_QUESTION_PANEL_TEXT.transcript.status,
            actions: PENDING_QUESTION_PANEL_TEXT.sttActions,
          }}
          statusLabel={PENDING_QUESTION_PANEL_TEXT.transcript.status.capturing}
          liveTranscript={liveTranscript}
          activeSttAction={activeSttAction}
          sttActionRef={sttActionRef}
          onKeyDown={handleTranscriptKeyDown}
          onApplyAction={handleApplySttAction}
          onSelectAction={setActiveSttAction}
        />
      ) : null}
      <PendingQuestionEditor
        text={{
          label: PENDING_QUESTION_PANEL_TEXT.editor.label,
          placeholder: PENDING_QUESTION_PANEL_TEXT.editor.placeholder,
          ariaLabel: PENDING_QUESTION_PANEL_TEXT.editor.ariaLabel,
          sendAiRequestLabel: PENDING_QUESTION_PANEL_TEXT.actions.sendAiRequest,
          commitAndSendLabel: PENDING_QUESTION_PANEL_TEXT.actions.commitAndSend,
          screenshotLabel: PENDING_QUESTION_PANEL_TEXT.actions.screenshot,
          directImageLabel: PENDING_QUESTION_PANEL_TEXT.actions.directImage,
          ocrThenAskLabel: PENDING_QUESTION_PANEL_TEXT.actions.ocrThenAsk,
          reasoningModeLabel: PENDING_QUESTION_PANEL_TEXT.actions.reasoningMode,
          localAudioCaptureLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioCapture,
          localAudioDeviceLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioDevice,
          localAudioSelectDeviceLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioSelectDevice,
          localAudioNoDeviceLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioNoDevice,
          localAudioPermissionChecking:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioPermissionChecking,
          localAudioPermissionReady:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioPermissionReady,
          localAudioPermissionRequired:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioPermissionRequired,
          localAudioPermissionUnavailable:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioPermissionUnavailable,
          localAudioPermissionRequest:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioPermissionRequest,
          localAudioPermissionOpenSettings:
            PENDING_QUESTION_PANEL_TEXT.actions
              .localAudioPermissionOpenSettings,
          localAudioPermissionRetry:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioPermissionRetry,
          localAudioPermissionSwitchSource:
            PENDING_QUESTION_PANEL_TEXT.actions
              .localAudioPermissionSwitchSource,
          localAudioPermissionStatusLabels:
            PENDING_QUESTION_PANEL_TEXT.actions
              .localAudioPermissionStatusLabels,
          localAudioArmedLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioArmed,
          localAudioCapturingLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioCapturing,
          localAudioInputDetectedLabel:
            PENDING_QUESTION_PANEL_TEXT.actions.localAudioInputDetected,
          sttStartLabel: PENDING_QUESTION_PANEL_TEXT.actions.sttStart,
          sttStopLabel: PENDING_QUESTION_PANEL_TEXT.actions.sttStop,
          clearLabel: PENDING_QUESTION_PANEL_TEXT.actions.clear,
        }}
        draftText={draftText}
        textareaRef={textareaRef}
        textareaHeight={textareaHeight}
        isTextareaScrollable={isTextareaScrollable}
        canSubmit={Boolean(trimmedDraft)}
        sttControlEnabled={true}
        isSttCapturing={false}
        onChange={handleDraftChange}
        onKeyDown={handleDraftKeyDown}
        onClear={handleClearQuestion}
        onCaptureScreenshot={() => undefined}
        onToggleStt={() => undefined}
        onGetAnswer={handleGetAnswer}
      />
    </section>
  );
};

const meta = {
  title: 'Renderer/Components/PendingQuestionPanel/usePendingQuestionDraft',
  component: HookDemo,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HookDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
