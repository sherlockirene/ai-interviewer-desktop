// macOS STT 隐私安全诊断元数据测试。
import { describe, expect, it } from 'vitest';

import {
  buildMacosSttDiagnosticMeta,
  createMacosSttDiagnosticSession,
  resolveMacosSttDiagnosticCorrelation,
  resolveMacosSttTextRelation,
} from '../macosSttDiagnostic';

describe('macosSttDiagnostic', () => {
  it('builds correlation metadata without transcript content', () => {
    const meta = buildMacosSttDiagnosticMeta({
      sessionId: 'session-7',
      eventSeq: 3,
      kind: 'final',
      text: '敏感转写',
      baseline: '敏感',
      decision: 'append_final',
      outputText: '转写',
    });

    expect(meta).toMatchObject({
      sessionId: 'session-7',
      eventSeq: 3,
      kind: 'final',
      sourceLength: 4,
      outputLength: 2,
      relation: 'extends',
      decision: 'append_final',
    });
    expect(meta.sourceHash).toBeTypeOf('string');
    expect(meta.outputHash).toBeTypeOf('string');
    expect(JSON.stringify(meta)).not.toContain('敏感');
    expect(JSON.stringify(meta)).not.toContain('转写');
  });

  it('classifies initial, same, extension, overlap, and rewrite inputs', () => {
    expect(resolveMacosSttTextRelation('', '第一段')).toBe('initial');
    expect(resolveMacosSttTextRelation('第一段', '第一段')).toBe('same');
    expect(resolveMacosSttTextRelation('第一段', '第一段第二段')).toBe(
      'extends'
    );
    expect(resolveMacosSttTextRelation('第一段结尾', '结尾第二段')).toBe(
      'overlap'
    );
    expect(resolveMacosSttTextRelation('第一段', '完全改写')).toBe('rewrite');
  });

  it('correlates a normalized final with the later Pending write', () => {
    const session = createMacosSttDiagnosticSession('session-8');

    session.recordOutput('最终增量', 9);

    expect(resolveMacosSttDiagnosticCorrelation('最终增量')).toEqual({
      sessionId: 'session-8',
      eventSeq: 9,
    });
  });
});
