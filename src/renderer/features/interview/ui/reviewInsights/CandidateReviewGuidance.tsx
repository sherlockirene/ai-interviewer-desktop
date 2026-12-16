// 面试者单卡复盘的诊断与答题改进展示。
import { createI18nTextProxy } from 'i18n/proxyText';

/** 面试者对当前回答的分层诊断。 */
export interface CandidateReviewDiagnosis {
  /** 当前回答最值得保留的表现。 */
  strongestPoint: string;
  /** 对结果影响最大的一个缺口。 */
  mainGap: string;
  /** 联系各维度表现的简短分数解释。 */
  scoreRationale: string;
}

/** 面试者下一次可直接使用的答题改进路径。 */
export interface CandidateImprovementPlan {
  /** 最优先完成的改进动作。 */
  priorityAction: string;
  /** 建议采用的 2–3 步答题结构。 */
  answerStructure: string[];
  /** 可借鉴但不应还原成虚构经历的改写示例。 */
  improvedExample: string;
}

/** CandidateReviewGuidance 的展示参数。 */
export interface CandidateReviewGuidanceProps {
  /** 当前回答的分层诊断。 */
  diagnosis: CandidateReviewDiagnosis;
  /** 下一次回答的可执行改进路径。 */
  improvementPlan: CandidateImprovementPlan;
}

const CANDIDATE_GUIDANCE_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.guidance',
  {
    answerStructure: '答题结构',
    improvedExample: '改写示例',
    mainGap: '关键缺口',
    priorityAction: '优先改进',
    scoreRationale: '为什么是这个结果',
    strongestPoint: '最值得保留',
  }
);

/** 以紧凑教练视图展示诊断、结构和改写示例。 */
export const CandidateReviewGuidance = ({
  diagnosis,
  improvementPlan,
}: CandidateReviewGuidanceProps) => (
  <div className="min-w-0 space-y-2.5" data-candidate-review-guidance>
    <div className="grid min-w-0 gap-2 sm:grid-cols-2">
      <article className="min-w-0 rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] p-2.5">
        <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-success)]">
          {CANDIDATE_GUIDANCE_TEXT.strongestPoint}
        </h4>
        <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
          {diagnosis.strongestPoint}
        </p>
      </article>
      <article className="min-w-0 rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] p-2.5">
        <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-warning)]">
          {CANDIDATE_GUIDANCE_TEXT.mainGap}
        </h4>
        <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
          {diagnosis.mainGap}
        </p>
      </article>
    </div>
    <article className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-2.5">
      <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
        {CANDIDATE_GUIDANCE_TEXT.scoreRationale}
      </h4>
      <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
        {diagnosis.scoreRationale}
      </p>
    </article>
    <section className="min-w-0 rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] p-2.5">
      <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-2.5">
          <div>
            <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-info)]">
              {CANDIDATE_GUIDANCE_TEXT.priorityAction}
            </h4>
            <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
              {improvementPlan.priorityAction}
            </p>
          </div>
          <div>
            <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
              {CANDIDATE_GUIDANCE_TEXT.answerStructure}
            </h4>
            <ol className="mt-1 space-y-1 text-xs leading-5 text-[var(--ui-text-primary)]">
              {improvementPlan.answerStructure.map((step, index) => (
                <li className="flex gap-2" key={step}>
                  <span className="shrink-0 tabular-nums text-[var(--ui-status-info)]">
                    {index + 1}
                  </span>
                  <span className="select-text">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="min-w-0 border-[var(--ui-border)] md:border-l md:pl-3">
          <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
            {CANDIDATE_GUIDANCE_TEXT.improvedExample}
          </h4>
          <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
            {improvementPlan.improvedExample}
          </p>
        </div>
      </div>
    </section>
  </div>
);
