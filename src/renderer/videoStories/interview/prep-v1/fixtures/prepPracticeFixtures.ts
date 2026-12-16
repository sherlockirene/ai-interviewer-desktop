// E03 专属练习卡数据：同一道题一周内训练 7 次（48→52→58→62→68→73→80），
// 形成稳定上升的成长趋势，供「多次训练」蒙太奇与趋势图聚焦展示。
import type {
  CardGrowthDisplayModel,
  PracticeAttemptDisplayModel,
  PracticeCardDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { buildCardGrowthDisplayModel } from 'renderer/features/reviewPlan/model/cardGrowthMapper';
import { PRACTICE_STT_TRANSCRIPT_STEPS } from '../../../review-plan/workspace-v1/fixtures/practiceCardFixtures';
import { buildStoryReadyReview } from '../../../review-plan/workspace-v1/fixtures/storyReview';
import { ONE_DAY_MS, STORY_NOW } from '../../../review-plan/workspace-v1/fixtures/storyClock';

export const PREP_CARD_ID = 'prep-card-cache';
export const PREP_CARD_TITLE = '缓存一致性：先更新数据库还是先删缓存？';
export const PREP_BASELINE_SCORE = 45;

const SELF_RATING_LABEL = {
  again: '重来',
  hard: '困难',
  good: '掌握',
  easy: '熟练',
} as const;

/** 一周 7 次训练：每次一条数据点，供蒙太奇与趋势图共用。 */
export const PREP_PRACTICE_ROUNDS = [
  { daysAgo: 6, score: 50, selfRating: 'again', note: '机制讲清，数据不足' },
  { daysAgo: 5, score: 55, selfRating: 'again', note: '补上选型依据' },
  { daysAgo: 4, score: 60, selfRating: 'hard', note: '失败路径更完整' },
  { daysAgo: 3, score: 65, selfRating: 'hard', note: '补充监控指标' },
  { daysAgo: 2, score: 70, selfRating: 'good', note: '量化支撑到位' },
  { daysAgo: 1, score: 75, selfRating: 'good', note: '案例逐步充实' },
  { daysAgo: 0, score: 80, selfRating: 'good', note: '稳定提升' },
] as const;

const ANSWER_TEXTS = [
  '先更新数据库，再删缓存，失败就重试。',
  '更新数据库后删除缓存，删除失败进入重试队列。',
  '旁路缓存：先更库再删缓存，失败写入任务表重试。',
  '写路径提交数据库后删缓存，配合对账任务兜底。',
  '按一致性等级选型，用可靠删除与异步补偿控制窗口。',
  '先说明一致性目标，再覆盖正常路径与失败恢复。',
  '明确业务可接受的一致性等级，量化不一致窗口。',
] as const;

const formatDate = (daysAgo: number): string => {
  const date = new Date(STORY_NOW - daysAgo * ONE_DAY_MS);
  return `${date.getUTCMonth() + 1} 月 ${date.getUTCDate()} 日`;
};

/** 历史六次回答（第 1–6 次，旧→新）：均带完整单卡复盘与自评。 */
const attemptsOldestFirst: PracticeAttemptDisplayModel[] =
  PREP_PRACTICE_ROUNDS.slice(0, 6).map((round, index) => ({
    id: `prep-attempt-${index + 1}`,
    label: `第 ${index + 1} 次 · ${formatDate(round.daysAgo)}`,
    status: 'done',
    isCurrent: false,
    answerText: ANSWER_TEXTS[index],
    audioBindings: { questionSource: [], candidateAnswerSource: [] },
    contentVersionLabel: `参考答案版本 ${index + 1}`,
    detailRows: [
      `自评：${SELF_RATING_LABEL[round.selfRating]}`,
      `练习用时：${3 - index * 0.2} 分钟`,
      `AI 总分：${round.score}`,
    ],
    review: buildStoryReadyReview({
      score: round.score,
      generatedAt: STORY_NOW - round.daysAgo * ONE_DAY_MS + 3 * 3_600_000,
      inputHash: `prep-cache-${index + 1}`,
    }),
    selfRating: round.selfRating,
  }));

/** 列表按新→旧排列（mapper 反转后趋势即旧→新）。 */
const historicalAttempts: PracticeAttemptDisplayModel[] = [
  ...attemptsOldestFirst,
].reverse();

/** 今日（第 7 次）回答：作答态尚无复盘，揭晓/评级后带上 80 分复盘。 */
const currentAttempt: PracticeAttemptDisplayModel = {
  id: 'prep-attempt-current',
  label: '第 7 次 · 今天',
  status: 'idle',
  isCurrent: true,
  answerText: '',
  audioBindings: { questionSource: [], candidateAnswerSource: [] },
  contentVersionLabel: '参考答案版本 7',
  detailRows: ['本次回答', '练习用时：1 分 42 秒'],
};

const currentReview = buildStoryReadyReview({
  score: 80,
  generatedAt: STORY_NOW,
  inputHash: 'prep-cache-today',
});

/** 四个操作态共享的基线：作答中、参考答案隐藏、当前回答尚无复盘。 */
const baseFixture: PracticeCardDisplayModel = {
  status: 'ready',
  card: {
    id: PREP_CARD_ID,
    sourceLabel: '后端工程师模拟面试 · 缓存一致性',
    questionText: PREP_CARD_TITLE,
    audioBindings: { questionSource: [], candidateAnswerSource: [] },
    summary:
      '先明确业务能接受的一致性等级，再用旁路缓存、可靠删除和异步补偿控制不一致窗口。',
    keyPoints: [
      '写路径优先提交数据库，再删除缓存，避免旧值被并发读回。',
      '删除失败必须进入可靠消息或任务表，按幂等键持续重试。',
      '用 binlog 订阅、对账任务和指标告警兜底，量化不一致窗口。',
    ],
    explanation:
      '高价值回答应先说明一致性目标与业务代价，再覆盖正常路径、并发竞争、失败恢复与可观测性。',
    contentVersion: 7,
  },
  queueProgress: { current: 1, total: 5, remainingMinutes: 9 },
  referenceVisibility: 'hidden',
  reviewPreference: { generateAiReview: true, canGenerateAiReview: true },
  attemptHistory: {
    selectedAttemptId: currentAttempt.id,
    items: [currentAttempt, ...historicalAttempts],
  },
  speech: {
    mode: 'continuous_session',
    availability: 'available',
    captureStatus: 'idle',
    recognitionStatus: 'idle',
    devices: [
      { id: 'macbook-mic', label: 'MacBook Pro 麦克风', selected: true },
    ],
  },
  rating: { selectedRating: null, canSubmit: false },
  attemptCount: 7,
};

/** 作答定格：语音采集尚未开始、回答为空（STT 由舞台/交互帧驱动）。 */
export const prepPracticeAnsweringFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  attemptHistory: {
    selectedAttemptId: currentAttempt.id,
    items: [{ ...currentAttempt, answerText: '' }, ...historicalAttempts],
  },
  speech: {
    ...baseFixture.speech,
    captureStatus: 'idle',
    recognitionStatus: 'idle',
    partialTranscript: undefined,
  },
};

