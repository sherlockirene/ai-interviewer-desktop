// 面试官单题评分复用已确认的面试者单卡复盘图表与雷达排布。
import { CandidateCardReviewOverview } from './CandidateCardReviewOverview';
import type { SingleCardOverviewDimension } from './SingleCardOverviewGrid';
import './interviewerCardScoreOverview.css';

/** 面试官单题复盘的评分概览展示参数。 */
export interface InterviewerCardScoreOverviewProps {
  dimensions: SingleCardOverviewDimension[];
  activeDimensionId: string;
  onDimensionSelect: (id: string) => void;
  totalScore?: number;
  activeGuidance: string;
  activeOpportunity?: number;
}

/** 直接使用已验收的五维雷达、环形洞察与三张联动图表。 */
export const InterviewerCardScoreOverview = ({
  dimensions,
  activeDimensionId,
  onDimensionSelect,
  totalScore,
  activeGuidance,
  activeOpportunity,
}: InterviewerCardScoreOverviewProps) => (
  <div
    className="interviewer-score-overview-container"
    data-interviewer-score-overview
  >
    <CandidateCardReviewOverview
      activeDimensionId={activeDimensionId}
      activeGuidance={{ text: activeGuidance }}
      activeOpportunity={activeOpportunity}
      dimensions={dimensions}
      mode="interviewer"
      onDimensionSelect={onDimensionSelect}
      totalScore={totalScore}
    />
  </div>
);
