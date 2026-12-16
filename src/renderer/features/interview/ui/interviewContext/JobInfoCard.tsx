import type React from 'react';
import { useTranslation } from 'react-i18next';
import { mapExtractedInfoToDisplayModel } from 'renderer/domain/display/adapters/mapExtractedInfoToDisplayModel';
import type { ExtractedJobInfo } from 'shared/interview-context/types';
import { jobDisplayConfig } from '../structuredDisplay/config/jobDisplayConfig';
import { PrimitivesStructuredInfoCard } from './PrimitivesStructuredInfoCard';

/**
 * JobInfoCard component - displays AI-extracted job information
 * Uses primitives-based grouped rendering for schema-driven display
 */
export type JobInfoCardProps = {
  data: ExtractedJobInfo;
  /** Compact mode for inline display */
  compact?: boolean;
};

export const JobInfoCard: React.FC<JobInfoCardProps> = ({
  data,
  compact = false,
}) => {
  const { t } = useTranslation('interview');
  // Empty state check
  if (!data || Object.keys(data).length === 0) {
    return (
      <div
        className="rounded-xl p-4 bg-[var(--ui-surface-card)] ring-1 ring-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]"
        data-job-card
        data-job-info-card
        data-empty="true"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-[var(--ui-status-info)] rounded-full" />
          <h3 className="text-[var(--ui-text-primary)] font-medium text-sm">
            {t('contextPanel.coreInfo')}
          </h3>
        </div>
        <p className="text-[var(--ui-text-subtle)] text-sm">
          {t('contextPanel.job.empty')}
        </p>
      </div>
    );
  }

  // Filter out empty values to check if we have any meaningful data
  const hasMeaningfulData = Object.entries(data).some(([, value]) => {
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'string') return value.trim().length > 0;
    if (typeof value === 'object' && value !== null) return true;
    return false;
  });

  if (!hasMeaningfulData) {
    return (
      <div
        className="rounded-xl p-4 bg-[var(--ui-surface-card)] ring-1 ring-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]"
        data-job-card
        data-job-info-card
        data-empty="true"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-[var(--ui-status-info)] rounded-full" />
          <h3 className="text-[var(--ui-text-primary)] font-medium text-sm">
            {t('contextPanel.coreInfo')}
          </h3>
        </div>
        <p className="text-[var(--ui-text-subtle)] text-sm">
          {t('contextPanel.job.empty')}
        </p>
      </div>
    );
  }

  const displayModel = mapExtractedInfoToDisplayModel({
    data: data as Record<string, unknown>,
    config: jobDisplayConfig,
  });

  return (
    <div
      className={compact ? undefined : 'space-y-4'}
      data-job-card
      data-job-info-card
    >
      <PrimitivesStructuredInfoCard
        displayModel={displayModel}
        emptyState={{
          title: t('contextPanel.job.empty'),
          message: t('contextPanel.job.emptyDetails'),
        }}
      />
    </div>
  );
};

export default JobInfoCard;
