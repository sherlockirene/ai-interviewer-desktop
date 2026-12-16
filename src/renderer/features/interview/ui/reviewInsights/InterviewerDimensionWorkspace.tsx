// 面试官单题当前维度的决策证据工作台。
import { createI18nTextProxy } from 'i18n/proxyText';

/** 面试官维度详情。 */
export interface InterviewerDimensionWorkspaceDetail {
  positiveObservation: string;
  concern: string;
  followUpProbe: string;
  scoreRationale: string;
}

/** InterviewerDimensionWorkspace 的展示参数。 */
export interface InterviewerDimensionWorkspaceProps {
  label: string;
  evidence: string;
  detail: InterviewerDimensionWorkspaceDetail;
}

const INTERVIEWER_DIMENSION_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.interviewerDimension',
  {
    scoreEvidence: '评分证据',
    positiveObservation: '正向观察',
    risk: '待验证风险',
    scoreRationale: '分数依据',
    followUp: '建议追问',
    missing: '暂缺',
  }
);

/** 展示证据、观察、风险、追问和判分依据，使用层级而非层层套卡。 */
export const InterviewerDimensionWorkspace = ({
  label,
  evidence,
  detail,
}: InterviewerDimensionWorkspaceProps) => (
  <section
    className="min-w-0 rounded-lg bg-[var(--ui-surface-raised)] p-4"
    data-interviewer-dimension-workspace
  >
    <header className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
      <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
        {label}
      </h4>
      <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
        {INTERVIEWER_DIMENSION_TEXT.scoreEvidence}
      </span>
    </header>

    <div className="mt-3 grid min-w-0 gap-4" data-interviewer-dimension-body>
      <section className="min-w-0" data-interviewer-primary-evidence>
        <p className="select-text text-sm leading-6 text-[var(--ui-text-primary)]">
          {evidence || INTERVIEWER_DIMENSION_TEXT.missing}
        </p>
      </section>
      <dl
        className="grid min-w-0 gap-x-5 gap-y-3"
        data-interviewer-dimension-diagnostics
      >
        {[
          [
            'positive',
            INTERVIEWER_DIMENSION_TEXT.positiveObservation,
            detail.positiveObservation,
          ],
          ['risk', INTERVIEWER_DIMENSION_TEXT.risk, detail.concern],
          [
            'rationale',
            INTERVIEWER_DIMENSION_TEXT.scoreRationale,
            detail.scoreRationale,
          ],
          [
            'follow-up',
            INTERVIEWER_DIMENSION_TEXT.followUp,
            detail.followUpProbe,
          ],
        ].map(([id, title, value]) => (
          <div
            className="min-w-0"
            data-interviewer-diagnostic={id}
            data-interviewer-follow-up={id === 'follow-up' ? '' : undefined}
            key={id}
          >
            <dt className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
              {title}
            </dt>
            <dd className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-secondary)]">
              {value || INTERVIEWER_DIMENSION_TEXT.missing}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  </section>
);
