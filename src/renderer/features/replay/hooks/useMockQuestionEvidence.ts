// 将旧模拟题朗读资产恢复为正式音频证据，界面继续使用现有复盘组件。
import { useEffect, useRef } from 'react';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import { restoreGeneratedQuestionEvidence } from 'renderer/application/domain/replay/audio/restoreGeneratedQuestionEvidence';
import { readAudioBindings } from 'renderer/application/domain/replay/audioBindings';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import { reportReviewSpeechIssue } from 'renderer/application/domain/reviewPlan/reviewSpeechNotifications';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type {
  InterviewSession,
  ReplayCardDetail,
} from 'shared/interview-replay/types';

/** 在模拟面试结束后按需恢复当前题的历史 AI 语音。 */
export function useMockQuestionEvidence(input: {
  /** 当前所选会话。 */ session: InterviewSession | null;
  /** 读取完成的当前题卡。 */ card: ReplayCardDetail | null;
  /** 用户当前选择的卡片，防止详情加载滞后时误写。 */ activeCardId:
    | string
    | null;
  /** 现有题卡绑定服务。 */ service: InterviewReplayService;
  /** 绑定完成后重新读取当前卡片。 */ reload: (
    sessionId: string,
    cardId: string
  ) => Promise<unknown>;
}): void {
  const inFlight = useRef(new Set<string>());
  const current = useRef({
    sessionId: input.session?.id,
    cardId: input.activeCardId,
  });
  current.current = {
    sessionId: input.session?.id,
    cardId: input.activeCardId,
  };
  useEffect(() => {
    const { session, card, service, reload } = input;
    const audio = window.App?.audioRecording;
    const plan = window.App?.reviewPlan;
    if (
      !session?.endedAt ||
      getInterviewSessionKind(session.metadata) !== 'mock' ||
      !card ||
      card.cardId !== input.activeCardId ||
      card.interviewId !== session.id ||
      !audio?.saveGeneratedPlaybackAudio ||
      !plan?.getCardQuestionSpeechHistory
    )
      return;
    const key = `${session.id}:${card.cardId}`;
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    const boundSegmentIds = readAudioBindings(card.metadata).questionSource.map(
      segment => segment.segmentId
    );
    const isCurrent = () =>
      service.getViewState().selectedSessionId === session.id &&
      current.current.sessionId === session.id &&
      current.current.cardId === card.cardId;
    void restoreGeneratedQuestionEvidence({
      sessionId: session.id,
      cardId: card.cardId,
      boundSegmentIds,
      load: plan.getCardQuestionSpeechHistory,
      save: audio.saveGeneratedPlaybackAudio,
      bind: value => service.bindAudioSegment(value),
      isCurrent,
    })
      .then(() => {
        if (isCurrent()) return reload(session.id, card.cardId);
      })
      .catch(() => {
        if (isCurrent())
          reportReviewSpeechIssue(
            getNotificationRuntime().center,
            'tts_evidence_restore_failed'
          );
      })
      .finally(() => {
        inFlight.current.delete(key);
      });
  }, [
    input.session?.id,
    input.session?.endedAt,
    input.card?.cardId,
    input.activeCardId,
    input.service,
    input.reload,
  ]);
}
