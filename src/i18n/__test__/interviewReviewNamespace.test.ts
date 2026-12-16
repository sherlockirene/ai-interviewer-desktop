// Tests verifying replay/interviewer review i18n namespace completeness.
import { describe, expect, it } from 'vitest';

import en from '../../locales/en/interview.json';
import zhCn from '../../locales/zh-CN/interview.json';

const getValue = (
  source: Record<string, unknown>,
  path: string
): unknown =>
  path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in current) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);

describe('interview review i18n namespace', () => {
  it('contains replay review panel text in zh-CN and en', () => {
    for (const locale of [zhCn, en]) {
      expect(getValue(locale, 'replayReview.panel.cardTitle')).toBeDefined();
      expect(getValue(locale, 'replayReview.panel.sessionTitle')).toBeDefined();
      expect(getValue(locale, 'replayReview.panel.cardFailed')).toBeDefined();
      expect(getValue(locale, 'replayReview.panel.sessionFailed')).toBeDefined();
      expect(getValue(locale, 'replayReview.panel.errorCode')).toBeDefined();
      expect(getValue(locale, 'replayReview.actions.regenerateReview')).toBeDefined();
      expect(
        getValue(locale, 'replayReview.actions.regenerateSessionReview')
      ).toBeDefined();
      expect(
        getValue(locale, 'replayReview.actions.retrySessionNarrative')
      ).toBeDefined();
      expect(getValue(locale, 'replayReview.display.intent')).toBeDefined();
      expect(getValue(locale, 'replayReview.display.overallSummary')).toBeDefined();
      expect(getValue(locale, 'replayReview.display.priorityCards')).toBeDefined();
    }
  });

  it('contains replay detail coverage text in zh-CN and en', () => {
    for (const locale of [zhCn, en]) {
      expect(
        getValue(locale, 'replayDetail.coverage.intervieweeTitle')
      ).toBeDefined();
      expect(
        getValue(locale, 'replayDetail.coverage.interviewerTitle')
      ).toBeDefined();
      expect(getValue(locale, 'replayDetail.coverage.summary')).toBeDefined();
      expect(
        getValue(locale, 'replayDetail.coverage.completeMissing')
      ).toBeDefined();
      expect(
        getValue(locale, 'replayDetail.coverage.generateDirectly')
      ).toBeDefined();
      expect(getValue(locale, 'replayDetail.coverage.cancel')).toBeDefined();
    }
  });

  it('contains interviewer review panel text in zh-CN and en', () => {
    for (const locale of [zhCn, en]) {
      expect(getValue(locale, 'interviewerReview.cardTitle')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.sessionTitle')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.assessmentFailed')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.sessionFailed')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.errorCode')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.confirmNextQuestion')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.regenerateNextQuestion')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.retryNextQuestion')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.display.summary')).toBeDefined();
      expect(getValue(locale, 'interviewerReview.display.score')).toBeDefined();
      expect(
        getValue(locale, 'interviewerReview.display.hiringRecommendation')
      ).toBeDefined();
      expect(
        getValue(locale, 'interviewerReview.display.hiringRecommendationDetail')
      ).toBeDefined();
    }
  });

  it('contains card actions menu review text in zh-CN and en', () => {
    for (const locale of [zhCn, en]) {
      expect(getValue(locale, 'cardActions.generateReview')).toBeDefined();
      expect(getValue(locale, 'cardActions.regenerateReview')).toBeDefined();
      expect(getValue(locale, 'cardActions.generateAssessment')).toBeDefined();
      expect(getValue(locale, 'cardActions.regenerateAssessment')).toBeDefined();
      expect(getValue(locale, 'cardActions.generatingReview')).toBeDefined();
    }
  });

  it('provides English replay action and navigation labels', () => {
    expect(getValue(en, 'replayReview.actions.regenerateReview')).toBe(
      'Regenerate review'
    );
    expect(getValue(en, 'replayDetail.header.reviewSession')).toBe(
      'Review Session'
    );
    expect(getValue(en, 'replayDetail.header.export')).toBe('Export');
    expect(getValue(en, 'replayDetail.search.label')).toBe('Search cards');
  });
});
