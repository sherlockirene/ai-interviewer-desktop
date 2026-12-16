import type {
  CaptureDraft,
  InterviewMode,
} from '../../interviewMode/interviewModeTypes';

/** 捕获草稿提交所需的最小持久化能力。 */
export type CaptureDraftPersistence = {
  /** 创建问题卡；返回新卡片标识，失败时返回 null。 */
  createCard: (
    /** 目标面试会话 ID。 */
    sessionId: string,
    /** 新卡片的问题文本。 */
    questionText: string
  ) => Promise<{ cardId: string } | null>;
  /** 保存当前卡片的候选人回答。 */
  updateCandidateAnswer: (
    /** 目标面试会话 ID。 */
    sessionId: string,
    /** 提交瞬间的当前卡片 ID。 */
    cardId: string,
    /** 已确认的候选人回答文本。 */
    text: string,
    /** 回答来源；捕获草稿固定使用 capture_draft。 */
    source?: 'manual' | 'capture_draft'
  ) => Promise<void>;
};

/** 捕获草稿提交参数；草稿不保存目标卡，目标在提交瞬间解析。 */
export type CaptureDraftSubmitInput = {
  /** 当前面试模式；决定创建问题卡还是写入候选人回答。 */
  mode: InterviewMode;
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 提交瞬间的当前卡片 ID；仅面试官模式必需。 */
  activeCardId: string | null;
  /** 当前待提交草稿；缺失或空白时不持久化。 */
  draft: CaptureDraft | undefined;
};

/** 捕获草稿提交结果；缺少当前卡时原样返回草稿供 UI 保留。 */
export type CaptureDraftSubmitResult =
  | { kind: 'question_created'; cardId: string }
  | { kind: 'candidate_answer_saved'; cardId: string }
  | { kind: 'missing_active_card'; draft: CaptureDraft }
  | { kind: 'empty_draft' };

/** 按当前模式和提交瞬间的 active card 协调捕获草稿持久化。 */
export class CaptureDraftCoordinator {
  public constructor(
    /** 捕获草稿提交所需的最小持久化依赖。 */
    private readonly persistence: CaptureDraftPersistence
  ) {}

  public async submit(
    /** 本次提交快照；不在异步过程中重新读取可变 UI 状态。 */
    input: CaptureDraftSubmitInput
  ): Promise<CaptureDraftSubmitResult> {
    const text = input.draft?.text.trim() ?? '';
    if (!input.draft || !text) {
      return { kind: 'empty_draft' };
    }

    if (input.mode === 'interviewer') {
      if (!input.activeCardId) {
        return { kind: 'missing_active_card', draft: input.draft };
      }
      await this.persistence.updateCandidateAnswer(
        input.sessionId,
        input.activeCardId,
        text,
        'capture_draft'
      );
      return {
        kind: 'candidate_answer_saved',
        cardId: input.activeCardId,
      };
    }

    const created = await this.persistence.createCard(input.sessionId, text);
    return created
      ? { kind: 'question_created', cardId: created.cardId }
      : { kind: 'empty_draft' };
  }
}
