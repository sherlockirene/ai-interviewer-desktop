// 面试官整轮评分的跨题能力证据报告。
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import { findInterviewerSessionTheme } from './InterviewerSessionDecisionOverview';
import { SessionReportPanel } from './SessionReportPanel';

/** 跨题能力证据组件参数。 */
export interface InterviewerSessionCompetencyReportProps {
  /** 当前整轮 Ready 视觉契约。 */
  review: InterviewerSessionReviewReadyContract;
  /** 当前联动选中的能力主题 ID。 */
  activeThemeId: string;
  /** 让实验版宽卡把下一轮核验建议提升为全宽收尾行。 */
  densityLayout?: boolean;
}

/** 把卡片 ID 转成可核对的题号与题目名称。 */
const resolveCardLabels = (
  /** 当前报告的全部单题快照。 */ cards: InterviewerSessionReviewReadyContract['report']['cards'],
  /** AI 引用的稳定卡片 ID。 */ cardIds: string[]
) =>
  cardIds.flatMap(id => {
    const card = cards.find(item => item.cardId === id);
    return card ? [`Q${card.order} · ${card.questionTitle}`] : [];
  });

/** 展示当前能力主题的正反证据与下一轮核验动作。 */
export const InterviewerSessionCompetencyReport = ({
  review,
  activeThemeId,
  densityLayout = false,
}: InterviewerSessionCompetencyReportProps) => {
  const { t } = useTranslation('interview');
  const theme = findInterviewerSessionTheme(
    review.report.narrative.competencyThemes,
    activeThemeId
  );
  if (!theme) {
    return (
      <SessionReportPanel
        description={t('interviewerSessionReview.competencyDescription')}
        title={t('interviewerSessionReview.competencyTitle')}
      >
        <div
          className="rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
          data-interviewer-session-competencies
        >
          {t('interviewerSessionReview.missingAiSection')}
        </div>
      </SessionReportPanel>
    );
  }
  const supporting = resolveCardLabels(
    review.report.cards,
    theme.supportingCardIds
  );
  const concerns = resolveCardLabels(review.report.cards, theme.concernCardIds);

  return (
    <SessionReportPanel
      description={t('interviewerSessionReview.competencyDescription')}
      title={t('interviewerSessionReview.competencyTitle')}
    >
      <div
        className={
          densityLayout
            ? 'flex min-w-0 flex-1 flex-col gap-3'
            : 'grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)]'
        }
        data-interviewer-session-competencies
      >
        <div
          className={
            densityLayout
              ? 'min-w-0 py-1'
              : 'rounded-lg border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] p-3'
          }
          data-interviewer-active-competency
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h5 className="text-sm font-semibold text-[var(--ui-text-primary)]">
              {theme.name}
            </h5>
            <span className="rounded-full bg-[var(--ui-status-info-surface)] px-2 py-0.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-info)]">
              {t(`interviewerSessionReview.verdict.${theme.verdict}`)}
            </span>
          </div>
          <p className="mt-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
            {theme.summary}
          </p>
          {supporting.length === 0 && concerns.length === 0 ? (
            <p className="mt-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
              {t('interviewerSessionReview.missingEvidenceReferences')}
            </p>
          ) : null}
          {!densityLayout ? (
            <div className="mt-3 border-t border-[var(--ui-border)] pt-2">
              <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {t('interviewerSessionReview.nextProbe')}
              </p>
              <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-warning)]">
                {theme.nextProbe}
              </p>
            </div>
          ) : null}
        </div>
        {densityLayout ? (
          <div
            className="grid min-w-0 grid-cols-2 gap-4"
            data-density-evidence-groups
          >
            <EvidenceList
              title={t('interviewerSessionReview.supportEvidence')}
              tone="positive"
              values={supporting}
            />
            <EvidenceList
              title={t('interviewerSessionReview.concernEvidence')}
              tone="concern"
              values={concerns}
            />
          </div>
        ) : (
          <>
            <EvidenceList
              title={t('interviewerSessionReview.supportEvidence')}
              tone="positive"
              values={supporting}
            />
            <EvidenceList
              title={t('interviewerSessionReview.concernEvidence')}
              tone="concern"
              values={concerns}
            />
          </>
        )}
        {densityLayout ? (
          <div data-interviewer-session-next-probe>
            <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
              {t('interviewerSessionReview.nextProbe')}
            </p>
            <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-warning)]">
              {theme.nextProbe}
            </p>
          </div>
        ) : null}
      </div>
    </SessionReportPanel>
  );
};

/** 单侧证据列表参数。 */
interface EvidenceListProps {
  /** 列表标题。 */ title: string;
  /** 证据方向。 */ tone: 'positive' | 'concern';
  /** 已解析的题目标签。 */ values: string[];
}

/** 紧凑展示可回查的题目证据。 */
const EvidenceList = ({ title, tone, values }: EvidenceListProps) => (
  <div className="min-w-0 py-1">
    <p
      className={
        tone === 'positive'
          ? 'text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-success)]'
          : 'text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-error)]'
      }
    >
      {title}
    </p>
    {values.length > 0 ? (
      <ul className="mt-2 space-y-2">
        {values.map(value => (
          <li
            className="border-l border-[var(--ui-border)] pl-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)]"
            key={value}
          >
            {value}
          </li>
        ))}
      </ul>
    ) : (
      <p className="mt-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
        —
      </p>
    )}
  </div>
);
