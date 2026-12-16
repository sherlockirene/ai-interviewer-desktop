// Interview mode shared domain types.

import type { AudioParty } from 'shared/audio/types';

/** 面试运行模式；决定 remote/local 音频进入哪条业务链路。 */
export type InterviewMode = 'interviewee' | 'interviewer';

// 中文：保留原 Renderer 类型入口；音频物理来源的权威定义位于 shared/audio。
export type { AudioParty } from 'shared/audio/types';

/** 音频业务语义；用于决定音频或转写文本绑定到问题还是候选人回答。 */
export type AudioSemanticRole = 'question_source' | 'candidate_answer_source';

/** 实时捕获草稿的业务类型；remote STT 根据模式映射为问题或候选人回答。 */
export type CaptureDraftKind = 'question' | 'candidate_answer';

/** 实时 STT 形成的中性草稿；提交时由模式路由决定写入问题或候选人回答。 */
export type CaptureDraft = {
  /** 草稿 ID；用于 UI 状态和防重入。 */
  id: string;
  /** 草稿业务类型；question 创建问题卡，candidate_answer 写入候选人回答。 */
  kind: CaptureDraftKind;
  /** 草稿文本；来自 remote STT 或用户编辑。 */
  text: string;
  /** 草稿来源；stt 表示语音识别，user 表示用户手动输入或编辑。 */
  source: 'stt' | 'user';
  /** 草稿对应的音频物理来源；阶段 1 只允许 remote 进入实时草稿。 */
  audioParty: AudioParty;
  /** 草稿对应的业务语义。 */
  semanticRole: AudioSemanticRole;
  /** 草稿创建时间。 */
  createdAt: number;
  /** 草稿最后更新时间。 */
  updatedAt: number;
};
