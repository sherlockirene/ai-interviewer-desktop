// 补丁头的行数必须与实际内容一致，避免干净安装被 pnpm 拒绝。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('dependency patch integrity', () => {
  for (const file of readdirSync('patches').filter(file => file.endsWith('.patch'))) {
    it(`${file} declares exact hunk lengths`, () => {
      const lines = readFileSync(join('patches', file), 'utf8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const header = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(lines[i]);
        if (!header) continue;
        let original = 0; let patched = 0;
        for (let j = i + 1; j < lines.length && !lines[j].startsWith('@@') && !lines[j].startsWith('diff --git'); j++) {
          if (lines[j].startsWith(' ')) { original++; patched++; }
          else if (lines[j].startsWith('-')) original++;
          else if (lines[j].startsWith('+')) patched++;
        }
        expect(original, lines[i]).toBe(Number(header[1] ?? 1));
        expect(patched, lines[i]).toBe(Number(header[2] ?? 1));
      }
    });
  }
});
