// 面试与复习的音频证据必须共享完整的生产音频组件。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readSource = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

describe('practice audio evidence reuse', () => {
  it('复习音频直接组合生产音频摘要而不是只复刻胶囊外观', () => {
    const practiceSource = readSource('../PracticeAudioEvidence.tsx');
    const interviewSource = readSource(
      '../../../../interview/ui/replayReview/CardAudioBindingsSummary.tsx'
    );
    const productionImport =
      'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary';

    expect(practiceSource).toContain(productionImport);
    expect(practiceSource).toContain('<CardAudioBindingsSummary');
    expect(interviewSource).toContain('AudioEvidenceCapsule');
  });
});
