import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const testRoot = resolve(import.meta.dirname);

describe('ReviewPlanService 测试边界', () => {
  it('按生成、重试生命周期和已有计划合并拆分测试文件', () => {
    const legacyPath = resolve(testRoot, 'ReviewPlanService.test.ts');
    const expectedFiles = [
      'ReviewPlanService.generation.test.ts',
      'ReviewPlanService.generationPolicy.test.ts',
      'ReviewPlanService.generationFallback.test.ts',
      'ReviewPlanService.lifecycle.test.ts',
      'ReviewPlanService.restart.test.ts',
      'ReviewPlanService.regenerate.test.ts',
      'ReviewPlanService.existingPlan.test.ts',
      'reviewPlanServiceTestFixtures.ts',
    ];

    expect(existsSync(legacyPath)).toBe(false);
    for (const fileName of expectedFiles) {
      const filePath = resolve(testRoot, fileName);
      expect(existsSync(filePath)).toBe(true);
      if (fileName.endsWith('.test.ts')) {
        expect(readFileSync(filePath, 'utf8')).toContain('describe(');
      }
    }
  });
});
