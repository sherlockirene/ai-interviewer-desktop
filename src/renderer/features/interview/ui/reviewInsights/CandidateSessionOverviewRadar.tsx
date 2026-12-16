import { createI18nTextProxy } from 'i18n/proxyText';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import {
  REVIEW_DIMENSION_DEFINITIONS,
  type ReviewDimensionId,
} from 'renderer/application/domain/replay/scoring';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import { CandidateCardReviewRadarPlot } from './CandidateCardReviewRadarPlot';
import { CANDIDATE_SESSION_DIMENSION_LABELS } from './CandidateSessionReviewPresentation';
import { SingleCardChartPanel } from './SingleCardChartPanel';
import { SINGLE_CARD_OVERVIEW_TEXT } from './singleCardOverviewText';
const RADAR_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.metrics',
  { scale: '评分档位' }
);

const RADAR_SCORE_BANDS = [
  { label: '<60', score: 40 },
  { label: '60–74', score: 65 },
  { label: '75–89', score: 80 },
  { label: '90–100', score: 95 },
];

/** 直接复用单题已确认雷达组件，仅映射整轮均值。 */
export const CandidateSessionOverviewRadar = ({
  review,
  activeDimensionId,
  onDimensionSelect,
}: {
  review: CandidateSessionReviewReadyContract;
  activeDimensionId: ReviewDimensionId;
  onDimensionSelect: (id: ReviewDimensionId) => void;
}) => {
  const { aggregate, statistics } = review.report;
  const radarDimensions = REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: CANDIDATE_SESSION_DIMENSION_LABELS[definition.id],
    score: statistics.dimensionDistributions[definition.id].average,
    weight: definition.weight * 100,
  }));
  return (
    <div data-session-review-radar>
      <div data-card-review-card>
        <div data-candidate-card-ready-review>
          <SingleCardChartPanel
            className="candidate-card-review-radar"
            contentClassName="candidate-card-review-radar__content"
            description={SINGLE_CARD_OVERVIEW_TEXT.radarDescription}
            headerAccessory={
              <div
                aria-label={RADAR_TEXT.scale}
                className="candidate-card-review-radar__scale"
              >
                {RADAR_SCORE_BANDS.map(({ label, score }) => (
                  <span key={label}>
                    <span
                      aria-hidden="true"
                      className="candidate-card-review-radar__swatch"
                      style={{ background: getScoreColor(score) }}
                    />
                    {label}
                  </span>
                ))}
              </div>
            }
            title={SINGLE_CARD_OVERVIEW_TEXT.radarTitle}
          >
            <div
              className="candidate-card-review-radar__stage"
              data-single-card-radar-stage
            >
              <CandidateCardReviewRadarPlot
                activeDimensionId={activeDimensionId}
                dimensions={radarDimensions}
                onDimensionSelect={id =>
                  onDimensionSelect(id as ReviewDimensionId)
                }
                totalScore={aggregate.overallScore}
              />
            </div>
          </SingleCardChartPanel>
        </div>
      </div>
    </div>
  );
};
