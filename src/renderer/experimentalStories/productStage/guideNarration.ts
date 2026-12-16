// 中文：统一保存官网导览讲解文案与阅读停留时间。
import type { StageStep } from './stageTimeline';

export interface StageNarration {
  label: string;
  title: string;
  body: string;
}

export const stageNarration: Record<StageStep, StageNarration> = {
  overview: {
    label: '整轮复盘',
    title: '整轮复盘：看整体表现',
    body: '汇总本轮问答评分和五维能力分析，对比每题表现，找出需要优先改进的薄弱项。',
  },
  evidence: {
    label: '单题诊断',
    title: '单题诊断：改进具体回答',
    body: '逐题查看回答评分和改进建议，了解哪里答得好、遗漏了什么，以及下次怎么答。',
  },
  practice: {
    label: '复习计划',
    title: '复习计划：安排后续练习',
    body: '一题一卡管理面试题，结合 AI 分析生成复习计划、自动排期，通过练习和模拟考试巩固掌握。',
  },
};

export function estimateGuideReadingMs(
  title: string,
  body: string,
  action = ''
): number {
  let readableCharacters = 0;
  let punctuationPauses = 0;
  for (const character of `${title}${body}${action}`) {
    if (/[\p{L}\p{N}]/u.test(character)) readableCharacters += 1;
    if (/[，。！？；：、,.!?;:]/u.test(character)) punctuationPauses += 1;
  }
  const readingMs = Math.ceil((readableCharacters / 5.2) * 1000);
  const pauseMs = punctuationPauses * 180;
  return Math.max(4800, Math.min(12500, 1100 + readingMs + pauseMs));
}
