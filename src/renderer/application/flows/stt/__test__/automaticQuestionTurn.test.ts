import { describe, expect, it, vi } from 'vitest';
import { createAutomaticQuestionTurn, createAutomaticQuestionRunner } from '../automaticQuestionTurn';

describe('对方语音自动定稿', () => {
  it('按配置的 900 毫秒定稿，不额外等待两秒', () => {
    const turn = createAutomaticQuestionTurn({ silenceMs: 900 });
    turn.observe({ nowMs: 0, speech: true });
    turn.observe({ nowMs: 100, speech: false });
    expect(turn.observe({ nowMs: 999, speech: false })).toBe(false);
    expect(turn.observe({ nowMs: 1000, speech: false })).toBe(true);
  });
  it('先有语音，再持续静音达到阈值时只产生一次候选', () => {
    const turn = createAutomaticQuestionTurn({ silenceMs: 2000 });
    expect(turn.observe({ nowMs: 0, speech: false })).toBe(false);
    expect(turn.observe({ nowMs: 3000, speech: false })).toBe(false);
    expect(turn.observe({ nowMs: 3100, speech: true })).toBe(false);
    expect(turn.observe({ nowMs: 3200, speech: false })).toBe(false);
    expect(turn.observe({ nowMs: 5100, speech: false })).toBe(false);
    expect(turn.observe({ nowMs: 5200, speech: false })).toBe(true);
    expect(turn.observe({ nowMs: 9000, speech: false })).toBe(false);
  });
  it('短暂停顿后继续说话时重置静音计时，新语音进入下一轮', () => {
    const turn = createAutomaticQuestionTurn({ silenceMs: 2000 });
    turn.observe({ nowMs: 0, speech: true });
    turn.observe({ nowMs: 100, speech: false });
    turn.observe({ nowMs: 1500, speech: true });
    turn.observe({ nowMs: 1600, speech: false });
    expect(turn.observe({ nowMs: 2500, speech: false })).toBe(false);
    expect(turn.observe({ nowMs: 3600, speech: false })).toBe(true);
    turn.observe({ nowMs: 3700, speech: true });
    turn.observe({ nowMs: 3800, speech: false });
    expect(turn.observe({ nowMs: 5800, speech: false })).toBe(true);
    turn.reset();
    expect(turn.observe({ nowMs: 9000, speech: false })).toBe(false);
  });
  it('候选轮次使用同一提交业务，并在会话关闭后忽略迟到结果', async () => {
    let finish: ((success: boolean) => void) | undefined;
    const calls: number[] = [];
    const runner = createAutomaticQuestionRunner({
      silenceMs: 2000,
      submit: () => { calls.push(1); return new Promise<boolean>(resolve => { finish = resolve; }); },
      onCompleted: () => { calls.push(2); },
    });
    runner.observe({ nowMs: 0, speech: true });
    runner.observe({ nowMs: 100, speech: false });
    runner.observe({ nowMs: 2100, speech: false });
    await Promise.resolve();
    runner.observe({ nowMs: 2200, speech: true });
    runner.observe({ nowMs: 2300, speech: false });
    runner.observe({ nowMs: 4300, speech: false });
    expect(calls).toEqual([1]);
    runner.reset();
    finish?.(true);
    await Promise.resolve();
    expect(calls).toEqual([1]);
  });
  it('提交排队后会话已关闭时不发起请求', async () => {
    let calls = 0;
    const runner = createAutomaticQuestionRunner({ silenceMs: 2000, submit: async () => { calls += 1; return true; } });
    runner.observe({ nowMs: 0, speech: true });
    runner.observe({ nowMs: 100, speech: false });
    runner.observe({ nowMs: 2100, speech: false });
    runner.reset();
    await Promise.resolve();
    expect(calls).toBe(0);
  });
  it('上一轮提交期间的新候选在成功后继续处理', async () => {
    let finish: ((success: boolean) => void) | undefined;
    let calls = 0;
    const runner = createAutomaticQuestionRunner({ silenceMs: 2000, submit: () => {
      calls += 1;
      return calls === 1 ? new Promise<boolean>(resolve => { finish = resolve; }) : Promise.resolve(true);
    } });
    runner.observe({ nowMs: 0, speech: true });
    runner.observe({ nowMs: 100, speech: false });
    runner.observe({ nowMs: 2100, speech: false });
    await Promise.resolve();
    runner.observe({ nowMs: 2200, speech: true });
    runner.observe({ nowMs: 2300, speech: false });
    runner.observe({ nowMs: 4300, speech: false });
    expect(calls).toBe(1);
    finish?.(true);
    await vi.waitFor(() => expect(calls).toBe(2));
  });
  it('前题 AI 未完成时逐题启动后续候选，不折叠多题', async () => {
    const finishes: Array<(success: boolean) => void> = [];
    const runner = createAutomaticQuestionRunner({
      silenceMs: 2000,
      submit: () =>
        new Promise<boolean>(resolve => {
          finishes.push(resolve);
        }),
    });
    const finalizeTurn = (startMs: number) => {
      runner.observe({ nowMs: startMs, speech: true });
      runner.observe({ nowMs: startMs + 100, speech: false });
      runner.observe({ nowMs: startMs + 2100, speech: false });
    };

    finalizeTurn(0);
    await vi.waitFor(() => expect(finishes).toHaveLength(1));
    finalizeTurn(2200);
    await vi.waitFor(() => expect(finishes).toHaveLength(2));
    finalizeTurn(4400);
    await vi.waitFor(() => expect(finishes).toHaveLength(3));

    for (const finish of finishes) finish(true);
  });
});
