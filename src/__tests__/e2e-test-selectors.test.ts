// ai-interviewer/src/__tests__/e2e-test-selectors.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../../');

describe('E2E 测试选择器 — 与源码组件一致性', () => {
  it('发送按钮 aria-label 应与 helpers 中 SEND_BUTTON 一致', () => {
    const file = readFileSync(join(root, 'src/locales/en/interview.json'), 'utf8');
    const en = JSON.parse(file);
    const expectedLabel = en.pendingQuestionPanel.actions.sendAiRequest;
    expect(expectedLabel).toBe('Send AI Request');
    expect(`button[aria-label="${expectedLabel}"]`).toBe(
      'button[aria-label="Send AI Request"]',
    );
  });

  it('清空按钮 aria-label 应与 helpers 中 CLEAR_BUTTON 一致', () => {
    const file = readFileSync(join(root, 'src/locales/en/interview.json'), 'utf8');
    const en = JSON.parse(file);
    const expectedLabel = en.pendingQuestionPanel.actions.clear;
    expect(expectedLabel).toBe('Clear');
    expect(`button[aria-label="${expectedLabel}"]`).toBe(
      'button[aria-label="Clear"]',
    );
  });

  it('截图按钮 aria-label 应与 helpers 中一致', () => {
    const file = readFileSync(join(root, 'src/locales/en/interview.json'), 'utf8');
    const en = JSON.parse(file);
    const expectedLabel = en.pendingQuestionPanel.actions.screenshot;
    expect(expectedLabel).toBe('Screenshot');
  });

  it('Direct Image 按钮文本应与 helpers 中一致', () => {
    // directImage 不在 locale JSON 中，定义在 fallback 文本文件
    const file = readFileSync(
      join(root, 'src/renderer/features/interview/ui/pendingQuestionPanel/pendingQuestionPanelText.ts'),
      'utf8',
    );
    // 验证源码中包含 'Direct image' 文本（与 helpers 中 filter({ hasText: 'Direct image' }) 一致）
    expect(file).toMatch(/directImage:\s*['"]Direct image['"]/);
  });
});
