import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const detailPath = resolve(
  process.cwd(),
  'src/renderer/features/interview/ui/InterviewReplayDetail.tsx'
);
const viewPath = resolve(
  process.cwd(),
  'src/renderer/features/interview/ui/InterviewReplayDetailView.tsx'
);

describe('InterviewReplayDetail smart/dumb boundary', () => {
  it('把复盘详情 JSX 放进无状态 View，并让容器保留生命周期与快捷键编排', () => {
    expect(existsSync(viewPath)).toBe(true);
    if (!existsSync(viewPath)) return;

    const detailSource = readFileSync(detailPath, 'utf8');
    const viewSource = readFileSync(viewPath, 'utf8');

    expect(detailSource).toContain('InterviewReplayDetailView');
    expect(detailSource).toContain('useShortcutActionWiring');
    expect(detailSource).toContain('useState');
    expect(detailSource).not.toContain('<InterviewReplayOverlaySection');
    expect(detailSource).not.toContain('<InterviewReplayMetaEditor');

    expect(viewSource).toContain('<InterviewReplayOverlaySection');
    expect(viewSource).toContain('<InterviewReplayMetaEditor');
    expect(viewSource).not.toContain('useState');
    expect(viewSource).not.toContain('useEffect');
    expect(viewSource).not.toContain('useShortcutActionWiring');
  });
});
