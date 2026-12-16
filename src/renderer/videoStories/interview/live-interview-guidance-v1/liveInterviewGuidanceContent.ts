// E04 专属面试内容与音频证据：独立于其他集的 Story 数据。
import type { CardAudioBindings } from 'renderer/application/domain/replay/audioBindings';
import type { AnswerViewModel } from 'renderer/application/types/InterviewApplicationTypes';
import { CAPTURED_AT, buildSegment } from './liveInterviewData';

export type LiveInterviewGuidanceQuestionId = 'q1' | 'q2' | 'q3';

export const LIVE_INTERVIEW_GUIDANCE_QUESTIONS: Record<
  LiveInterviewGuidanceQuestionId,
  string
> = {
  q1: '大促时缓存还有 1 件，数据库已经是 0，怎么避免超卖？',
  q2: '如果扣减成功，但订单创建超时，重试时怎样避免重复扣减？',
  q3: '如果最终一致性出现延迟，用户看到的库存该怎么处理？',
};

export const LIVE_INTERVIEW_GUIDANCE_ANSWERS: Record<
  LiveInterviewGuidanceQuestionId,
  AnswerViewModel
> = {
  q1: {
    summary:
      '库存扣减只认数据库结果，缓存退到读模型；失败路径必须可重试、可补偿，所有状态都要能追踪到处理完成。',
    keyPoints: [
      '数据库原子扣减：条件更新只允许库存大于 0 成功，并把结果写入订单幂等记录',
      '缓存只做读模型：写库成功后删除缓存，避免旧值覆盖下一次读取',
      '消息消费按订单号去重：重复投递不能再次执行库存扣减',
      '幂等重试与失败补偿：删除失败记录版本、次数和错误，进入可重试队列',
      '补偿任务持续校验：对账库存与缓存状态，异常超过阈值立即告警',
    ],
    explanation:
      '先让数据库用带条件的原子更新完成扣减，只有返回成功才确认库存真的减少；随后删除对应缓存，让缓存只承担读取加速而不是权威判断。消费消息时用订单号或幂等键去重，重复投递只读取原结果，不再执行一次扣减。删除动作遇到超时、网络抖动或版本冲突，就把键、版本、次数和失败原因送入可重试队列，补偿任务持续核对数据库与缓存，直到两边恢复一致；超过阈值时立即告警并保留审计记录。这样超卖风险、旧值覆盖和失败不可见都能被明确控制。',
  },
  q2: {
    summary:
      '扣减与订单创建必须分开幂等，重试先查原结果再补订单状态，任何重放都不能再次减少库存。',
    keyPoints: [
      '扣减请求携带订单幂等键：同一订单重复请求只返回第一次结果',
      '库存扣减成功后持久化结果：记录扣减流水、订单号和业务版本',
      '订单创建超时先查状态：确认已创建、处理中或确实失败',
      '重试只补订单状态：不要把库存操作和订单写入绑成一次重放',
      '超时与回滚可对账：异常订单进入补偿队列并设置告警阈值',
    ],
    explanation:
      '扣减成功而订单创建超时，并不代表库存操作失败。重试前先用订单号和幂等键查询扣减流水，确认第一次请求到底处于成功、处理中还是失败状态；如果库存已经扣减，只补写订单状态或继续等待原请求完成，绝不能重新执行扣减。扣减接口要把业务版本、请求结果和关联订单持久化，重复请求直接返回同一结果。对长时间没有完成的订单进入补偿队列，定期查询权威状态并告警，避免网络重试把一次购买变成多次扣库存。',
  },
  q3: {
    summary:
      '最终一致性延迟时先显式标记同步中，真实扣减仍以数据库为准，超时风险必须暂停并告警。',
    keyPoints: [
      '缓存命中延迟时展示同步中：不把可能过期的库存当成最终数字',
      '关键下单校验数据库：提交前再次确认可售库存与业务版本',
      '异步通知携带版本号：旧事件不能覆盖更新后的缓存结果',
      '延迟超过阈值暂停风险操作：限制继续下单并提示用户稍后重试',
      '对账任务持续修复：记录积压量、恢复时间和异常原因',
    ],
    explanation:
      '最终一致性出现延迟时，界面不应继续展示一个看似准确但可能过期的库存数字，而要明确标记“库存同步中”，让用户知道结果仍在确认。真正下单或扣减前再次读取数据库，并校验库存版本，不能只相信缓存。异步刷新和消息消费都携带版本号，旧事件到达时直接丢弃，避免把新结果覆盖回旧值。延迟超过阈值就暂停高风险操作，积压任务进入补偿队列，持续记录恢复时长、失败原因和对账结果，直到缓存重新追上权威源。',
  },
};

