// 复习计划评估与证据化诊断契约。

import type { ReviewDataSource } from './commonTypes';

/** 触发一次计划评估的确定性业务原因。 */
export type ReviewPlanEvaluationTriggerCode =
  | 'manual_request'
  | 'repeated_difficulty'
  | 'stage_stagnation'
  | 'queue_overload'
  | 'plan_overdue'
  | 'ai_score_decline'
  | 'ai_coverage_gap'
  | 'progress_checkpoint';

/** 诊断的稳定业务类别；用于展示聚合，不依赖用户可见文案或动态标识。 */
export type ReviewPlanDiagnosisKind =
  | ReviewPlanEvaluationTriggerCode
  | 'ai_insight';

/** 一次计划评估中被程序确认的触发事实。 */
export interface ReviewPlanEvaluationTrigger {
  /** 供程序路由和去重使用的稳定原因码。 */
  code: ReviewPlanEvaluationTriggerCode;
  /** 触发原因需要重点处理、持续观察或仅记录进展。 */
  tone: 'focus' | 'watch' | 'stable';
  /** 支撑触发判断的真实证据。 */
  evidence: ReviewPlanDiagnosisEvidence[];
}

/** 一条复习计划诊断引用的可核对证据。 */
export type ReviewPlanDiagnosisEvidence =
  | {
      /** 证据来自一次真实练习。 */
      kind: 'practice_attempt';
      /** 被引用的练习记录标识。 */
      attemptId: string;
    }
  | {
      /** 证据来自一张计划卡片。 */
      kind: 'card';
      /** 被引用的原子卡片标识。 */
      cardId: string;
    }
  | {
      /** 证据来自一个确定性聚合指标。 */
      kind: 'metric';
      /** 指标的稳定标识。 */
      metricId: string;
      /** 产生诊断时使用的有限数值。 */
      value: number;
    };

/** 计划评估中的一条结构化诊断。 */
export interface ReviewPlanDiagnosis {
  /** 诊断稳定标识。 */
  id: string;
  /** 诊断的稳定业务类别；旧持久化记录缺失时由兼容映射恢复。 */
  kind?: ReviewPlanDiagnosisKind;
  /** 用户可快速理解的诊断结论。 */
  title: string;
  /** 支撑结论并说明影响的简短解释。 */
  detail: string;
  /** 当前结论需要关注、观察或保持。 */
  tone: 'focus' | 'watch' | 'stable';
  /** 当前结论由 AI、聚合算法、调度器或用户产生。 */
  source: ReviewDataSource;
  /** 支撑当前结论的真实引用，不允许只有无来源文案。 */
  evidence: ReviewPlanDiagnosisEvidence[];
}

/** 一次可持久化、可追溯的复习计划评估结果。 */
export interface ReviewPlanEvaluation {
  /** 评估结果唯一标识。 */
  id: string;
  /** 被评估的长期计划。 */
  planId: string;
  /** 评估时读取的不可变计划版本。 */
  planVersionId: string;
  /** 当前评估覆盖的起始时间。 */
  windowStartAt: number;
  /** 当前评估覆盖的结束时间。 */
  windowEndAt: number;
  /** 进入当前评估的真实练习记录。 */
  evaluatedAttemptIds: string[];
  /** 经过来源校验的结构化诊断。 */
  diagnoses: ReviewPlanDiagnosis[];
  /** 本次由自动规则还是用户明确操作发起。 */
  triggerMode: 'automatic' | 'manual';
  /** 本次评估被触发的确定性原因。 */
  triggerReasons: ReviewPlanEvaluationTrigger[];
  /** AI 增强诊断的独立状态；本地诊断不依赖该状态成功。 */
  aiStatus: 'not_requested' | 'pending' | 'ready' | 'partial' | 'failed';
  /** AI 诊断失败时用于重试和通知的稳定错误码。 */
  aiErrorCode?: string;
  /** 存在 AI 诊断时对应的持久化结构化产物。 */
  aiArtifactId?: string;
  /** 防止相同输入重复评估的稳定指纹。 */
  inputFingerprint: string;
  /** 评估结果创建时间。 */
  createdAt: number;
}
