import { describe, expect, it } from 'vitest';

import { ReplayRequestFreshnessPolicy } from '../ReplayRequestFreshnessPolicy';

describe('ReplayRequestFreshnessPolicy', () => {
  it('不同会话的同一目标不互相替代，同会话同目标才替代旧请求', () => {
    const policy = new ReplayRequestFreshnessPolicy();
    const sessionA = policy.begin('replay-card-review:session:A:card:card-1');
    const sessionB = policy.begin('replay-card-review:session:B:card:card-1');

    expect(policy.isCurrent(sessionA)).toBe(true);
    expect(policy.isCurrent(sessionB)).toBe(true);

    const newerA = policy.begin('replay-card-review:session:A:card:card-1');

    expect(policy.isCurrent(sessionA)).toBe(false);
    expect(policy.isCurrent(newerA)).toBe(true);
    expect(policy.isCurrent(sessionB)).toBe(true);
  });

  it('只取消指定的业务请求作用域', () => {
    const policy = new ReplayRequestFreshnessPolicy();
    const requestA = policy.begin(
      'interviewer-candidate-assessment:session:A:card:card-1'
    );
    const requestB = policy.begin(
      'interviewer-candidate-assessment:session:B:card:card-1'
    );

    policy.cancel('interviewer-candidate-assessment:session:A:card:card-1');

    expect(policy.isCurrent(requestA)).toBe(false);
    expect(policy.isCurrent(requestB)).toBe(true);
  });
});
