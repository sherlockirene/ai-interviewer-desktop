// InterviewReplayEmptyState renders the empty selection message.
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export interface InterviewReplayEmptyStateProps {
  title: string;
  detail: string;
}

export const InterviewReplayEmptyState = ({
  title,
  detail,
}: InterviewReplayEmptyStateProps) => {
  return (
    <section
      className={[
        'flex h-full w-full items-center justify-center rounded-2xl p-6',
        UI_SURFACE.surface1,
        UI_SURFACE.ring,
        UI_SURFACE.shadow,
      ].join(' ')}
    >
      <div className="text-center">
        <p className={`text-sm font-medium ${UI_SURFACE.textPrimary}`}>
          {title}
        </p>
        <p className={`mt-1 text-xs ${UI_SURFACE.textMuted}`}>{detail}</p>
      </div>
    </section>
  );
};
