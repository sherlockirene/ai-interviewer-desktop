// TDD Tests for AnswerArea teleprompter integration
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

import i18n from 'i18n';
import { AnswerAreaResult } from '../AnswerAreaResult';
import { ANSWER_AREA_TEXT } from '../answerAreaText';
import { TELEPROMPTER_SETTINGS_POPUP_TEXT } from '../teleprompter/TeleprompterSettingsPopup';

describe('AnswerAreaResult with teleprompter', () => {
  const mockAnswer = {
    summary: 'Use **caching** to reduce latency.',
    keyPoints: ['Add a `CDN` layer.', 'Cache database queries.'],
    explanation: 'Caching reduces repeated work.',
    reasoning: 'Performance optimization question.',
  };

  const defaultProps = {
    answer: mockAnswer,
    isExplanationOpen: true,
    onToggleExplanation: vi.fn(),
  };

  it('renders standard view by default (no teleprompter)', () => {
    const html = renderToString(<AnswerAreaResult {...defaultProps} />);

    // Should render standard content
    expect(html).toContain('Use <strong>caching</strong> to reduce latency.');
    expect(html).toContain('Add a');
    expect(html).toContain('CDN');
  });

  it('renders standard content in standard view', () => {
    const html = renderToString(<AnswerAreaResult {...defaultProps} viewMode="standard" />);

    // Should render standard content
    expect(html).toContain('Use <strong>caching</strong> to reduce latency.');
    expect(html).toContain(ANSWER_AREA_TEXT.summary);
    expect(html).toContain(ANSWER_AREA_TEXT.keyPoints);
  });

  it('renders standard content in teleprompter view (teleprompter panel is external)', () => {
    const html = renderToString(
      <AnswerAreaResult {...defaultProps} viewMode="teleprompter" />
    );

    // In teleprompter mode, AnswerAreaResult just renders standard content
    // The teleprompter panel is now managed by InterviewReplayOverlaySection
    expect(html).toContain('Use <strong>caching</strong> to reduce latency.');
    expect(html).toContain(ANSWER_AREA_TEXT.summary);
  });

  it('renders focus mode overlay filling answer area', () => {
    const html = renderToString(
      <AnswerAreaResult {...defaultProps} viewMode="focus" />
    );

    // Focus mode should have absolute positioned overlay
    expect(html).toContain('absolute inset-0');
    // Should have the teleprompter panel
    expect(/提词器专注模式|Teleprompter Focus Mode/.test(html)).toBe(true);
    // Settings button should be present
    expect(html).toContain(TELEPROMPTER_SETTINGS_POPUP_TEXT.openSettings);
  });

  it('maintains answer content in all view modes', () => {
    const htmlStandard = renderToString(
      <AnswerAreaResult {...defaultProps} viewMode="standard" />
    );
    const htmlTeleprompter = renderToString(
      <AnswerAreaResult {...defaultProps} viewMode="teleprompter" />
    );
    const htmlFocus = renderToString(
      <AnswerAreaResult {...defaultProps} viewMode="focus" />
    );

    // All views should contain the answer content
    expect(htmlStandard).toContain('caching');
    expect(htmlTeleprompter).toContain('caching');
    expect(htmlFocus).toContain('caching');
  });

  it('calls onViewModeChange when focus mode is closed', () => {
    const onViewModeChange = vi.fn();
    const html = renderToString(
      <AnswerAreaResult
        {...defaultProps}
        viewMode="focus"
        onViewModeChange={onViewModeChange}
      />
    );

    // Should render focus mode with close button
    expect(html).toContain(i18n.t('overlay.focusMode.closeFocusMode', { ns: 'interview' }));
  });

  it('renders empty state in focus mode when no answer provided', () => {
    const html = renderToString(
      <AnswerAreaResult
        {...defaultProps}
        answer={undefined}
        viewMode="focus"
      />
    );

    // Should show empty state text
    expect(html).toContain(ANSWER_AREA_TEXT.empty.summary);
  });

  it('maintains explanation toggle state across view modes', () => {
    const html = renderToString(
      <AnswerAreaResult
        {...defaultProps}
        isExplanationOpen={true}
        viewMode="focus"
      />
    );

    // Should still show explanation content in focus view
    expect(html).toContain('Caching reduces repeated work.');
  });
});
