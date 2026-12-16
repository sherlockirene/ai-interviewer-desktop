// TDD Tests for TeleprompterSettings panel component
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

import {
  TeleprompterSettings,
  TELEPROMPTER_SETTINGS_TEXT,
} from '../TeleprompterSettings';

describe('TeleprompterSettings', () => {
  const defaultProps = {
    width: 280,
    fontSize: 'base' as const,
    lineHeight: 'comfortable' as const,
    autoScroll: false,
    scrollSpeed: 5,
    onWidthChange: vi.fn(),
    onFontSizeChange: vi.fn(),
    onLineHeightChange: vi.fn(),
    onAutoScrollChange: vi.fn(),
    onScrollSpeedChange: vi.fn(),
  };

  it('选择项和开关消费操作主题，拇指使用独立控件前景', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} autoScroll={true} />);
    expect(html).toContain('bg-[var(--ui-selected-surface)]');
    expect(html).toContain('bg-[var(--ui-action)]');
    expect(html).toContain('bg-[var(--ui-control-thumb)]');
    expect(html).not.toContain('ui-status-success');
  });

  it('renders width slider with current value', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.width.label);
    expect(html).toContain('280');
  });

  it('renders font size buttons with three options', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.fontSize.label);
    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.fontSize.options.sm);
    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.fontSize.options.base);
    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.fontSize.options.lg);
  });

  it('renders line height buttons with three options', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.lineHeight.label);
    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.compact);
    expect(html).toContain(
      TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.comfortable
    );
    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.relaxed);
  });

  it('renders auto scroll toggle', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.autoScroll.label);
  });

  it('renders scroll speed slider when auto scroll is enabled', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} autoScroll={true} />
    );

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.scrollSpeed.label);
  });

  it('does not render scroll speed slider when auto scroll is disabled', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} autoScroll={false} />
    );

    expect(html).not.toContain(TELEPROMPTER_SETTINGS_TEXT.scrollSpeed.label);
  });

  it('applies width value to slider input', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} width={300} />
    );

    expect(html).toContain('300');
  });

  it('applies scroll speed value to slider input', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} autoScroll={true} scrollSpeed={8} />
    );

    expect(html).toContain('8');
  });

  it('marks selected font size option', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} fontSize="lg" />
    );

    // Should have aria-pressed for the selected option
    expect(html).toContain('aria-pressed');
  });

  it('marks selected line height option', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} lineHeight="compact" />
    );

    expect(html).toContain('aria-pressed');
  });

  it('marks auto scroll switch as checked when enabled', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} autoScroll={true} />
    );

    expect(html).toContain('checked');
    expect(html).toContain('switch');
  });

  it('has correct width slider range (200-400)', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain('min="200"');
    expect(html).toContain('max="400"');
  });

  it('has correct scroll speed slider range (1-10)', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} autoScroll={true} />
    );

    expect(html).toContain('min="1"');
    expect(html).toContain('max="10"');
  });

  it('has width slider step of 20', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain('step="20"');
  });

  it('displays width unit (px)', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain('px');
  });

  it('has section heading', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.heading);
  });

  it('has section description', () => {
    const html = renderToString(<TeleprompterSettings {...defaultProps} />);

    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.description);
  });

  it('applies small font size selection', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} fontSize="sm" />
    );

    // Should render with correct selection state
    expect(html).toContain(TELEPROMPTER_SETTINGS_TEXT.fontSize.options.sm);
  });

  it('applies relaxed line height selection', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} lineHeight="relaxed" />
    );

    expect(html).toContain(
      TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.relaxed
    );
  });

  it('renders with disabled scroll speed when auto scroll is off', () => {
    const html = renderToString(
      <TeleprompterSettings {...defaultProps} autoScroll={false} />
    );

    // Scroll speed section should not appear
    expect(html).not.toContain(TELEPROMPTER_SETTINGS_TEXT.scrollSpeed.label);
  });
});
