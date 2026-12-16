import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const panelPath = resolve(
  process.cwd(),
  'src/renderer/features/interview/ui/PendingQuestionPanel.tsx'
);
const viewPath = resolve(
  process.cwd(),
  'src/renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionPanelView.tsx'
);

describe('PendingQuestionPanel smart/dumb boundary', () => {
  it('把页面 JSX 放进无状态 View，并让容器保留服务与状态编排', () => {
    expect(existsSync(viewPath)).toBe(true);
    if (!existsSync(viewPath)) return;

    const panelSource = readFileSync(panelPath, 'utf8');
    const viewSource = readFileSync(viewPath, 'utf8');

    expect(panelSource).toContain('PendingQuestionPanelView');
    expect(panelSource).toContain('useSettingsStore');
    expect(panelSource).toContain('useShortcutActionWiring');
    expect(panelSource).not.toContain('OcrService');
    expect(panelSource).not.toContain('TesseractOcrProvider');
    expect(panelSource).not.toContain('<PendingQuestionEditor');
    expect(panelSource).not.toContain('<SttCapturePanel');

    expect(viewSource).toContain('<PendingQuestionEditor');
    expect(viewSource).toContain('<SttCapturePanel');
    expect(viewSource).not.toContain('OcrService');
    expect(viewSource).not.toContain('useSettingsStore');
    expect(viewSource).not.toContain('useShortcutActionWiring');
    expect(viewSource).not.toContain('useState');
    expect(viewSource).not.toContain('useEffect');
  });
});
