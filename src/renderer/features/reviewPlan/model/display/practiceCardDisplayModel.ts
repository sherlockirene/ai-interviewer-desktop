// 问答卡片 Practice 模式的展示模型。

import type { CardAudioBindings } from 'renderer/application/domain/replay/audioBindings';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { PracticeSpeechDisplayModel } from 'renderer/application/domain/reviewPlan/practiceSpeechDisplayModel';
import type { ReviewPlanDisplayStatus } from './commonDisplayModels';

/** Practice 模式复用的卡片内容。 */
export interface PracticeCardContentDisplayModel {
  /** 真实卡片标识。 */
  id: string;
  /** 卡片来源说明。 */
  sourceLabel: string;
  /** 当前问题文本。 */
  questionText: string;
  /** 原卡片的生产音频绑定；问题区只读取 questionSource 槽位。 */
  audioBindings: CardAudioBindings;
  /** 参考答案摘要。 */
  summary?: string;
  /** 参考答案要点。 */
  keyPoints?: string[];
  /** 参考答案解释。 */
  explanation?: string;
  /** 当前卡片内容版本。 */
  contentVersion: number;
}

/** 当前练习队列进度。 */
export interface PracticeQueueProgressDisplayModel {
  /** 当前是队列中的第几张。 */
  current: number;
  /** 当前队列总卡片数。 */
  total: number;
  /** 预计剩余分钟数。 */
  remainingMinutes: number;
}

/** 复习语音展示契约由 application 层定义，此处保持既有出口兼容。 */
export type {
  PracticeAudioDeviceDisplayModel,
  PracticeSpeechDisplayModel,
} from 'renderer/application/domain/reviewPlan/practiceSpeechDisplayModel';

/** 单次练习复盘的生产状态和结果。 */
export type PracticeAttemptReviewDisplayModel = Partial<CardReviewMetadata> & {
  /** 当前 Attempt 的单卡复盘生命周期。 */
  status: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
};

/** 同一卡片的一次回答记录。 */
export interface PracticeAttemptDisplayModel {
  /** 本次练习的稳定标识。 */
  id: string;
  /** Attempt 实际开始时间；用于成长详情的练习活动图。 */
  startedAt?: number;
  /** Docker 中用于辨认练习次数和时间的名称。 */
  label: string;
  /** Docker 复用的稳定视觉状态。 */
  status: 'idle' | 'generating' | 'partial' | 'done' | 'error';
  /** 是否为当前尚可编辑和提交的新 Attempt。 */
  isCurrent: boolean;
  /** 本次实际回答文字。 */
  answerText: string;
  /** 本次回答自己的生产音频绑定。 */
  audioBindings: CardAudioBindings;
  /** 本次回答对应的单卡复盘；缺失表示尚未生成。 */
  review?: PracticeAttemptReviewDisplayModel;
  /** 本次已完成练习的四级自评；草稿或历史缺失记录可为空。 */
  selfRating?: 'again' | 'hard' | 'good' | 'easy';
  /** 本次回答使用的参考答案版本说明。 */
  contentVersionLabel: string;
  /** 自评、练习用时和计划来源等卡片详情。 */
  detailRows: string[];
}

/** 当前卡片的历次回答选择状态。 */
export interface PracticeAttemptHistoryDisplayModel {
  /** 当前展示的 Attempt 标识。 */
  selectedAttemptId: string;
  /** 按新到旧排列且可在 Docker 中切换的回答记录。 */
  items: PracticeAttemptDisplayModel[];
}

/** 揭晓时是否同时生成本次单卡 AI 复盘。 */
export interface PracticeReviewPreferenceDisplayModel {
  /** 默认开启；用户可以在揭晓前取消。 */
  generateAiReview: boolean;
  /** 当前回答文字是否足以发起 AI 复盘。 */
  canGenerateAiReview?: boolean;
  /** AI 复盘不可用时的明确原因。 */
  unavailableReason?: string;
  /** 当前阶段依赖 AI 评分时，解释取消复盘对阶段推进的影响。 */
  stageRequirementNotice?: string;
}

/** 揭晓后允许提交的四级自评。 */
export interface PracticeRatingDisplayModel {
  /** 当前选择的自评；未选择时为空。 */
  selectedRating: 'again' | 'hard' | 'good' | 'easy' | null;
  /** 当前信息是否足够保存完成态 Attempt。 */
  canSubmit: boolean;
  /** 当前练习是否有文字、仅音频或完全没有作答证据。 */
  answerEvidence?: 'text' | 'audio_only' | 'none';
  /** 自评与 AI 判断差异较大时的校准提示。 */
  calibrationMessage?: string;
}

/** 一张问答卡在专注复习中的完整展示输入。 */
export interface PracticeCardDisplayModel {
  /** Practice 页面当前状态。 */
  status: ReviewPlanDisplayStatus;
  /** 复用的问答卡片内容。 */
  card: PracticeCardContentDisplayModel;
  /** 当前计划队列进度。 */
  queueProgress: PracticeQueueProgressDisplayModel;
  /** 参考答案当前隐藏或已揭晓。 */
  referenceVisibility: 'hidden' | 'revealed';
  /** 揭晓前的 AI 复盘选择。 */
  reviewPreference: PracticeReviewPreferenceDisplayModel;
  /** 当前卡片的本次回答与历次回答。 */
  attemptHistory: PracticeAttemptHistoryDisplayModel;
  /** 复习专用语音控制器。 */
  speech: PracticeSpeechDisplayModel;
  /** 本次最终自评状态。 */
  rating: PracticeRatingDisplayModel;
  /** 该卡片过去已完成的练习次数。 */
  attemptCount: number;
  /** 保存、AI 复盘或降级状态说明。 */
  statusMessage?: string;
}
