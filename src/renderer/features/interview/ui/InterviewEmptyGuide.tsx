import { createI18nTextProxy } from 'i18n/proxyText';
import { Sparkles, SquarePen } from 'lucide-react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { MAIN_CONTENT_OUTER_CARD_RAIL_CLASS } from './layout/mainContentRail';

const INTERVIEW_EMPTY_GUIDE_TEXT_FALLBACK = {
  title: 'Start a high-quality interview.',
  subtitle: 'Live transcription · Answer assistance · Memory system',
  cta: 'New Interview Session',
  mockCta: 'Mock interview',
} as const;

const TEXT = createI18nTextProxy(
  'interview',
  'emptyGuide',
  INTERVIEW_EMPTY_GUIDE_TEXT_FALLBACK
);

interface InterviewEmptyGuideProps {
  /** 创建实时面试。 */
  onCreateSession?: () => void;
  /** 进入模拟面试准备流程。 */
  onCreateMockSession?: () => void;
}

export function InterviewEmptyGuide({
  onCreateSession,
  onCreateMockSession,
}: InterviewEmptyGuideProps) {
  return (
    <section
      data-testid="interview-empty-guide"
      data-product-tour="empty-interview"
      data-style-mode="soul-orb"
      className={[
        'relative flex flex-1 items-center justify-center',
        'overflow-hidden rounded-xl px-8 py-10',
        MAIN_CONTENT_OUTER_CARD_RAIL_CLASS,
      ].join(' ')}
    >
      <div className="app-no-drag relative z-10 flex max-w-3xl translate-y-4 flex-col items-center text-center">
        <div className="empty-guide-title-anchor">
          <div className="empty-guide-soul-field" />
          <div className="empty-guide-soul-field-scatter" />
          <div className="empty-guide-soul-orbit-ring-a" />
          <div className="empty-guide-soul-orbit-ring-b" />
          <div className="empty-guide-soul-particles" />
          <div className="empty-guide-soul-turbulence" />
          <div className="empty-guide-soul-membrane" />
          <div className="empty-guide-soul-core" />
          <h1
            className={[
              'relative z-10 select-text text-[length:var(--ui-font-size-32px)] font-semibold tracking-tight',
              UI_SURFACE.textPrimary,
            ].join(' ')}
          >
            {TEXT.title}
          </h1>
          <p className="mt-3 select-text text-[length:var(--ui-font-size-13px)] text-[color:var(--ui-text-secondary)]">
            {TEXT.subtitle}
          </p>
        </div>
        <div className="mt-6 flex items-center gap-3">
          <button
            className={[
              'flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold',
              'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)] transition-all duration-150',
              'hover:bg-[var(--ui-action-hover)]',
              'active:bg-[var(--ui-action-pressed)] active:scale-[0.97]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-card)]',
            ].join(' ')}
            data-testid="empty-guide-new-interview"
            onClick={() => onCreateSession?.()}
          >
            <SquarePen size={15} aria-hidden="true" />
            {TEXT.cta}
          </button>
          {onCreateMockSession && (
            <button type="button" data-testid="empty-guide-mock-interview" className="flex items-center gap-2 rounded-full border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-6 py-2.5 text-sm font-semibold text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]" onClick={onCreateMockSession}>
              <Sparkles size={15} aria-hidden="true" /> {TEXT.mockCta}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
