import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { TOUR_TEXT } from './text/tourText';

interface ModeSelectModalProps {
  onModeSelect: (mode: 'server' | 'byok') => void;
  onSkip: () => void;
}

export function ModeSelectModal({
  onModeSelect,
  onSkip,
}: ModeSelectModalProps) {
  return (
    <div
      data-testid="mode-select-modal"
      className="app-no-drag fixed inset-0 z-50 flex items-center justify-center bg-[var(--ui-overlay)]"
      onClick={onSkip}
      onKeyDown={e => {
        if (e.key === 'Escape') onSkip();
      }}
    >
      <div
        className={[
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
          'rounded-2xl p-8 max-w-lg w-full',
        ].join(' ')}
        onClick={e => e.stopPropagation()}
        onKeyDown={e => e.stopPropagation()}
      >
        <h2 className="text-xl font-semibold text-center mb-2">
          {TOUR_TEXT.modeSelect.title}
        </h2>
        <div className="flex gap-4 mt-6">
          <button
            data-testid="mode-select-server"
            onClick={() => onModeSelect('server')}
            className={[
              UI_SURFACE.surface2,
              UI_SURFACE.ring,
              'flex-1 rounded-xl p-4 text-left hover:ring-2 hover:ring-[var(--ui-status-success-border)] transition',
            ].join(' ')}
          >
            <span className="text-xs text-[var(--ui-status-success)] font-medium">
              {TOUR_TEXT.modeSelect.serverModeBadge}
            </span>
            <h3 className="font-semibold mt-1">
              {TOUR_TEXT.modeSelect.serverMode}
            </h3>
            <p className="text-sm text-[var(--ui-text-secondary)] mt-1">
              {TOUR_TEXT.modeSelect.serverModeDesc}
            </p>
          </button>
          <button
            data-testid="mode-select-byok"
            onClick={() => onModeSelect('byok')}
            className={[
              UI_SURFACE.surface2,
              UI_SURFACE.ring,
              'flex-1 rounded-xl p-4 text-left hover:ring-2 hover:ring-[var(--ui-status-info-border)] transition',
            ].join(' ')}
          >
            <span className="text-xs text-[var(--ui-status-info)] font-medium">
              {TOUR_TEXT.modeSelect.byokBadge}
            </span>
            <h3 className="font-semibold mt-1">
              {TOUR_TEXT.modeSelect.byokMode}
            </h3>
            <p className="text-sm text-[var(--ui-text-secondary)] mt-1">
              {TOUR_TEXT.modeSelect.byokModeDesc}
            </p>
          </button>
        </div>
        <div className="text-center mt-6">
          <button
            data-testid="mode-select-skip"
            onClick={onSkip}
            className="text-sm text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] transition"
          >
            {TOUR_TEXT.modeSelect.skip}
          </button>
        </div>
      </div>
    </div>
  );
}
