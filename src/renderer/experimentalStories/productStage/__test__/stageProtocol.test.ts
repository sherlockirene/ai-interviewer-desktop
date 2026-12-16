// 中文：即使同源也只接受当前画布发出的有限消息。
import { describe, expect, it } from 'vitest';
import { isStageMessage } from '../stageProtocol';
describe('stage messages', () => {
  const source = {} as Window;
  const origin = 'http://localhost:6010';
  const event = { origin, source, data: { version: 1, type: 'navigate', runId: 1, step: 'overview' } };
  it('accepts a known scene from the owned frame', () => expect(isStageMessage(event, origin, source)).toBe(true));
  it('accepts short narration updates from the owned frame', () => {
    expect(isStageMessage({ ...event, data: { version: 1, type: 'guide-progress', runId: 1, step: 'practice', caption: '缓慢滚动到复习计划' } }, origin, source)).toBe(true);
  });
  it('accepts the explicit exit command for Escape without conflating it with app takeover', () => {
    expect(isStageMessage({ ...event, data: { version: 1, type: 'exit', runId: 1 } }, origin, source)).toBe(true);
  });
  it('accepts the bounded tour completion handshake', () => {
    expect(isStageMessage({ ...event, data: { version: 1, type: 'finish', runId: 1 } }, origin, source)).toBe(true);
    expect(isStageMessage({ ...event, data: { version: 1, type: 'finished', runId: 1 } }, origin, source)).toBe(true);
  });
  it('rejects a different origin', () => expect(isStageMessage({ ...event, origin: 'https://example.com' }, origin, source)).toBe(false));
  it('rejects another window', () => expect(isStageMessage({ ...event, source: {} as Window }, origin, source)).toBe(false));
  it('rejects unknown scene and arbitrary payload', () => {
    expect(isStageMessage({ ...event, data: { ...event.data, step: 'settings' } }, origin, source)).toBe(false);
    expect(isStageMessage({ ...event, data: { ...event.data, url: 'https://example.com' } }, origin, source)).toBe(false);
  });
  it('rejects nonfinite run identity and invalid bounds', () => {
    expect(isStageMessage({ ...event, data: { ...event.data, runId: Number.NaN } }, origin, source)).toBe(false);
    expect(isStageMessage({ ...event, data: { version: 1, type: 'target-ready', runId: 1, step: 'overview', rect: { x: 0, y: 0, width: -1, height: 100 } } }, origin, source)).toBe(false);
  });
});
