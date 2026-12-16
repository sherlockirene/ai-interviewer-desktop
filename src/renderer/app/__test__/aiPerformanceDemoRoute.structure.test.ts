// 开发性能 Demo 路由的结构约束测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AI performance demo route', () => {
  it('只在开发环境条件分支内注册 Demo 页面', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/renderer/app/routes.tsx'),
      'utf8'
    );

    expect(source).toContain('PerformanceIsolationDemoPage');
    expect(source).not.toMatch(
      /import\s+\{\s*PerformanceIsolationDemoPage\s*\}\s+from/
    );
    expect(source).toMatch(
      /lazy\(\(\)\s*=>\s*import\(['"]\.\.\/dev\/performance\/PerformanceIsolationDemoPage['"]\)/
    );
    expect(source).toContain('path="/dev/ai-performance-demo"');
    expect(source).toMatch(
      /const rendererEnvironment = import\.meta\.env;[\s\S]*const isPerformanceDemoEnabled = rendererEnvironment\?\.DEV === true;/
    );
    expect(source).toMatch(
      /isPerformanceDemoEnabled\s*&&\s*PerformanceIsolationDemoPage\s*\?\s*\([\s\S]*path="\/dev\/ai-performance-demo"/
    );
  });

  it('不会把 Suspense 直接作为 Router main 的 Routes 子节点', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/renderer/app/routes.tsx'),
      'utf8'
    );

    // 中文：electron-router-dom 会把 main 交给 Routes，第一层只能是 Route 或 Fragment。
    expect(source).not.toMatch(/main=\{\s*<Suspense/);
    expect(source).toMatch(/export const AppRouteTree = \(\s*<Route\b/);
    expect(source).toMatch(
      /<Suspense\s+fallback=\{null\}>\s*<Router\s+main=\{AppRouteTree\}\s*\/>\s*<\/Suspense>/
    );
  });
});
