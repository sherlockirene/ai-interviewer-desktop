// 中文：设置分组不生成贯穿内容的装饰线；选中态由卡片自身负责。
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('does not add a decorative pseudo-element to every settings group', () => {
  const styles = readFileSync(
    new URL('../../../../../globals.css', import.meta.url),
    'utf8'
  );
  expect(/\.settings-section-frame\s*::before\s*\{/.test(styles)).toBe(false);
});
