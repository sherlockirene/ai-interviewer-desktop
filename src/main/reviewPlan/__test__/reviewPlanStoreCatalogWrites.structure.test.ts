import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const writesPath = resolve(reviewPlanRoot, 'reviewPlanStoreCatalogWrites.ts');
const catalogPath = resolve(reviewPlanRoot, 'reviewPlanStoreCatalog.ts');

describe('reviewPlanStoreCatalogWrites module boundary', () => {
  it('将目录写入操作从只读目录工厂中独立出来', () => {
    expect(existsSync(writesPath)).toBe(true);

    const writesSource = readFileSync(writesPath, 'utf8');
    const catalogSource = readFileSync(catalogPath, 'utf8');

    expect(writesSource).toContain(
      'export const createReviewPlanStoreCatalogWrites'
    );
    expect(writesSource).toContain('saveStudyDirectionProposal');
    expect(writesSource).toContain('saveExamResult');
    expect(catalogSource).toContain(
      "from './reviewPlanStoreCatalogWrites'"
    );
    expect(catalogSource).not.toContain(
      'const saveStudyDirectionProposal = async'
    );
    expect(catalogSource).not.toContain('const saveExamResult = async');
  });
});
