/*
 * Presentation component for MainScreen content.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AboutScreen } from 'renderer/features/about/ui/AboutScreen';
import { LocalModelDownloadStatus } from 'renderer/features/localModels/LocalModelDownloadStatus.container';
import { NotificationHost, StatusBar } from 'renderer/shared/ui';
import { useStatusShortcutHints } from 'renderer/shared/ui/StatusBar/useStatusShortcutHints';
import { resetReplayContentScroll } from './ui/layout/ReplayContentViewport';

import { useSettingsPageActive } from 'renderer/app/SettingsPageNavigationFrame';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { getOcrRuntime } from 'renderer/application/runtime/bootstrap/ocrRuntime';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { OcrImageInput } from 'shared/ocr/types';
import { displayName } from '~/package.json';
import {
  MainScreenContextRegion,
  MainScreenReplayRegion,
} from './MainScreen.regions';
import type { MainScreenViewProps } from './MainScreen.types';
import {
  MAIN_SCREEN_TEXT,
  MainOnboardingFlow,
  MainPendingQuestionBridge,
  MainReplaySidebar,
  MainScreenDialogs,
  MainScreenShell,
  ReplayFloatingControls,
  getPendingSttState,
} from './container';
import { InterviewEmptyGuide } from './ui/InterviewEmptyGuide';
import { NotificationHistoryControl } from './ui/NotificationHistoryControl';
import { isEmptyQaSessionLayout } from './ui/isEmptyQaSessionLayout';
import { InterviewToolbar } from './ui/layout/InterviewToolbar';
import { InterviewToolbarPlacement } from './ui/layout/InterviewToolbarPlacement';
import { MockInterviewPreparation } from './ui/mockInterview/MockInterviewPreparation';
import { MockInterviewSession } from './ui/mockInterview/MockInterviewSession';
import { AudioDeviceContext } from './ui/pendingQuestionPanel/ConnectedAudioDeviceControl';
import { ReplayConfirmationDialog } from './ui/replayReview/ReplayConfirmationDialog';

const TEXT = MAIN_SCREEN_TEXT;

export function MainScreenView({
  state,
  interviewContext,
  accountEntry,
}: MainScreenViewProps) {
  useAiRenderLifecycleDiagnostics('main-screen-view');
  const isSettingsPage = useSettingsPageActive();
  const [isExitConfirmVisible, setIsExitConfirmVisible] = useState(false);
  // Spotlight restart button above exit confirm overlay (same visual language as tour targets)
  useEffect(() => {
    const btn = document.querySelector('[data-testid="tour-restart-button"]');
    if (!btn) return;
    if (isExitConfirmVisible) {
      btn.classList.add('tour-restart-highlight');
    } else {
      btn.classList.remove('tour-restart-highlight');
    }
    return () => {
      btn.classList.remove('tour-restart-highlight');
    };
  }, [isExitConfirmVisible]);
  const selectedSession = state.replayState.viewState.selectedSession;
  const hasSelectedSession = Boolean(selectedSession);
  const isMockSession = Boolean(
    selectedSession &&
      getInterviewSessionKind(selectedSession.metadata) === 'mock'
  );
  const storedDifficulty = selectedSession?.metadata?.mockDifficulty;
  const mockDifficulty =
    storedDifficulty === 'easy' || storedDifficulty === 'challenge'
      ? storedDifficulty
      : 'standard';
  const replayViewState = state.replayState.viewState;
  const mockCards = replayViewState.cards ?? [];
  const latestMockCard = mockCards.reduce<typeof mockCards[number] | undefined>((latest, card) => !latest || card.createdAt > latest.createdAt ? card : latest, undefined);
  const currentMockCard =
    latestMockCard &&
    replayViewState.activeCardDetail?.cardId === latestMockCard.cardId
      ? {
          ...latestMockCard,
          ...replayViewState.activeCardDetail,
          metadata: {
            ...latestMockCard.metadata,
            ...replayViewState.activeCardDetail.metadata,
          },
        }
      : latestMockCard;
  const isMockActive = isMockSession && !selectedSession?.endedAt;
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const beforeSelectSession = useCallback(() => {
    resetReplayContentScroll(contentScrollRef.current);
  }, []);
  const hasReplayReviewArtifacts = Boolean(
    state.overlayViewState.sessionReview ||
      state.overlayViewState.interviewerSessionReview ||
      (replayViewState.reviewStatus &&
        replayViewState.reviewStatus !== 'idle') ||
      replayViewState.reviewProgress ||
      replayViewState.errorMessage
  );
  const fillEmptyReplayWorkspace =
    hasSelectedSession &&
    isEmptyQaSessionLayout({
      cards: state.overlayViewState.cards,
      cardQuery: replayViewState.cardQuery,
      cardsStatus: replayViewState.cardsStatus,
      hasReviewArtifacts: hasReplayReviewArtifacts,
    });
  const isOnboardingActive = useSettingsStore(s => s.isOnboardingActive);
  const dontShowOnStartup = useSettingsStore(s => s.dontShowOnStartup);
  const resetOnboarding = useSettingsStore(s => s.resetOnboarding);
  const onboardingVersion = useSettingsStore(s => s.onboardingVersion);
  const handleDeselectSession = useCallback(() => {
    getInterviewReplayRuntime().service.deselectSession();
  }, []);
  const shortcutHints = useStatusShortcutHints();
  const handleCaptureScreenshot = useCallback(async () => {
    return await window.App?.ocr?.captureScreenshot?.();
  }, []);
  const handleRecognizeScreenshot = useCallback(
    async (input: OcrImageInput) => getOcrRuntime().recognizeScreenshot(input),
    []
  );
  const pendingQuestionPanel = (
    <AudioDeviceContext.Provider
      value={{
        remoteDevices: state.audioDevices,
        locked: state.audioDeviceSelectionDisabled,
        remotePermission: state.otherSourcePermission,
        onRemotePermission: state.requestOtherSourcePermission,
        onRemoteDeviceChange: state.setSelectedAudioDeviceId,
        onRefresh: state.refreshAudioDevices,
        subscribeLocal: window.App?.audioRecording?.onData,
      }}
    >
      <MainPendingQuestionBridge
        overlayViewState={state.overlayViewState}
        runtimeViewState={state.viewState}
        selectedSessionId={
          state.replayState.viewState.selectedSession?.id ?? null
        }
        isInitialQuestion={fillEmptyReplayWorkspace}
        submitInFlight={state.replayState.isPendingSubmitInFlight}
        pendingSttState={getPendingSttState(state.viewState)}
        sttSentenceWindowSec={state.sttSentenceWindowSec}
        sttServiceCapability={state.sttServiceCapability}
        sttExecutionKind={state.sttExecutionKind}
        getSttSessionMode={state.getSttSessionMode}
        canFinalizeCurrentTurn={state.canFinalizeCurrentTurn}
        getSttSessionIdentity={state.getSttSessionIdentity}
        onAutomaticQuestionUnsupported={
          state.notifyAutomaticQuestionUnsupported
        }
        sttControlEnabled={state.sttControlEnabled}
        sttControlHint={state.sttControlHint ?? ''}
        localAudioCaptureEnabled={state.localAudioCaptureEnabled}
        localAudioDeviceId={state.localAudioDeviceId}
        localAudioInputDetected={state.localAudioInputDetected}
        remoteAudioDeviceId={state.selectedAudioDeviceId}
        localAudioDevices={state.localInputDevices}
        localAudioPermission={state.selfSourcePermission}
        onLocalAudioCaptureEnabledChange={state.setLocalAudioCaptureEnabled}
        onLocalAudioDeviceChange={state.setLocalAudioDeviceId}
        onRequestLocalAudioPermission={state.requestSelfSourcePermission}
        onCreateSession={state.replayState.onCreateSession}
        onOverlayAction={state.replayState.onOverlayAction}
        onRuntimeAction={state.handleUserAction}
        onToggleStt={state.quickControlHandlers.onToggleStt}
        onCaptureScreenshot={handleCaptureScreenshot}
        onRecognizeScreenshot={handleRecognizeScreenshot}
        onUndoSttAppend={state.replayState.onUndoSttAppend}
        onResetTranscript={state.replayState.onResetTranscript}
      />
    </AudioDeviceContext.Provider>
  );

  return (
    <MainScreenShell
      navigationKey={replayViewState.selectedSessionId}
      contentLoading={replayViewState.cardsStatus === 'loading'}
      contentScrollRef={contentScrollRef}
      isReplayListCollapsed={state.isReplayListCollapsed}
      sidebarWidthPercent={state.sidebarWidthPercent}
      onSidebarWidthChange={state.setSidebarWidthPercent}
      isFocusModeActive={state.viewMode === 'focus'}
      sidebar={
        <MainReplaySidebar
          onBeforeSelectSession={beforeSelectSession}
          accountEntry={accountEntry}
          isReplayListCollapsed={state.isReplayListCollapsed}
          replayState={state.replayState}
          appNavItems={state.appNavItems}
          updateBadge={state.updateBadge}
          onCollapseReplayList={state.handleCollapseReplayList}
          onNavSelect={state.handleNavSelect}
        />
      }
      replayFloatingOverlay={
        state.isReplayListCollapsed ? (
          <ReplayFloatingControls
            expandLabel={TEXT.replayControls.expand}
            createLabel={TEXT.replayControls.create}
            onExpandReplayList={state.handleExpandReplayList}
            onCreateSession={state.replayState.onReturnHome}
          />
        ) : null
      }
      content={
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          {!isMockActive && <MainScreenContextRegion
            {...interviewContext}
            interviewContextEnabled={interviewContext.interviewContextEnabled || isMockSession}
            hasSelectedSession={hasSelectedSession}
            collapsed={state.interviewContextCollapsed}
            onToggleCollapse={state.setInterviewContextCollapsed}
          />}
          {isMockActive && !currentMockCard && selectedSession && (
            <MockInterviewPreparation
              difficulty={mockDifficulty}
              errorMessage={replayViewState.firstQuestionStatus === 'error' ? replayViewState.firstQuestionErrorMessage : undefined}
              canStart={Boolean(interviewContext.resume?.extractedInfo && interviewContext.jobDescription?.extractedInfo)}
              isStarting={state.replayState.viewState.firstQuestionStatus === 'generating'}
              onStart={() => state.replayState.onGenerateFirstQuestion('')}
              onDifficultyChange={difficulty => {
                return state.replayState.onUpdateSession({
                  metadata: {
                    ...selectedSession.metadata,
                    mockDifficulty: difficulty,
                  },
                });
              }}
            >
              <MainScreenContextRegion {...interviewContext} interviewContextEnabled hasSelectedSession={hasSelectedSession} collapsed={state.interviewContextCollapsed} onToggleCollapse={state.setInterviewContextCollapsed} />
            </MockInterviewPreparation>
          )}
          {isMockActive && currentMockCard && <MockInterviewSession card={currentMockCard} generating={replayViewState.firstQuestionStatus === 'generating'} generationError={replayViewState.firstQuestionStatus === 'error' ? replayViewState.firstQuestionErrorMessage : undefined} onStop={() => state.replayState.onCancelMockAnswer(currentMockCard.interviewId, currentMockCard.cardId)} onSave={(cardId, text) => state.replayState.onUpdateCandidateAnswerForSession(currentMockCard.interviewId, cardId, text)} onSubmit={(cardId, text) => state.replayState.onSubmitMockAnswer(cardId, text, currentMockCard.interviewId)} onEnd={() => state.replayState.onUpdateSessionById(currentMockCard.interviewId, { endedAt: Date.now() })} />}
          {hasSelectedSession && !isMockActive && (
            <MainScreenReplayRegion
              shouldShowHeaderBar={state.shouldShowHeaderBar}
              title={TEXT.title}
              description={TEXT.description}
              className={
                fillEmptyReplayWorkspace
                  ? 'w-full min-h-0 flex-1'
                  : 'w-full min-h-[32rem]'
              }
              session={selectedSession}
              overlayViewState={state.overlayViewState}
              isAlwaysOnTop={state.alwaysOnTop}
              showOverlayWhenEmpty={false}
              interviewContextEnabled={interviewContext.interviewContextEnabled}
              cardQuery={state.replayState.viewState.cardQuery}
              onCardQueryChange={state.replayState.onCardQueryChange}
              onOverlayAction={state.replayState.onOverlayAction}
              onLoadMoreCards={state.replayState.onLoadMoreCards}
              onRuntimeAction={state.handleUserAction}
              onExportSession={state.replayState.onExportSession}
              onEndInterview={interviewContext.onEndInterview}
              onGenerateSessionReview={
                state.replayState.onGenerateSessionReview
              }
              onRetrySessionNarrative={
                state.replayState.onRetrySessionNarrative
              }
              onRetrySessionReview={state.replayState.onRetrySessionReview}
              onRestoreCardReview={state.replayState.onRestoreCardReview}
              onRestoreSessionReview={state.replayState.onRestoreSessionReview}
              firstQuestionStatus={
                state.replayState.viewState.firstQuestionStatus
              }
              firstQuestionErrorMessage={
                state.replayState.viewState.firstQuestionErrorMessage
              }
              onGenerateFirstQuestion={
                state.replayState.onGenerateFirstQuestion
              }
              onRequestSessionReviewCoverage={
                state.replayState.onRequestSessionReviewCoverage
              }
              onRequestCardDelete={state.replayState.onRequestCardDelete}
              onCancelReviewGeneration={
                state.replayState.onCancelReviewGeneration
              }
              audioPlaybackState={state.replayState.replayAudioPlayback}
              reviewStatus={state.replayState.viewState.reviewStatus}
              reviewProgress={state.replayState.viewState.reviewProgress}
              reviewErrorMessage={state.replayState.viewState.errorMessage}
              onUpdateCandidateAnswer={
                state.replayState.onUpdateCandidateAnswer
              }
              onUpdateSession={state.replayState.onUpdateSession}
              onUpdateSessionById={state.replayState.onUpdateSessionById}
              sttBillingSummary={state.sttBillingSummary}
              cardsStatus={state.replayState.viewState.cardsStatus}
              taskController={
                state.replayState.activeTaskController ?? undefined
              }
              viewMode={state.viewMode}
              onViewModeChange={state.setViewMode}
            />
          )}
          {!hasSelectedSession && (
            <InterviewEmptyGuide
              onCreateSession={state.replayState.onCreateSession}
              onCreateMockSession={state.replayState.interviewMode === 'interviewer' ? undefined : state.replayState.onCreateMockSession}
            />
          )}
          {(isOnboardingActive || !dontShowOnStartup) && (
            <MainOnboardingFlow
              key={onboardingVersion}
              openSettings={state.openSettings}
              closeSettings={state.closeSettings}
              onTourRestart={resetOnboarding}
              deselectSession={handleDeselectSession}
              onExitConfirmChange={setIsExitConfirmVisible}
            />
          )}
        </div>
      }
      statusBar={
        <StatusBar
          micState={state.statusModel.micState}
          sttState={state.statusModel.sttState}
          micErrorMessage={state.statusModel.micErrorMessage}
          sttErrorMessage={state.statusModel.sttErrorMessage}
          shortTermMemoryEnabled={state.memoryStatus.shortTermEnabled}
          longTermMemoryState={state.memoryStatus.longTermState}
          longTermMemoryDetail={state.memoryStatus.longTermDetail}
          afterLongTermMemoryStatus={<LocalModelDownloadStatus />}
          hints={shortcutHints}
          onOpenReviewPlans={() => state.handleNavSelect('review')}
          onTourRestart={resetOnboarding}
          showTourRestart={isExitConfirmVisible}
        />
      }
      pendingQuestion={isMockActive ? null : pendingQuestionPanel}
      dialogs={
        <MainScreenDialogs
          activeModal={state.activeModal}
          closeLabel={TEXT.modal.close}
          aboutTitle={TEXT.modal.aboutTitle}
          aboutAria={TEXT.modal.aboutAria}
          aboutTestId={state.modalTestIds.about}
          aboutContent={<AboutScreen showNav={false} isEmbedded={true} />}
          onClose={() => {
            state.setActiveModal(null);
          }}
          replayConfirmationDialog={
            <ReplayConfirmationDialog
              dialog={state.replayState.replayConfirmationDialog}
              onClose={state.replayState.onCloseReplayConfirmationDialog}
              onCompleteMissing={() =>
                state.replayState.onConfirmReplayConfirmationDialog()
              }
              onGenerateDirectly={
                state.replayState.onGenerateReplayConfirmationDirectly
              }
              onConfirmDelete={() =>
                state.replayState.onConfirmReplayConfirmationDialog()
              }
            />
          }
        />
      }
      quickControls={
        !isSettingsPage && <InterviewToolbarPlacement>
          <InterviewToolbar
            title={selectedSession?.title || displayName}
            opacityPercent={state.overlayOpacity}
            isAlwaysOnTop={state.alwaysOnTop}
            onOpacityChange={state.quickControlHandlers.onOpacityChange}
            onToggleAlwaysOnTop={state.quickControlHandlers.onToggleAlwaysOnTop}
            notification={
              <NotificationHistoryControl
                {...state.notificationState}
                onAction={state.handleNotificationAction}
              />
            }
          />
        </InterviewToolbarPlacement>
      }
      notifications={
        <NotificationHost
          messages={isSettingsPage ? [] : state.notificationState.messages}
          currentSessionId={selectedSession?.id}
          isInterviewBusy={state.isInterviewBusy}
          onDismiss={state.notificationState.dismiss}
          onAction={state.handleNotificationAction}
          onPauseAutoDismiss={state.notificationState.pauseAutoDismiss}
          onResumeAutoDismiss={state.notificationState.resumeAutoDismiss}
          onVisibleMessagesChange={state.notificationState.setVisibleMessages}
        />
      }
    />
  );
}