/** 按 STT 脚本步序生成「实时转写进行中」的展示模型；越界回落作答完成态。 */
export const buildPrepPracticeCapturingFixture = (
  stepIndex: number
): PracticeCardDisplayModel => {
  const step = PRACTICE_STT_TRANSCRIPT_STEPS[stepIndex];
  if (!step) return prepPracticeAnsweringFixture;
  return {
    ...baseFixture,
    attemptHistory: {
      selectedAttemptId: currentAttempt.id,
      items: [
        { ...currentAttempt, answerText: step.answerText },
        ...historicalAttempts,
      ],
    },
    speech: {
      ...baseFixture.speech,
      captureStatus: 'capturing',
      recognitionStatus: 'recognizing',
      partialTranscript: step.partialTranscript,
    },
  };
};

/** 揭晓：参考答案已展示、本次复盘就位（趋势新增今天的 80）。 */
export const prepPracticeRevealedFixture: PracticeCardDisplayModel = {
  ...baseFixture,
  referenceVisibility: 'revealed',
  attemptHistory: {
    selectedAttemptId: currentAttempt.id,
    items: [
      { ...currentAttempt, review: currentReview },
      ...historicalAttempts,
    ],
  },
  rating: {
    selectedRating: null,
    canSubmit: true,
    answerEvidence: 'text',
  },
  attemptCount: 7,
};

/** 评级：标记「掌握」，可保存并回到总览。 */
export const prepPracticeRatedFixture: PracticeCardDisplayModel = {
  ...prepPracticeRevealedFixture,
  rating: {
    selectedRating: 'good',
    canSubmit: true,
    answerEvidence: 'text',
  },
};

/** 蒙太奇用：切到第 N 次历史回答（0-5 为历史，6 为今天评级后）。 */
export const prepPracticeHistoryFixture = (
  roundIndex: number
): PracticeCardDisplayModel => {
  if (roundIndex >= PREP_PRACTICE_ROUNDS.length - 1) {
    return prepPracticeRatedFixture;
  }
  const attempt = attemptsOldestFirst[roundIndex];
  return {
    ...prepPracticeRevealedFixture,
    attemptHistory: {
      selectedAttemptId: attempt.id,
      items: [
        { ...currentAttempt, review: currentReview },
        ...historicalAttempts,
      ],
    },
  };
};

/** 复习前成长详情：趋势含历史 6 个数据点。 */
export const prepCardGrowthBeforeFixture: CardGrowthDisplayModel =
  buildCardGrowthDisplayModel({
    practice: prepPracticeAnsweringFixture,
    baselineScore: PREP_BASELINE_SCORE,
  });

/** 复习后成长详情：趋势新增今天的 80（共 7 个数据点）。 */
export const prepCardGrowthAfterFixture: CardGrowthDisplayModel =
  buildCardGrowthDisplayModel({
    practice: prepPracticeRevealedFixture,
    nextReviewLabel: '3 天后',
    baselineScore: PREP_BASELINE_SCORE,
  });

/**
 * 蒙太奇帧驱动模型：已练习 stage 次 → 趋势只显示前 stage 个点。
 * 视频按帧传 1..7，右侧成长趋势图逐点生长，与「已练习 N 次」严格同步。
 */
export const prepPracticeMontageModel = (
  stage: number
): CardGrowthDisplayModel => {
  const clamped = Math.min(PREP_PRACTICE_ROUNDS.length, Math.max(1, Math.round(stage)));
  if (clamped >= PREP_PRACTICE_ROUNDS.length) {
    return prepCardGrowthAfterFixture;
  }
  const attempts = attemptsOldestFirst.slice(0, clamped);
  const practice: PracticeCardDisplayModel = {
    // 以「已揭晓」为基座：评级控件与趋势图共存，蒙太奇镜头锚点不消失。
    ...prepPracticeRevealedFixture,
    attemptCount: clamped,
    attemptHistory: {
      selectedAttemptId: attempts[attempts.length - 1].id,
      items: [...attempts].reverse(),
    },
  };
  return buildCardGrowthDisplayModel({
    practice,
    baselineScore: PREP_BASELINE_SCORE,
  });
};
