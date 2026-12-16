// Replay confirmation dialog domain state shared by replay UI entry points.

/** 全局复盘确认对话框承载的数据。 */
export type ReplayConfirmationDialogState =
  | {
      /** 整轮复盘/评分前的单卡覆盖率确认。 */
      kind: 'session_review_coverage';
      /** 当前面试模式；决定对话框标题。 */
      mode: 'interviewee' | 'interviewer';
      /** 当前会话卡片总数。 */
      totalCount: number;
      /** 已有单卡复盘/评分结果的卡片数。 */
      readyCount: number;
      /** 缺少单卡结果的卡片数。 */
      missingCount: number;
      /** 缺少问题或回答文本的卡片 ID。 */
      missingTextCardIds: string[];
      /** 问题文本为空的卡片数。 */
      missingQuestionTextCount: number;
      /** 候选人回答文本为空的卡片数。 */
      missingCandidateAnswerTextCount: number;
      /** 存在对应音频、可尝试补齐的空文本字段数。 */
      audioBackedTextFieldCount: number;
      /** 没有对应音频、无法自动补齐的空文本字段数。 */
      unavailableTextFieldCount: number;
      /** 需要补齐的卡片 ID。 */
      missingCardIds: string[];
      /** 是否允许忽略未完成卡片直接汇总。 */
      canGenerateDirectly: boolean;
    }
  | {
      /** 删除一张复盘卡片前的确认。 */
      kind: 'delete_card';
      /** 待删除卡片 ID。 */
      cardId: string;
      /** 待删除卡片的问题摘要。 */
      questionText: string;
    };
