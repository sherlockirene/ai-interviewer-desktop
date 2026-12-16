import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('lint command contract', () => {
  it('结构检查包含独立颜色守卫', () => {
    const scripts = JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts;
    expect(scripts['lint:structure']).toContain('check-ui-colors.ts');
  });
  it('gives Biome an explicit workspace target and does not hide empty scans', () => {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')
    ) as { scripts?: Record<string, string> };

    expect(packageJson.scripts?.lint).toBe('biome lint .');
    expect(packageJson.scripts?.['lint:fix']).toBe('biome lint --write .');
    expect(packageJson.scripts?.lint).not.toContain(
      '--no-errors-on-unmatched'
    );
  });

  it('excludes generated Storybook output from source linting', () => {
    const biomeConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'biome.json'), 'utf8')
    ) as { files?: { ignore?: string[] } };

    expect(biomeConfig.files?.ignore).toContain('storybook-static');
  });
});
