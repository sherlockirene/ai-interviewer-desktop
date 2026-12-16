// Error-state renderer for AnswerArea.
import { TriangleAlert } from 'lucide-react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSurfaceVariant } from '../interviewSurface';
import { ANSWER_AREA_TEXT } from './answerAreaText';

type AnswerAreaErrorProps = {
  /** 中文：答案区所属的视觉表面；QA 卡片内不创建嵌套表面。 */
  surfaceVariant?: InterviewSurfaceVariant;
  errorLabel?: string;
  errorDetail?: string;
};

export function AnswerAreaError({
  errorLabel,
  errorDetail,
  surfaceVariant = 'default',
}: AnswerAreaErrorProps) {
  const label = errorLabel ?? ANSWER_AREA_TEXT.error.label;
  const detail = errorDetail ?? ANSWER_AREA_TEXT.error.detail;
  const isQaCard = surfaceVariant === 'qa-card';
  return (
    <section
      data-answer-area-error-surface={surfaceVariant}
      className={[
        isQaCard
          ? 'border-t border-[var(--ui-border)] px-5 py-6'
          : 'rounded-2xl p-4',
        isQaCard ? '' : UI_SURFACE.surface1,
      ].join(' ')}
    >
      {isQaCard ? (
        <div className="flex items-start gap-3 border-l-2 border-[var(--ui-status-error-border)] pl-4">
          <TriangleAlert
            className="mt-0.5 h-4 w-4 flex-none text-[var(--ui-status-error)]"
            aria-hidden="true"
          />
          <div>
            <p className={`text-sm font-medium ${UI_SURFACE.textPrimary}`}>
              {label}
            </p>
            <p className={`mt-1 text-sm leading-6 ${UI_SURFACE.textSubtle}`}>
              {detail}
            </p>
          </div>
        </div>
      ) : (
        <div className={`rounded-xl p-3 ${UI_SURFACE.surface2}`}>
          <p
            className={`text-xs font-semibold uppercase tracking-wide ${UI_SURFACE.textMuted}`}
          >
            {label}
          </p>
          <p className={`mt-2 select-text text-sm ${UI_SURFACE.textPrimary}`}>
            {detail}
          </p>
        </div>
      )}
    </section>
  );
}
