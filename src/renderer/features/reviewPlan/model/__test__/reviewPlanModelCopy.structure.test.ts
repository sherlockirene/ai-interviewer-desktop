import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const modelRoot = resolve(__dirname, '..');
const localizedFiles = [
  'reviewPlanWorkspaceModel.ts',
  'reviewPlanQueueDisplayFormatters.ts',
  'reviewPlanOverviewMapper.ts',
  'reviewPlanFutureLoadMapper.ts',
  'reviewPlanCompletionDeltaMapper.ts',
  'reviewPlanStageDisplayMapper.ts',
  'reviewPlanDiagnosisDisplayMapper.ts',
];

describe('review plan model copy structure', () => {
  it('routes display copy through the reviewPlan model text helper', () => {
    for (const file of localizedFiles) {
      const source = readFileSync(resolve(modelRoot, file), 'utf8');
      expect(source, file).toContain('reviewPlanModelText');
    }
  });
});
