// 面试官单题评分的能力信号、风险与决策展示。
import { createI18nTextProxy } from 'i18n/proxyText';
import { InterviewerSignalMixChart } from './InterviewerSignalMixChart';
import { SingleCardChartPanel } from './SingleCardChartPanel';
import './interviewerAssessmentSignals.css';

/** 单题回答对某一岗位能力提供的定性信号。 */
export interface InterviewerCompetencySignal {
  /** 当前问题与岗位上下文关联的能力名称。 */
  competency: string;
  /** 证据方向；不参与五维总分。 */
  signal: 'positive' | 'mixed' | 'negative' | 'insufficient';
  /** 来自候选人回答的简短、可核对依据。 */
  evidence: string;
}

/** 面试官对当前题目的后续决策。 */
export interface InterviewerAssessmentDecision {
  /** 建议继续、追问、换题或标记风险。 */
  action: 'pass' | 'follow_up' | 'change_topic' | 'risk';
  /** 建议动作的证据化理由。 */
  rationale: string;
}

/** InterviewerAssessmentSignals 的展示参数。 */
export interface InterviewerAssessmentSignalsProps {
  /** 当前回答提供的岗位能力信号。 */
  competencySignals: InterviewerCompetencySignal[];
  /** 当前题的下一步决策与理由。 */
  decision: InterviewerAssessmentDecision;
  /** 需要后续核验的简短风险。 */
  riskFlags?: string[];
}

const SIGNAL_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.assessmentSignals',
  {
    decision: 'AI 建议',
    risk: '待验证风险',
    signals: '能力证据信号',
    distributionTitle: '信号分布',
    signalDistribution: '按类别汇总当前回答提供的岗位能力信号数量。',
    emptySignals: '当前回答暂未形成可归类的岗位能力证据信号。',
  }
);

const SIGNAL_LABEL = createI18nTextProxy(
  'interview',
  'reviewInsights.assessmentSignals.labels',
  {
    insufficient: '证据不足',
    mixed: '混合',
    negative: '负向',
    positive: '正向',
  }
);

const SIGNAL_COLOR: Record<InterviewerCompetencySignal['signal'], string> = {
  insufficient: 'var(--ui-text-subtle)',
  mixed: 'var(--ui-status-warning)',
  negative: 'var(--ui-status-error)',
  positive: 'var(--ui-status-success)',
};

const SIGNAL_LABEL_COLOR: Record<
  InterviewerCompetencySignal['signal'],
  string
> = {
  insufficient: 'text-[var(--ui-text-subtle)]',
  mixed: 'text-[var(--ui-status-warning)]',
  negative: 'text-[var(--ui-status-error)]',
  positive: 'text-[var(--ui-status-success)]',
};

const DECISION_LABEL = createI18nTextProxy(
  'interview',
  'reviewInsights.assessmentSignals.decisions',
  {
    change_topic: '换题验证',
    follow_up: '继续追问',
    pass: '通过本题',
    risk: '标记风险',
  }
);

/** 以分布图、证据列表与建议决策呈现定性信号，不将其伪装成分数。 */
export const InterviewerAssessmentSignals = ({
  competencySignals,
  decision,
  riskFlags = [],
}: InterviewerAssessmentSignalsProps) => {
  const signalItems = (
    ['positive', 'mixed', 'negative', 'insufficient'] as const
  ).map(signal => ({
    id: signal,
    label: SIGNAL_LABEL[signal],
    color: SIGNAL_COLOR[signal],
    value: competencySignals.filter(item => item.signal === signal).length,
  }));

  return (
    <div className="interviewer-assessment-signals-container">
      <div className="grid min-w-0 gap-3" data-interviewer-assessment-signals>
        <div className="grid min-w-0 gap-3" data-interviewer-assessment-copy>
          <section
            className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3"
            data-interviewer-competency-evidence
          >
            <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
              {SIGNAL_TEXT.signals}
            </h4>
            {competencySignals.length > 0 ? (
              <div className="mt-2 grid min-w-0 gap-x-5 sm:grid-cols-2">
                {competencySignals.map(item => (
                  <article
                    className="min-w-0 border-l-2 py-2 pl-3"
                    key={`${item.competency}:${item.signal}`}
                    style={{ borderColor: SIGNAL_COLOR[item.signal] }}
                  >
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <h5 className="truncate text-xs font-medium text-[var(--ui-text-primary)]">
                        {item.competency}
                      </h5>
                      <span
                        className={`shrink-0 text-[length:var(--ui-font-size-10px)] ${SIGNAL_LABEL_COLOR[item.signal]}`}
                      >
                        {SIGNAL_LABEL[item.signal]}
                      </span>
                    </div>
                    <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-secondary)]">
                      {item.evidence}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs leading-5 text-[var(--ui-text-subtle)]">
                {SIGNAL_TEXT.emptySignals}
              </p>
            )}
          </section>

          <section
            className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3"
            data-interviewer-decision
          >
            <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-info)]">
              {SIGNAL_TEXT.decision}
            </h4>
            <p className="mt-1 text-sm font-semibold text-[var(--ui-text-primary)]">
              {DECISION_LABEL[decision.action]}
            </p>
            <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-secondary)]">
              {decision.rationale}
            </p>
            {riskFlags.length > 0 ? (
              <div className="mt-2 border-t border-[var(--ui-border)] pt-2">
                <h5 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-warning)]">
                  {SIGNAL_TEXT.risk}
                </h5>
                <ul className="mt-1 space-y-1 text-xs leading-5 text-[var(--ui-text-primary)]">
                  {riskFlags.map(risk => (
                    <li className="select-text" key={risk}>
                      {risk}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>

        <div data-interviewer-signal-distribution>
          <SingleCardChartPanel
            description={SIGNAL_TEXT.signalDistribution}
            title={SIGNAL_TEXT.distributionTitle}
          >
            <div data-interviewer-score-chart="signal-distribution">
              <InterviewerSignalMixChart items={signalItems} />
            </div>
          </SingleCardChartPanel>
        </div>
      </div>
    </div>
  );
};
