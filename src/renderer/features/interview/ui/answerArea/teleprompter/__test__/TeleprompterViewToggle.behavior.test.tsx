// TDD Tests for TeleprompterViewToggle component
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

import {
  TeleprompterViewToggle,
  TELEPROMPTER_VIEW_TOGGLE_TEXT,
  type TeleprompterViewMode,
} from '../TeleprompterViewToggle';

describe('TeleprompterViewToggle', () => {
  const defaultProps = {
    viewMode: 'standard' as TeleprompterViewMode,
    onViewModeChange: vi.fn(),
  };

  it('renders three view mode buttons', () => {
    const html = renderToString(<TeleprompterViewToggle {...defaultProps} />);

    expect(html).toContain(
      TELEPROMPTER_VIEW_TOGGLE_TEXT.viewModes.standard
    );
    expect(html).toContain(
      TELEPROMPTER_VIEW_TOGGLE_TEXT.viewModes.teleprompter
    );
    expect(html).toContain(TELEPROMPTER_VIEW_TOGGLE_TEXT.viewModes.focus);
    expect(html).toContain('<fieldset');
    expect(html).toContain(
      `aria-label="${TELEPROMPTER_VIEW_TOGGLE_TEXT.title}"`
    );
  });

  it('marks standard view as selected when in standard mode', () => {
    const html = renderToString(
      <TeleprompterViewToggle {...defaultProps} viewMode="standard" />
    );

    expect(html).toContain('aria-pressed="true"');
  });

  it('marks teleprompter view as selected when in teleprompter mode', () => {
    const html = renderToString(
      <TeleprompterViewToggle {...defaultProps} viewMode="teleprompter" />
    );

    expect(html).toContain('aria-pressed="true"');
  });

  it('marks focus mode as selected when in focus mode', () => {
    const html = renderToString(
      <TeleprompterViewToggle {...defaultProps} viewMode="focus" />
    );

    expect(html).toContain('aria-pressed="true"');
  });

  it('shows keyboard shortcut hint', () => {
    const html = renderToString(<TeleprompterViewToggle {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_VIEW_TOGGLE_TEXT.shortcutHint);
  });

  it('applies correct button styling for standard view', () => {
    const html = renderToString(
      <TeleprompterViewToggle {...defaultProps} viewMode="standard" />
    );

    expect(html).toContain('bg-[var(--ui-selected-surface)]');
  });

  it('applies inactive styling for unselected views', () => {
    const html = renderToString(
      <TeleprompterViewToggle {...defaultProps} viewMode="teleprompter" />
    );

    // The raised surface belongs to the shared segmented control, not each button.
    expect(html.match(/bg-\[var\(--ui-surface-raised\)\]/g)).toHaveLength(1);
    expect(html).not.toContain('border border-transparent');
  });

  it('displays tooltip or hint text', () => {
    const html = renderToString(<TeleprompterViewToggle {...defaultProps} />);

    // Title is now in the title attribute for tooltips
    expect(html).toContain(TELEPROMPTER_VIEW_TOGGLE_TEXT.shortcutHint);
    // All buttons should have title attributes
    expect(html).toContain('title="');
  });
});
