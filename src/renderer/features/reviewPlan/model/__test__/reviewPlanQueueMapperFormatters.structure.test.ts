import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const modelRoot = resolve(__dirname, '..');
const formatterPath = resolve(
  modelRoot,
  'reviewPlanQueueDisplayFormatters.ts'
);
const mapperPath = resolve(modelRoot, 'reviewPlanQueueMapper.ts');

describe('reviewPlanQueueDisplayFormatters module boundary', () => {
  it('将队列时间与说明文案格式化从队列分组映射中独立出来', () => {
    expect(existsSync(formatterPath)).toBe(true);

    const formatterSource = readFileSync(formatterPath, 'utf8');
    const mapperSource = readFileSync(mapperPath, 'utf8');

    expect(formatterSource).toContain('export const formatScheduleLabel');
    expect(formatterSource).toContain('export const describeScheduleSummary');
    expect(mapperSource).toContain(
      "from './reviewPlanQueueDisplayFormatters'"
    );
    expect(mapperSource).not.toContain('const describeQueueArrangement =');
  });
});
