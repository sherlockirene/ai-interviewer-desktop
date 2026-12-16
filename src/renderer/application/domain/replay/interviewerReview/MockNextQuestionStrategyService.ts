// 模拟面试的复盘、方向决策和独立出题协调。
import type { InterviewCard } from 'shared/interview-replay/types';
import type { CardReviewResult } from '../review/types';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { NextQuestionSuggestionExecutor } from './CandidateAssessmentUseCase';
import { candidateDirectionEvidence, decideQuestionDirection, readConsecutiveFollowUps } from './questionDirectionPolicy';

/** 模拟出题协调器的复用端口。 */
export interface MockNextQuestionStrategyDeps {
  /** 生成或读取已保存的当前题面试者复盘。 */
  reviewCard: (sessionId: string, cardId: string) => Promise<CardReviewResult>;
  /** 复用面试官独立出题与模型适配。 */
  suggestQuestion: NextQuestionSuggestionExecutor['suggestNextQuestion'];
  /** 复盘结束后检查会话与来源回答仍是当前输入。 */
  isCurrent?: (sessionId: string, card: InterviewCard) => Promise<boolean>;
}

/** 保存回答后串行执行复盘、决策和独立出题。 */
export class MockNextQuestionStrategyService {
  constructor(/** 复盘和出题端口。 */ private readonly deps: MockNextQuestionStrategyDeps) {}

  public async prepare(input: {
    /** 当前模拟会话。 */ sessionId: string;
    /** 已保存实际回答的来源题。 */ card: InterviewCard;
    /** 用户选择的面试难度。 */ difficulty: NextQuestionDifficulty;
    /** 来源明确的面试资料。 */ interviewContext?: string;
    /** 来源明确的简历摘要。 */ resumeSummary?: string;
    /** 来源明确的岗位摘要。 */ jobSummary?: string;
    /** 本场已经问过的题目，用于降低重复。 */ askedQuestions?: string[];
    /** 上一次题目与已有问题重复，需要生成不同表述和考察点。 */ avoidRepeatedQuestion?: boolean;
    /** 判断用户是否已主动停止当前生成。 */ isCancelled?: () => boolean;
  }) {
    const answer = input.card.metadata?.candidateAnswerText;
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('candidate_answer_required');
    const review = await this.deps.reviewCard(input.sessionId, input.card.cardId);
    if (input.isCancelled?.()) throw new Error('mock_cancelled');
    if (this.deps.isCurrent && !(await this.deps.isCurrent(input.sessionId, input.card))) throw new Error('mock_answer_changed');
    if (input.isCancelled?.()) throw new Error('mock_cancelled');
    const decision = decideQuestionDirection({ answer, evidence: candidateDirectionEvidence(review), consecutiveFollowUps: readConsecutiveFollowUps(input.card.metadata) });
    if (decision.status !== 'ready') throw new Error('question_direction_uncertain');
    const delivery = await this.deps.suggestQuestion({
      sessionId: input.sessionId,
      cardId: input.card.cardId,
      questionText: input.card.questionText,
      candidateAnswerText: answer,
      referenceAnswer: { summary: input.card.summary ?? '', keyPoints: input.card.keyPoints ?? [], explanation: input.card.explanation ?? '' },
      nextQuestionIntent: decision.direction,
      questionContext: { difficulty: input.difficulty, evaluationSummary: [review.overall?.summary, decision.target ? `本次考察目标：${decision.target}` : ''].filter(Boolean).join('\n'), ...(input.avoidRepeatedQuestion ? { avoidRepeatedQuestion: true } : {}), ...(input.askedQuestions?.length ? { askedQuestions: input.askedQuestions } : {}) },
      ...(input.interviewContext ? { interviewContext: input.interviewContext } : {}),
      ...(input.resumeSummary ? { resumeSummary: input.resumeSummary } : {}),
      ...(input.jobSummary ? { jobSummary: input.jobSummary } : {}),
    });
    return { ...decision, delivery };
  }
}
