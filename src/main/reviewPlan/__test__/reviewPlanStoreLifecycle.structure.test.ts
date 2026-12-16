import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const lifecyclePath = resolve(reviewPlanRoot, 'reviewPlanStoreLifecycle.ts');
const catalogPath = resolve(reviewPlanRoot, 'reviewPlanStoreCatalog.ts');

describe('reviewPlanStoreLifecycle module boundary', () => {
  it('将计划状态、归档、恢复和删除操作从目录工厂中独立出来', () => {
    expect(existsSync(lifecyclePath)).toBe(true);

    const lifecycleSource = readFileSync(lifecyclePath, 'utf8');
    const catalogSource = readFileSync(catalogPath, 'utf8');

    expect(lifecycleSource).toContain('export const createReviewPlanStoreLifecycle');
    expect(lifecycleSource).toContain('archivePlan');
    expect(lifecycleSource).toContain('restorePlan');
    expect(catalogSource).toContain("from './reviewPlanStoreLifecycle'");
    expect(catalogSource).not.toContain("SET status = 'archived'");
  });
});
