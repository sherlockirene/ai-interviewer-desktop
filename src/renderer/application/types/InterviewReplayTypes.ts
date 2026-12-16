// View state types for interview replay UI.

import type {
  InterviewCard,
  InterviewSession,
  ReplayCardDetail,
} from 'shared/interview-replay/types';
import type { BoundAudioTranscriptionState } from '../domain/replay/audioBindings';

export type ReplayLoadStatus =
  | 'idle'
  | 'loading'
  | 'loadingMore'
  | 'ready'
  | 'error';

/** 本轮复盘状态；缺失时按 idle 处理，兼容旧测试夹具和旧持久化快照。 */
export type ReplayReviewStatus = 'idle' | 'generating' | 'ready' | 'error';

/** 面试官空会话首题生成状态；ready 由首张卡片存在表达，无需重复状态。 */
export type InterviewerFirstQuestionStatus = 'idle' | 'generating' | 'error';

/** 中文注释：整轮批处理的可见阶段；UI 只据此展示，不推断业务执行顺序。 */
export type SessionReviewProgressPhase =
  | 'transcribing_audio'
  | 'reviewing_cards'
  | 'generating_session';

/** 中文注释：已成功完成的卡片进度；currentCardIndex 是当前执行卡片的一基序号。 */
export type SessionReviewProgress = {
  /** 当前可见处理阶段。 */
  phase: SessionReviewProgressPhase;
  /** 已成功完成的卡片数量。 */
  completed: number;
  /** 本轮需要汇总的卡片总数。 */
  total: number;
  /** 当前正在处理的卡片一基序号；汇总阶段为空。 */
  currentCardIndex?: number;
  /** 当前卡片正在处理的音频片段一基序号。 */
  currentSegmentIndex?: number;
  /** 当前卡片需要处理的音频片段总数。 */
  currentSegmentTotal?: number;
};

export type InterviewReplayViewState = {
  status: ReplayLoadStatus;
  sessions: InterviewSession[];
  selectedSessionId: string | null;
  selectedSession: InterviewSession | null;
  cards: InterviewCard[];
  cardsTotalCount: number; // NEW: total card count from COUNT(*)
  cardsHasMore: boolean; // NEW: whether there are older cards to load
  sessionsTotalCount: number; // COUNT(*) for session list
  sessionsHasMore: boolean; // whether there are older sessions to load
  activeCardDetail?: ReplayCardDetail | null;
  activeCardDetailStatus?: ReplayLoadStatus;
  cardsStatus: ReplayLoadStatus;
  /** 本轮复盘生成状态；用于驱动“复盘本轮”主按钮和结果面板。 */
  reviewStatus?: ReplayReviewStatus;
  /** 本轮复盘进度；分子是已处理单卡数，分母是本轮卡片总数。 */
  reviewProgress?: SessionReviewProgress;
  /** 面试官模式空会话的首题生成状态。 */
  firstQuestionStatus?: InterviewerFirstQuestionStatus;
  /** 首题生成失败时展示的脱敏错误信息。 */
  firstQuestionErrorMessage?: string;
  /** 绑定音频文件转写任务；供 UI 跨卡片、跨槽位统一禁止重入。 */
  boundAudioTranscription?: BoundAudioTranscriptionState;
  sessionQuery: string;
  cardQuery: string;
  errorMessage?: string;
};
