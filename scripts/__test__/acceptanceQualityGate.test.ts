// 中文：统一验收入口与 CI/发布依赖必须执行同一套串行检查。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('视觉验收强制检查', () => {
  it('框架回归使用专用自动发现配置而不是手写测试文件列表', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(scripts['test:acceptance:framework']).toContain('-c vitest.acceptance-framework.config.ts');
    expect(scripts['test:acceptance:framework']).not.toContain('.test.ts');
    const config = readFileSync('vitest.acceptance-framework.config.ts', 'utf8');
    expect(config).toContain('src/renderer/dev/storybook/__test__/**/*.test.');
    expect(config).toContain('fileParallelism: false');
  });
  it('统一命令包括框架、边界、类型、构建和明暗串行交互', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
    const gate = scripts['check:acceptance'] ?? '';
    for (const step of ['lint:storybook-boundaries', 'typecheck', 'test:acceptance:framework', 'storybook:acceptance:build', 'ACCEPTANCE_MODE=light'])
      expect(gate).toContain(step);
    expect(gate.split('test:acceptance').length).toBe(4);
    // 中文：Docs 浏览器回归读取正式编译样式，干净 CI 必须先生成构建产物。
    expect(gate.indexOf('storybook:acceptance:build')).toBeLessThan(gate.indexOf('test:acceptance:framework'));
    expect(scripts['test:acceptance:framework']).toContain('--maxWorkers=1 --no-file-parallelism');
  });
  it('CI 和发布都要求统一验收，不跳过失败', () => {
    const path = '.github/workflows/visual-acceptance.yml';
    expect(existsSync(path)).toBe(true);
    const workflow = readFileSync(path, 'utf8');
    expect(workflow).toContain('pull_request:');
    expect(workflow).toContain('workflow_call:');
    expect(workflow).toContain('pnpm check:acceptance');
    expect(workflow).not.toContain('continue-on-error');
    const releaseWorkflow = readFileSync('.github/workflows/release.yml', 'utf8');
    expect(releaseWorkflow).toContain('needs: visual-acceptance');
    expect(releaseWorkflow).toContain('dist/v*/*.dmg.blockmap');
    expect(releaseWorkflow).toContain('dist/v*/*.zip.blockmap');
  });
});
