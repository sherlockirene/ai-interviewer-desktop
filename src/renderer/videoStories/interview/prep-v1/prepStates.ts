/**
 * E03「备战下一场」批准状态序列：面试前一周复盘发现短板 → 同一道题按计划多次
 * 训练（第 4 次作答/揭晓/评级 → 练习次数蒙太奇）→ 复习后总览 → 复盘对比
 * （说服力 70→88）→ 面试当天上场。
 */
export const PREP_STORY_STATES = [
  'night-review',
  'practice-queue',
  'practice-answering',
  'practice-revealed',
  'practice-rated',
  'practice-montage',
  'overview-updated',
  'improved-review',
  'interview-ready',
  'interview-listening',
  'interview-streaming',
  'interview-answered',
] as const;

export type PrepStoryState = (typeof PREP_STORY_STATES)[number];
