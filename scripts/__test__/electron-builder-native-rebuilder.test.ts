import { describe, expect, it } from 'vitest';

import builderConfig from '../../electron-builder';

describe('Electron Builder 原生依赖重建配置', () => {
  it('使用不扫描 pnpm 根目录悬空链接的受支持重建器', () => {
    // 中文：打包应用目录位于根 node_modules 下，默认重建器会遍历根目录中的开发依赖链接。
    expect(builderConfig.nativeRebuilder).toBe('legacy');
  });
});
