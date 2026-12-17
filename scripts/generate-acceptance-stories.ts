// 中文：从唯一能力矩阵生成可被 Storybook 静态索引的 CSF 壳；不生成产品 UI。
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ACCEPTANCE_GROUPS,
  ACCEPTANCE_SCENES,
  DEFERRED_SUBSCRIPTION_TEST_TAG,
} from '../src/renderer/dev/storybook/fullApplicationAcceptanceMatrix';

const checkOnly = process.argv.includes('--check');
const quoteSingle = (value: string) =>
  `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
let failed = false;
for (const group of ACCEPTANCE_GROUPS) {
  const entries = Object.entries(ACCEPTANCE_SCENES).filter(([, scene]) =>
    scene.storyId.startsWith(`${group.id}--`)
  );
  const source = [
    '// 中文：由能力矩阵生成；修改矩阵后运行 pnpm storybook:acceptance:sync，禁止手写另一份清单。',
    'import {',
    '  acceptanceMeta,',
    '  acceptanceStoryFactory,',
    "} from './acceptanceStoryFactory';",
    'const meta = {',
    `  ...acceptanceMeta('${group.id}', '${group.title}'),`,
    `  id: '${group.id}',`,
    `  title: '${group.title}',`,
    '};',
    'export default meta;',
    ...entries.map(([id, scene]) => {
      const suffix = scene.storyId.split('--')[1];
      const exportName = suffix
        .split('-')
        .map(word => word[0].toUpperCase() + word.slice(1))
        .join('');
      return [
        `export const ${exportName} = {`,
        `  ...acceptanceStoryFactory('${id}'),`,
        `  name: '${scene.label}',`,
        ...(scene.testSkipReason
          ? [
              `  tags: ['${DEFERRED_SUBSCRIPTION_TEST_TAG}'],`,
              '  parameters: {',
              '    docs: {',
              '      description: {',
              '        story:',
              `          ${quoteSingle(scene.testSkipReason)},`,
              '      },',
              '    },',
              '  },',
            ]
          : []),
        `  play: acceptanceStoryFactory('${id}').play,`,
        '};',
      ].join('\n');
    }),
    '',
  ].join('\n');
  const path = resolve(
    process.cwd(),
    `src/renderer/app/__storybooks__/acceptance/${group.file}.stories.tsx`
  );
  if (checkOnly) {
    const normalize = (value: string) =>
      value.replace(/\s/g, '').replace(/,(?=[}\])])/g, '');
    if (normalize(readFileSync(path, 'utf8')) !== normalize(source)) {
      process.stderr.write(
        `${group.file} 与能力矩阵不同步，请运行 pnpm storybook:acceptance:sync\n`
      );
      failed = true;
    }
  } else writeFileSync(path, source);
}
if (failed) process.exitCode = 1;
