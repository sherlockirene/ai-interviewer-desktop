// 专注复习正常生命周期的生产级 Story 展示数据。
import type { AudioBindingSegment } from 'renderer/application/domain/replay/audioBindings';
import {
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateReviewScoringCompleteness,
} from 'renderer/application/domain/replay/scoring';
import { candidateCardReviewFixtures } from 'renderer/videoStories/interview/journey-v1/candidateCardReviewFixtures';
import type {
  PracticeAttemptDisplayModel,
  PracticeAttemptReviewDisplayModel,
  PracticeCardDisplayModel,
} from '../../../model/reviewPlanDisplayModels';

/** 构造不包含原始音频内容的生产绑定片段。 */
const buildAudioSegment = (
  /** 音频片段稳定标识。 */ segmentId: string,
  /** 问题来源或候选人回答来源。 */ role:
    | 'question_source'
    | 'candidate_answer_source',
  /** 音频原始时长，单位秒。 */ durationSec: number,
  /** 本机或会议对方的物理来源。 */ party: 'local' | 'remote'
): AudioBindingSegment => ({
  audioParty: party,
  boundAt: 1_784_710_000_000,
  captureConfig: { sampleRate: 16_000 },
  capturedAt: 1_784_709_900_000,
  compactEnabled: true,
  durationSec,
  effectiveSpeechSec: Math.max(1, durationSec - 3),
  outputKind: 'compact',
  processingState: { status: 'ready', version: 1 },
  processingVersion: 1,
  segmentId,
  semanticRole: role,
  storageRef: `practice-audio://${segmentId}`,
  vadEngine: 'silero',
});

const reviewOutput = candidateCardReviewFixtures.medium.output;
const scoringDimensions = Object.fromEntries(
  (
    [
      'relevance',
      'reliability',
      'coverage',
      'substantiation',
      'clarity',
    ] as const
  ).map(id => [
    id,
    {
      evidence: reviewOutput.dimensions[id].evidence,
      score: reviewOutput.dimensions[id].score,
    },
  ])
) as Parameters<typeof buildReviewScoreProfile>[0];
const readyReview: PracticeAttemptReviewDisplayModel = {
  ...reviewOutput,
  generatedAt: 1_784_710_600_000,
  inputCompleteness: 'with_candidate_answer',
  inputHash: 'practice-attempt-history-1',
  insightCompleteness: calculateCandidateInsightCompleteness(reviewOutput),
  scoreProfile: buildReviewScoreProfile(scoringDimensions),
  scoringCompleteness: calculateReviewScoringCompleteness(scoringDimensions),
  status: 'ready',
  version: 2,
};

/** 当前尚未保存的可编辑回答。 */
const currentAttempt: PracticeAttemptDisplayModel = {
  answerText:
    '我会采用 Cache Aside：先更新数据库，再删除缓存。删除失败时写入本地任务表并投递消息，由消费者按业务主键幂等重试；同时订阅 binlog 做最终兜底，并监控补偿积压和缓存脏读时长。',
  audioBindings: {
    candidateAnswerSource: [
      buildAudioSegment(
        'attempt-current-audio',
        'candidate_answer_source',
        78,
        'local'
      ),
    ],
    questionSource: [],
  },
  contentVersionLabel: '参考答案版本 3',
  detailRows: ['当前计划：缓存一致性强化', '本次用时：1 分 42 秒'],
  id: 'attempt-current',
  isCurrent: true,
  label: '本次回答',
  status: 'idle',
};

/** 已完成且具有完整单卡复盘的历史回答。 */
const historicalAttempt: PracticeAttemptDisplayModel = {
  answerText:
    '我会先更新数据库再删除缓存，如果失败就重试；还可以定时检查数据库和缓存是否一致。',
  audioBindings: {
    candidateAnswerSource: [
      buildAudioSegment(
        'attempt-history-audio',
        'candidate_answer_source',
        54,
        'local'
      ),
    ],
    questionSource: [],
  },
  contentVersionLabel: '参考答案版本 2',
  detailRows: ['自评：模糊', '练习用时：2 分 14 秒', 'AI 总分：69'],
  id: 'attempt-history-1',
  isCurrent: false,
  label: '第 4 次 · 7 月 20 日',
  review: readyReview,
  status: 'done',
};

