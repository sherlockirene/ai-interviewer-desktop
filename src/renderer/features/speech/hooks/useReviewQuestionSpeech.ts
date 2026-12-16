// 复习/考试答案揭晓前的自动朗读组合；卡片资产和播放状态由共用服务拥有。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { reportReviewSpeechIssue } from 'renderer/application/domain/reviewPlan/reviewSpeechNotifications';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import {
  type ReviewQuestionSpeechRuntime,
  createReviewQuestionSpeechRuntime,
} from 'renderer/application/runtime/factories/createReviewQuestionSpeechRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  type QuestionSpeechViewState,
  useQuestionSpeech,
} from './useQuestionSpeech';

export interface ReviewQuestionSpeechViewState extends QuestionSpeechViewState {
  autoReadEnabled: boolean;
  onAutoReadChange: (enabled: boolean) => void;
  onRegenerate: () => Promise<void>;
}
interface ReviewQuestionSpeechInput {
  card: { cardId: string; questionText: string } | null;
  visitKey: string;
  queueCardIds: readonly string[];
  queueIndex: number;
  revealed: boolean;
  blocked: boolean;
  createRuntime?: (
    getCardId: () => string | null
  ) => ReviewQuestionSpeechRuntime;
}
/** 每次队列卡片出现只自动读一次；手动重播与明确重建仍可使用。 */
export const useReviewQuestionSpeech = ({
  createRuntime = createReviewQuestionSpeechRuntime,
  ...input
}: ReviewQuestionSpeechInput): ReviewQuestionSpeechViewState => {
  const enabled = useSettingsStore(state => state.ttsAutoReadEnabled !== false);
  const current = useRef(input);
  current.current = input;
  const owner = useRef<ReviewQuestionSpeechRuntime | null>(null);
  const createOwner = useCallback(() => {
    const runtime = createRuntime(() => current.current.card?.cardId ?? null);
    owner.current = runtime;
    playedVisit.current = null;
    return runtime;
  }, [createRuntime]);
  const target = useMemo(
    () =>
      input.card && !input.revealed
        ? {
            scopeKey: input.visitKey,
            questionKey: input.card.cardId,
            intent: { text: input.card.questionText },
          }
        : null,
    [
      input.visitKey,
      input.card?.cardId,
      input.card?.questionText,
      input.revealed,
    ]
  );
  const speech = useQuestionSpeech({
    target,
    blocked: input.blocked,
    createRuntime: createOwner,
  });
  const playedVisit = useRef<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateFailed, setRegenerateFailed] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    if (regenerateFailed || speech.status === 'error') {
      reportReviewSpeechIssue(
        getNotificationRuntime().center,
        regenerateFailed
          ? 'tts_regeneration_failed'
          : speech.errorPhase === 'playback'
            ? 'tts_playback_failed'
            : 'tts_synthesis_failed'
      );
    }
  }, [regenerateFailed, speech.status, speech.errorPhase]);
  useEffect(() => {
    generation.current++;
    setRegenerateFailed(false);
    setRegenerating(false);
    return () => {
      generation.current++;
    };
  }, [input.visitKey, input.revealed]);
  useEffect(() => {
    if (
      !enabled ||
      !target ||
      input.blocked ||
      playedVisit.current === input.visitKey
    )
      return;
    playedVisit.current = input.visitKey;
    void speech.onPlay();
  }, [enabled, target, input.blocked, input.visitKey, speech.onPlay]);
  const windowIds = JSON.stringify(
    input.queueCardIds.slice(input.queueIndex, input.queueIndex + 3)
  );
  useEffect(() => {
    if (enabled && input.card && !input.blocked && !input.revealed)
      void owner.current?.prefetch(JSON.parse(windowIds));
    else owner.current?.stopPrefetch();
  }, [enabled, windowIds, input.card?.cardId, input.blocked, input.revealed]);
  // 切题交给新窗口保留重叠任务；仅离页时整体清理后台工作。
  useEffect(() => () => owner.current?.stopPrefetch(), []);
  return {
    ...speech,
    status: regenerating
      ? 'synthesizing'
      : regenerateFailed
        ? 'error'
        : speech.status,
    autoReadEnabled: enabled,
    onStop: () => {
      generation.current++;
      setRegenerating(false);
      speech.onStop();
    },
    onAutoReadChange: value => {
      playedVisit.current = null;
      if (!value) {
        generation.current++;
        setRegenerating(false);
        speech.onStop();
        owner.current?.stopPrefetch();
      }
      useSettingsStore.setState({ ttsAutoReadEnabled: value });
    },
    onRegenerate: async () => {
      if (!target || input.blocked || regenerating) return;
      const token = generation.current;
      speech.onStop();
      setRegenerating(true);
      setRegenerateFailed(false);
      try {
        await owner.current?.regenerate(target.questionKey);
        if (token === generation.current) await speech.onPlay();
      } catch {
        if (token === generation.current) setRegenerateFailed(true);
      } finally {
        if (token === generation.current) setRegenerating(false);
      }
    },
  };
};
