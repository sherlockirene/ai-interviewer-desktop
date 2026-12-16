// 复盘与评分生产 UI、领域契约和视觉适配器的依赖边界测试。
// @vitest-environment node

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REVIEW_INSIGHT_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const DISPLAY_ADAPTER_DIR = join(
  REVIEW_INSIGHT_DIR,
  '../../../../domain/display/adapters'
);

describe('review insight production boundaries', () => {
  it('生产 UI 不从 Storybook 目录反向导入契约', () => {
    const productionFiles = readdirSync(REVIEW_INSIGHT_DIR)
      .filter(file => file.endsWith('.tsx'))
      .map(file => join(REVIEW_INSIGHT_DIR, file));

    for (const file of productionFiles) {
      expect(readFileSync(file, 'utf8')).not.toContain('__storybooks__');
    }
  });

  it('新版单卡视觉适配器与 legacy 通用适配器分文件维护', () => {
    expect(
      existsSync(join(DISPLAY_ADAPTER_DIR, 'candidateCardInsightAdapter.ts'))
    ).toBe(true);
    expect(
      existsSync(join(DISPLAY_ADAPTER_DIR, 'interviewerCardInsightAdapter.ts'))
    ).toBe(true);
  });
});