const baseFixture: PracticeCardDisplayModel = {
  attemptCount: 4,
  attemptHistory: {
    items: [currentAttempt, historicalAttempt],
    selectedAttemptId: currentAttempt.id,
  },
  card: {
    audioBindings: {
      candidateAnswerSource: [],
      questionSource: [
        buildAudioSegment(
          'question-audio-20260718-04',
          'question_source',
          24,
          'remote'
        ),
      ],
    },
    contentVersion: 3,
    explanation:
      '这道题不要求给出唯一方案。高价值回答应先说明一致性目标与业务代价，再覆盖正常路径、并发竞争、失败恢复和可观测性；如果业务必须强一致，应明确缓存可能不再适合作为权威读路径。',
    id: 'card-cache-consistency',
    keyPoints: [
      '写路径优先提交数据库，再删除缓存；避免先删缓存后旧值被并发读回。',
      '删除失败必须进入可靠消息或任务表，消费者按幂等键持续重试。',
      '用 binlog 订阅、对账任务和指标告警兜底，量化不一致窗口。',
    ],
    questionText:
      '在高并发场景下，如何设计缓存与数据库的一致性方案？请同时说明失败窗口和补偿机制。',
    sourceLabel: '某节跳动 · 后端工程师模拟面试 · 第 4 题',
    summary:
      '先明确业务能接受的一致性等级，再用旁路缓存、可靠删除和异步补偿控制不一致窗口。',
  },
  queueProgress: { current: 3, remainingMinutes: 16, total: 5 },
  rating: {
    canSubmit: false,
    selectedRating: null,
  },
  referenceVisibility: 'hidden',
  reviewPreference: { generateAiReview: true },
  speech: {
    availability: 'available',
    captureStatus: 'idle',
    devices: [
      { id: 'macbook-mic', label: '内置麦克风', selected: true },
      { id: 'usb-mic', label: '外接麦克风', selected: false },
    ],
    mode: 'continuous_session',
    recognitionStatus: 'idle',
  },
  status: 'ready',
};

/** 长时实时转写下完成试答、尚未揭晓参考答案。 */
export const practiceCardContinuousReadyFixture = baseFixture;

/** 没有文字和音频时揭晓，用户明确选择稍后再答或标记未掌握。 */
export const practiceCardEmptyAnswerRevealedFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  attemptHistory: {
    ...baseFixture.attemptHistory,
    items: [
      {
        ...currentAttempt,
        answerText: '',
        audioBindings: {
          questionSource: [],
          candidateAnswerSource: [],
        },
      },
      historicalAttempt,
    ],
  },
  rating: {
    answerEvidence: 'none',
    canSubmit: false,
    selectedRating: null,
  },
  referenceVisibility: 'revealed',
  reviewPreference: {
    canGenerateAiReview: false,
    generateAiReview: false,
    unavailableReason: '填写回答文字后可生成 AI 复盘',
  },
};

/** 累积本地音频后再提交识别的同一张卡片。 */
export const practiceCardBufferedReadyFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  speech: {
    accumulatedAudio: { durationLabel: '01:18', segmentCount: 2 },
    availability: 'available',
    captureStatus: 'stopped',
    devices: [
      { id: 'usb-mic', label: '外接麦克风', selected: true },
      { id: 'macbook-mic', label: '内置麦克风', selected: false },
    ],
    mode: 'buffered_submit',
    recognitionStatus: 'idle',
  },
};

/** 已揭晓答案，当前 Attempt 的 AI 复盘正在原位生成。 */
export const practiceCardReviewGeneratingFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  attemptHistory: {
    ...baseFixture.attemptHistory,
    items: [
      { ...currentAttempt, review: { status: 'generating' } },
      historicalAttempt,
    ],
  },
  referenceVisibility: 'revealed',
};

/** 已揭晓答案，当前 Attempt 的完整单卡复盘已经生成。 */
export const practiceCardReviewReadyFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  attemptHistory: {
    ...baseFixture.attemptHistory,
    items: [{ ...currentAttempt, review: readyReview }, historicalAttempt],
  },
  rating: {
    calibrationMessage: '自评与 AI 复盘将共同保留，但排期只采用最终自评。',
    canSubmit: true,
    selectedRating: 'good',
  },
  referenceVisibility: 'revealed',
};

/** 揭晓后从 Docker 切换到历史回答及其对应单卡复盘。 */
export const practiceCardHistoricalAttemptFixture: PracticeCardDisplayModel = {
  ...practiceCardReviewReadyFixture,
  attemptHistory: {
    ...practiceCardReviewReadyFixture.attemptHistory,
    selectedAttemptId: historicalAttempt.id,
  },
};

/** 兼容旧 Story 名称，指向复盘完成的揭晓态。 */
export const practiceCardRevealedFixture = practiceCardReviewReadyFixture;
