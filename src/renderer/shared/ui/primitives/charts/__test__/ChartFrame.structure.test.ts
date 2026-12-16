// ECharts 初始化入口的共享架构约束测试。
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const RENDERER_ROOT = resolve(process.cwd(), 'src/renderer');

/**
 * 递归收集渲染进程源码。
 *
 * @param directory 当前检查的源码目录。
 */
const collectSourceFiles = (directory: string): string[] => {
  const sourceFiles: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      // 结构约束只扫描生产源码，测试允许直接创建实例验证底层行为。
      if (entry.name === '__test__') continue;
      sourceFiles.push(...collectSourceFiles(path));
      continue;
    }
    if (/\.(?:ts|tsx)$/u.test(entry.name)) sourceFiles.push(path);
  }
  return sourceFiles;
};

describe('ChartFrame 结构边界', () => {
  it('所有 ECharts 实例只允许由共享 ChartFrame 初始化', () => {
    const initializationFiles = collectSourceFiles(RENDERER_ROOT).filter(
      path => {
        const source = readFileSync(path, 'utf8');
        const importsNamedInit =
          /import\s*\{[^}]*\binit\b[^}]*\}\s*from\s*['"]echarts(?:\/core)?['"]/su.test(
            source
          );
        const importsEChartsNamespace =
          /import\s+(?:\*\s+as\s+\w+|\w+)\s+from\s+['"]echarts(?:\/core)?['"]/u.test(
            source
          );
        return (
          importsNamedInit ||
          (importsEChartsNamespace && /\.init\s*\(/u.test(source))
        );
      }
    );

    expect(initializationFiles).toEqual([
      resolve(
        RENDERER_ROOT,
        'shared/ui/primitives/charts/ChartFrame.tsx'
      ),
    ]);
  });
});
