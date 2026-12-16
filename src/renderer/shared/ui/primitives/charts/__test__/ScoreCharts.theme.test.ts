// 真实评分组件的颜色出口约束，防止主题适配仅存在于演示页面。
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { findColorUses } from '../../../../../../../scripts/check-ui-colors';

/** 本轮已接入中央色表的生产评分组件。 */
const CONSUMERS = ['ScoreBarChart', 'ScoreGaugeChart', 'ScoreRingChart'];
it.each(CONSUMERS)('%s 的颜色全部来自语义角色', component => {
  const source = readFileSync(resolve(process.cwd(), `src/renderer/shared/ui/primitives/charts/${component}.tsx`), 'utf8');
  expect(source).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|(?:text|bg|border)-(?:zinc|white|amber|sky)-?\d*/i);
  expect(source).toContain('getScoreColor');
});

it('所有共享图表均只消费中央色表，评分不保留双出口', () => {
  const directory = resolve(process.cwd(), 'src/renderer/shared/ui/primitives/charts');
  const violations = readdirSync(directory).filter(file => /\.(ts|tsx)$/.test(file)).flatMap(file => {
    const path = `src/renderer/shared/ui/primitives/charts/${file}`;
    const source = readFileSync(resolve(process.cwd(), path), 'utf8');
    return findColorUses(path, source);
  });
  expect(violations.map(use => `${use.file}:${use.color}`)).toEqual([]);
  expect(readFileSync(resolve(directory, 'scoreSemantics.ts'), 'utf8')).not.toContain('getScoreThemeColor');
});

it.each([
  'src/renderer/shared/ui/reviewDimensionSemantics.ts',
  'src/renderer/features/reviewPlan/model/reviewPlanOverviewMapper.ts',
  'src/renderer/features/reviewPlan/ui/growth/CardGrowthTrendChart.tsx',
])('%s 不从调用方重新引入固定图表颜色', file => {
  expect(findColorUses(file, readFileSync(resolve(process.cwd(), file), 'utf8'))).toEqual([]);
});
