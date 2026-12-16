import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const overviewRoot = resolve(__dirname, '..');
const actionsPath = resolve(overviewRoot, 'ReviewQueueEntryActions.tsx');
const panelPath = resolve(overviewRoot, 'ReviewQueuePanel.tsx');

describe('ReviewQueueEntryActions module boundary', () => {
  it('将唯一复习入口与继续、重开、巩固动作从队列面板中独立出来', () => {
    expect(existsSync(actionsPath)).toBe(true);

    const actionsSource = readFileSync(actionsPath, 'utf8');
    const panelSource = readFileSync(panelPath, 'utf8');

    expect(actionsSource).toContain(
      'export const ReviewQueueEntryActions'
    );
    expect(actionsSource).toContain('data-practice-entry');
    expect(panelSource).toContain("from './ReviewQueueEntryActions'");
    expect(panelSource).not.toContain('data-restart-plan-review');
  });
});