export const LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS: Record<
  LiveInterviewGuidanceQuestionId,
  string
> = {
  q1: '好的，我想想。库存先在数据库扣，缓存只读；还要预扣和补偿……',
  q2: '我想想，先查结果；成功的话就不能再扣，还要保证请求幂等……',
  q3: '我会标记同步中，下单查库，超时暂停并告警。',
};

export const LIVE_INTERVIEW_GUIDANCE_QUESTION_CHAIN: readonly LiveInterviewGuidanceQuestionId[] =
  ['q1', 'q2', 'q3'];

export const cardIdFor = (
  questionId: LiveInterviewGuidanceQuestionId
): string => `e04-story-${questionId}`;

export const audioBindingsFor = (
  questionId: LiveInterviewGuidanceQuestionId
): CardAudioBindings => {
  const questionText = LIVE_INTERVIEW_GUIDANCE_QUESTIONS[questionId];
  const questionOffset =
    LIVE_INTERVIEW_GUIDANCE_QUESTION_CHAIN.indexOf(questionId) * 12000;
  return {
    questionSource: [
      buildSegment({
        segmentId: `e04-story-${questionId}-question`,
        audioParty: 'remote',
        semanticRole: 'question_source',
        durationSec:
          questionId === 'q1' ? 11.8 : questionId === 'q2' ? 7.2 : 10.6,
        effectiveSpeechSec:
          questionId === 'q1' ? 9.6 : questionId === 'q2' ? 5.9 : 8.8,
        text: questionText,
        capturedAt: CAPTURED_AT + questionOffset,
      }),
    ],
    candidateAnswerSource: [
      buildSegment({
        segmentId: `e04-story-${questionId}-answer`,
        audioParty: 'local',
        semanticRole: 'candidate_answer_source',
        durationSec:
          questionId === 'q1' ? 25.4 : questionId === 'q2' ? 16.1 : 20.7,
        effectiveSpeechSec:
          questionId === 'q1' ? 21.8 : questionId === 'q2' ? 13.4 : 17.6,
        text: LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS[questionId],
        capturedAt: CAPTURED_AT + questionOffset + 5000,
      }),
    ],
  };
};

const SUMMARY_END = 0.25;
const KEY_POINTS_END = 0.72;

const fractionClamp = (fraction: number): number =>
  Math.max(0, Math.min(1, fraction));

const textAt = (text: string, fraction: number): string =>
  text.slice(0, Math.round(text.length * fraction));

const keyPointsAt = (
  keyPoints: readonly string[],
  fraction: number
): string[] => {
  if (fraction <= 0) return [];
  if (fraction >= 1) return [...keyPoints];
  const position = keyPoints.length * fraction;
  const completeCount = Math.floor(position);
  const current = keyPoints[completeCount] ?? '';
  return [
    ...keyPoints.slice(0, completeCount),
    current.slice(
      0,
      Math.max(1, Math.round(current.length * (position - completeCount)))
    ),
  ];
};

export const answerFieldStatusAt = (fraction: number) => {
  const safeFraction = fractionClamp(fraction);
  return {
    summary: safeFraction < SUMMARY_END ? 'streaming' : 'done',
    keyPoints:
      safeFraction < SUMMARY_END
        ? 'pending'
        : safeFraction < KEY_POINTS_END
          ? 'streaming'
          : 'done',
    explanation:
      safeFraction < KEY_POINTS_END
        ? 'pending'
        : safeFraction < 1
          ? 'streaming'
          : 'done',
  } as const;
};

export const answerAt = (
  questionId: LiveInterviewGuidanceQuestionId,
  fraction: number
): AnswerViewModel => {
  const answer = LIVE_INTERVIEW_GUIDANCE_ANSWERS[questionId];
  const safeFraction = fractionClamp(fraction);
  if (safeFraction >= 1) return answer;
  if (safeFraction < SUMMARY_END) {
    return {
      ...answer,
      summary: textAt(answer.summary, safeFraction / SUMMARY_END),
      keyPoints: [],
      explanation: '',
    };
  }
  if (safeFraction < KEY_POINTS_END) {
    return {
      ...answer,
      summary: answer.summary,
      keyPoints: keyPointsAt(
        answer.keyPoints,
        (safeFraction - SUMMARY_END) / (KEY_POINTS_END - SUMMARY_END)
      ),
      explanation: '',
    };
  }
  return {
    ...answer,
    summary: answer.summary,
    keyPoints: [...answer.keyPoints],
    explanation: textAt(
      answer.explanation,
      (safeFraction - KEY_POINTS_END) / (1 - KEY_POINTS_END)
    ),
  };
};
