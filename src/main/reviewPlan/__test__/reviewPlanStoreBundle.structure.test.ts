import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const bundlePath = resolve(reviewPlanRoot, 'reviewPlanStoreBundle.ts');
const catalogPath = resolve(reviewPlanRoot, 'reviewPlanStoreCatalog.ts');

describe('reviewPlanStoreBundle module boundary', () => {
  it('将当前计划 bundle 读取职责从目录工厂中独立出来', () => {
    expect(existsSync(bundlePath)).toBe(true);

    const bundleSource = readFileSync(bundlePath, 'utf8');
    const catalogSource = readFileSync(catalogPath, 'utf8');

    expect(bundleSource).toContain('export const getCurrentPlanBundle');
    expect(bundleSource).toContain('ReviewPlanStages');
    expect(bundleSource).toContain('ReviewPlanCards');
    expect(catalogSource).toContain("from './reviewPlanStoreBundle'");
    expect(catalogSource).not.toContain("'SELECT * FROM ReviewPlanStages");
  });
});
