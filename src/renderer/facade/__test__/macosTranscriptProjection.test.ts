import { describe, expect, it } from 'vitest';

import { createMacosTranscriptProjection } from '../../../preload/ai/request/stt/macosTranscriptProjection';

describe('createMacosTranscriptProjection', () => {
  it('replaces provisional text across cumulative rewrites', () => {
    const projection = createMacosTranscriptProjection();

    projection.apply({ sessionId: 's1', segmentId: 1, revision: 1, kind: 'partial', text: '每层时间关联' });
    projection.apply({ sessionId: 's1', segmentId: 1, revision: 2, kind: 'partial', text: '每层时间关联关联信息' });
    const result = projection.apply({ sessionId: 's1', segmentId: 1, revision: 3, kind: 'partial', text: '每一层时间关联信息' });

    expect(result).toMatchObject({
      decision: 'replace_partial',
      provisionalText: '每一层时间关联信息',
    });
  });

  it('commits one final per segment and ignores stale revisions', () => {
    const projection = createMacosTranscriptProjection();
    const partial = { sessionId: 's1', segmentId: 1, revision: 2, kind: 'partial' as const, text: '临时' };
    projection.apply(partial);

    expect(projection.apply({ ...partial, revision: 1 }).decision).toBe('ignore_stale');
    expect(projection.apply({ ...partial, revision: 3, kind: 'final', text: '确定' })).toMatchObject({ decision: 'commit_final', finalText: '确定', provisionalText: '' });
    expect(projection.apply({ ...partial, revision: 4, kind: 'final', text: '确定' }).decision).toBe('ignore_duplicate_final');
  });
});
