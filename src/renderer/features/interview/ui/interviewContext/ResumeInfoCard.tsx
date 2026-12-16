import type React from 'react';
import { useTranslation } from 'react-i18next';
import { mapExtractedInfoToDisplayModel } from 'renderer/domain/display/adapters/mapExtractedInfoToDisplayModel';
import type { ExtractedResumeInfo } from 'shared/interview-context/types';
import { resumeDisplayConfig } from '../structuredDisplay/config/resumeDisplayConfig';
import { PrimitivesStructuredInfoCard } from './PrimitivesStructuredInfoCard';

/**
 * ResumeInfoCard component - displays AI-extracted resume information
 * Uses primitives-based grouped rendering for schema-driven display
 */
export type ResumeInfoCardProps = {
  data: ExtractedResumeInfo;
  /** Compact mode for inline display */
  compact?: boolean;
};

export const ResumeInfoCard: React.FC<ResumeInfoCardProps> = ({
  data,
  compact = false,
}) => {
  const { t } = useTranslation('interview');
  // Empty state check
  if (!data || Object.keys(data).length === 0) {
    return (
      <div
        className="rounded-xl p-4 bg-[var(--ui-surface-card)] ring-1 ring-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]"
        data-resume-card
        data-resume-info-card
        data-empty="true"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-[var(--ui-status-success)] rounded-full" />
          <h3 className="text-[var(--ui-text-primary)] font-medium text-sm">
            {t('contextPanel.coreInfo')}
          </h3>
        </div>
        <p className="text-[var(--ui-text-subtle)] text-sm">
          {t('contextPanel.resume.empty')}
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
        data-resume-card
        data-resume-info-card
        data-empty="true"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1 h-4 bg-[var(--ui-status-success)] rounded-full" />
          <h3 className="text-[var(--ui-text-primary)] font-medium text-sm">
            {t('contextPanel.coreInfo')}
          </h3>
        </div>
        <p className="text-[var(--ui-text-subtle)] text-sm">
          {t('contextPanel.resume.empty')}
        </p>
      </div>
    );
  }

  const displayModel = mapExtractedInfoToDisplayModel({
    data: data as Record<string, unknown>,
    config: resumeDisplayConfig,
  });

  return (
    <div
      className={compact ? undefined : 'space-y-4'}
      data-resume-card
      data-resume-info-card
    >
      <PrimitivesStructuredInfoCard
        displayModel={displayModel}
        emptyState={{
          title: t('contextPanel.resume.empty'),
          message: t('contextPanel.resume.emptyDetails'),
        }}
      />
    </div>
  );
};

export default ResumeInfoCard;
