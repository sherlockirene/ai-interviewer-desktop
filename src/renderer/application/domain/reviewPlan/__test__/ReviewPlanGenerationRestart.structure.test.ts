import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const restartPath = resolve(
  reviewPlanRoot,
  'ReviewPlanGenerationRestart.ts'
);
const lifecyclePath = resolve(
  reviewPlanRoot,
  'ReviewPlanGenerationLifecycle.ts'
);

describe('ReviewPlanGenerationRestart module boundary', () => {
  it('将重试与重新生成流程从生命周期类中独立出来', () => {
    expect(existsSync(restartPath)).toBe(true);

    const restartSource = readFileSync(restartPath, 'utf8');
    const lifecycleSource = readFileSync(lifecyclePath, 'utf8');

    expect(restartSource).toContain(
      'export class ReviewPlanGenerationRestartCoordinator'
    );
    expect(restartSource).toContain('createRestartGenerationJob');
    expect(lifecycleSource).toContain(
      "from './ReviewPlanGenerationRestart'"
    );
    expect(lifecycleSource).not.toContain(
      'private async restartGenerationJob('
    );
  });
});
