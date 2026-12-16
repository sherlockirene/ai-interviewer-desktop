import 'renderer/__test__/useChineseTestLanguage';
import type {
  PracticeAttempt,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import { describe, expect, it } from 'vitest';
import { buildPracticeSessionDisplayModel } from '../practiceSessionDisplayModel';
import 'renderer/__test__/useChineseTestLanguage';

const card: ReviewPracticeCard = {
  cardId: 'card-1',
  questionText: '如何保证缓存一致性？',
  metadata: {},
  contentVersion: 1,
};

const buildAttempt = (
  /** 本次回答标识。 */ id: string,
  /** 本次回答开始时间。 */ startedAt: number,
  /** 本次回答状态。 */ status: PracticeAttempt['status']
): PracticeAttempt => ({
  id,
  cardId: card.cardId,
  planId: 'plan-1',
  answerText: id,
  audioBindings: [],
  cardSnapshot: {
    cardId: card.cardId,
    contentVersion: card.contentVersion,
    questionText: card.questionText,
    capturedAt: startedAt,
  },
  status,
  startedAt,
});

describe('buildPracticeSessionDisplayModel', () => {
  it('同一卡片以补救项再次入队时使用显式游标展示真实进度', () => {
    const current = buildAttempt('attempt-current', 3, 'draft');

    const result = buildPracticeSessionDisplayModel({
      card,
      planId: 'plan-1',
      queueCardIds: ['card-1', 'card-2', 'card-1'],
      currentQueueIndex: 2,
      currentAttempt: current,
      attempts: [],
      selectedAttemptId: current.id,
      revealed: false,
      generateAiReview: true,
      reviewsByAttemptId: {},
      selectedRating: null,
      speech: {
        mode: 'continuous_session',
        availability: 'available',
        captureStatus: 'idle',
        recognitionStatus: 'idle',
        devices: [],
      },
    });

    expect(result.queueProgress).toMatchObject({ current: 3, total: 3 });
  });

  it('历史查询包含当前草稿时去重并按真实次数标记当前回答', () => {
    const first = buildAttempt('attempt-1', 1, 'completed');
    const second = buildAttempt('attempt-2', 2, 'completed');
    const current = buildAttempt('attempt-current', 3, 'draft');

    const result = buildPracticeSessionDisplayModel({
      card,
      planId: 'plan-1',
      queueCardIds: [card.cardId],
      currentAttempt: current,
      attempts: [first, second, current],
      selectedAttemptId: current.id,
      revealed: true,
      generateAiReview: true,
      reviewsByAttemptId: {},
      selectedRating: null,
      speech: {
        mode: 'continuous_session',
        availability: 'available',
        captureStatus: 'idle',
        recognitionStatus: 'idle',
        devices: [],
      },
    });

    expect(result.attemptHistory.items.map(item => item.id)).toEqual([
      'attempt-current',
      'attempt-2',
      'attempt-1',
    ]);
    expect(result.attemptHistory.items[0]?.label).toBe('第 3 次回答');
    expect(result.attemptCount).toBe(2);
  });

  it('保留真实练习开始时间供成长日历展示', () => {
    const first = buildAttempt('attempt-1', 1_800_000_000_000, 'completed');
    const current = buildAttempt('attempt-current', 1_800_086_400_000, 'draft');

    const result = buildPracticeSessionDisplayModel({
      card,
      planId: 'plan-1',
      queueCardIds: [card.cardId],
      currentAttempt: current,
      attempts: [first, current],
      selectedAttemptId: current.id,
      revealed: true,
      generateAiReview: true,
      reviewsByAttemptId: {},
      selectedRating: null,
      speech: {
        mode: 'continuous_session',
        availability: 'available',
        captureStatus: 'idle',
        recognitionStatus: 'idle',
        devices: [],
      },
    });

    expect(result.attemptHistory.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'attempt-1', startedAt: first.startedAt }),
        expect.objectContaining({
          id: 'attempt-current',
          startedAt: current.startedAt,
        }),
      ])
    );
  });

  it('仅有音频时允许自评但禁用 AI 复盘', () => {
    const current = {
      ...buildAttempt('attempt-current', 3, 'draft'),
      answerText: '',
      audioBindings: [
        {
          segmentId: 'audio-1',
          storageRef: '/tmp/audio.wav',
          durationSec: 4,
          effectiveSpeechSec: 3,
          capturedAt: 3,
          boundAt: 3,
          providerId: 'tencent-asr' as const,
        },
      ],
    };
    const result = buildPracticeSessionDisplayModel({
      card,
      planId: 'plan-1',
      queueCardIds: [card.cardId],
      currentAttempt: current,
      attempts: [],
      selectedAttemptId: current.id,
      revealed: true,
      generateAiReview: true,
      reviewsByAttemptId: {},
      selectedRating: null,
      speech: {
        mode: 'buffered_submit',
        availability: 'available',
        captureStatus: 'stopped',
        recognitionStatus: 'idle',
        devices: [],
      },
    });

    expect(result.reviewPreference).toMatchObject({
      canGenerateAiReview: false,
      generateAiReview: false,
    });
    expect(result.rating.answerEvidence).toBe('audio_only');
  });
});
