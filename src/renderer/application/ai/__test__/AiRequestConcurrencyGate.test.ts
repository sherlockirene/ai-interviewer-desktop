import { describe, expect, it } from 'vitest';
import { AiRequestConcurrencyGate } from '../AiRequestConcurrencyGate';

describe('AI 请求并发名额', () => {
  it('排队期间取消请求后，不占名额且不阻塞后续问题', async () => {
    const gate = new AiRequestConcurrencyGate();
    const first = gate.tryAcquire('replay', 1);
    const abort = new AbortController();
    const cancelled = gate.acquire('replay', 1, abort.signal);
    const next = gate.acquire('replay', 1);
    abort.abort();
    first?.release();
    expect(await cancelled).toBeNull();
    const nextLease = await next;
    expect(nextLease).not.toBeNull();
    nextLease?.release();
    expect(gate.getActiveCount('replay')).toBe(0);
  });
  it('按来源隔离名额，并按 FIFO 唤醒满载后的请求', async () => {
    const gate = new AiRequestConcurrencyGate();
    const first = gate.tryAcquire('replay', 1);
    expect(first).not.toBeNull();
    const granted: string[] = [];
    let thirdWasGranted = false;
    const second = gate.acquire('replay', 1).then(lease => {
      granted.push('second');
      return lease;
    });
    const third = gate.acquire('replay', 1).then(lease => {
      thirdWasGranted = true;
      granted.push('third');
      return lease;
    });
    const interview = gate.tryAcquire('interview', 1);

    expect(interview).not.toBeNull();
    expect(gate.getActiveCount('replay')).toBe(1);
    first?.release();
    const secondLease = await second;
    expect(granted).toEqual(['second']);
    expect(thirdWasGranted).toBe(false);

    secondLease.release();
    secondLease.release();
    const thirdLease = await third;
    expect(granted).toEqual(['second', 'third']);
    expect(gate.getActiveCount('replay')).toBe(1);

    thirdLease.release();
    interview?.release();
    expect(gate.getActiveCount('replay')).toBe(0);
    expect(gate.getActiveCount('interview')).toBe(0);
  });
});
