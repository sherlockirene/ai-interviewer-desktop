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

describe('review insights i18n namespace', () => {
  it('contains copy for status, dimensions, audio recovery and review headers', () => {
    const paths = [
      'reviewInsights.sectionHeader.candidate.perspective',
      'reviewInsights.sectionHeader.interviewer.session',
      'reviewInsights.sectionHeader.status.partial',
      'reviewInsights.dimensions.relevance',
      'reviewInsights.candidateSession.scoreBand.strong',
      'reviewInsights.surface.status.empty',
      'reviewInsights.surface.incomplete.insightTitle',
      'replayReview.audioRecovery.title',
      'replayReview.audioRecovery.processingStatus.ready',
    ];

    for (const locale of [zhCn, en]) {
      for (const path of paths) {
        expect(getValue(locale, path), path).toBeDefined();
      }
    }
  });

  it('provides the requested English review labels with translated values', () => {
    const expectedEnglishLabels: Record<string, string> = {
      'reviewInsights.sectionHeader.candidate.perspective': 'Candidate perspective',
      'reviewInsights.sectionHeader.candidate.card': 'Card review',
      'reviewInsights.sectionHeader.priority.high': 'High priority',
      'reviewInsights.singleCard.context.summary': 'Review conclusion',
      'reviewInsights.singleCard.context.intent': 'Question understanding',
      'reviewInsights.singleCard.context.focus': 'Review focus',
      'reviewInsights.singleCard.overview.radarTitle': 'Five-dimensional profile',
      'reviewInsights.singleCard.overview.contributionTitle': 'Weighted contribution',
      'reviewInsights.dimensions.relevance': 'Relevance',
      'reviewInsights.dimensions.reliability': 'Reliability',
      'reviewInsights.dimensions.coverage': 'Coverage',
      'reviewInsights.dimensions.substantiation': 'Substantiation',
      'reviewInsights.dimensions.clarity': 'Clarity',
    };

    for (const [path, expected] of Object.entries(expectedEnglishLabels)) {
      expect(getValue(en, path), path).toBe(expected);
    }
  });
});
