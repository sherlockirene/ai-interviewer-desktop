import { describe, expect, it } from 'vitest';
import { buildQaTelemetryGroupId } from '../qaTelemetryGroup';

describe('QA Token telemetry 作用域', () => {
  it('同卡片重试和跨会话同卡片必须生成不同的分组标识', () => {
    const firstRequest = buildQaTelemetryGroupId({
      cardId: 'card-1',
      sessionId: 'session-a',
      requestId: '1',
    });
    const retriedRequest = buildQaTelemetryGroupId({
      cardId: 'card-1',
      sessionId: 'session-a',
      requestId: '2',
    });
    const otherSessionRequest = buildQaTelemetryGroupId({
      cardId: 'card-1',
      sessionId: 'session-b',
      requestId: '1',
    });

    expect(firstRequest).toBe(
      'qa:session:session-a:card:card-1:request:1'
    );
    expect(retriedRequest).not.toBe(firstRequest);
    expect(otherSessionRequest).not.toBe(firstRequest);
  });
});
