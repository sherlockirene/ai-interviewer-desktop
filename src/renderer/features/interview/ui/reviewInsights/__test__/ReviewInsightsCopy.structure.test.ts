import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewInsightsRoot = resolve(__dirname, '..');
const proxyFiles = [
  'CandidateReviewState.tsx',
  'ReviewSectionHeader.tsx',
  'CandidateSessionReviewPresentation.tsx',
  'ReviewInsightSurface.tsx',
  'InterviewerSessionQuestionEvidence.tsx',
  'InterviewerSessionDecisionOverview.tsx',
  'InterviewerAssessmentSignals.tsx',
  'ReviewDataProvenance.tsx',
  'SingleCardResultCompleteness.tsx',
  'CandidateDimensionWorkspace.tsx',
  'InterviewerDimensionWorkspace.tsx',
];

describe('review insight copy structure', () => {
  it('routes fixed review copy through the interview namespace proxy', () => {
    for (const file of proxyFiles) {
      const source = readFileSync(resolve(reviewInsightsRoot, file), 'utf8');
      expect(source, file).toContain('createI18nTextProxy');
      expect(source, file).toContain("'interview'");
    }
  });
});
