// details 阶段（展开结构化详情）状态机测试：位于 job 与 devices 之间，
// 仅该阶段受控展开「展开更多」详情区，进入 devices 后自动收起。
import { describe, expect, it } from 'vitest';
import {
  JOURNEY_PHASES,
  buildPhaseState,
} from '../usePrototypeJourney';

describe('journey details phase', () => {
  it('inserts details between job and devices', () => {
    const jobIndex = JOURNEY_PHASES.indexOf('job');
    expect(JOURNEY_PHASES[jobIndex + 1]).toBe('details');
    expect(JOURNEY_PHASES[jobIndex + 2]).toBe('devices');
  });

  it('expands structured details only in details phase', () => {
    const details = buildPhaseState('details');
    expect(details.structuredDetailsExpanded).toBe(true);
    // 两侧提取均已完成，摘要视图可展开
    expect(details.resumeRun.status).toBe('done');
    expect(details.jobRun.status).toBe('done');

    expect(buildPhaseState('job').structuredDetailsExpanded).toBe(false);
    expect(buildPhaseState('devices').structuredDetailsExpanded).toBe(false);
    expect(
      buildPhaseState('sessionReview').structuredDetailsExpanded
    ).toBe(false);
  });
});
