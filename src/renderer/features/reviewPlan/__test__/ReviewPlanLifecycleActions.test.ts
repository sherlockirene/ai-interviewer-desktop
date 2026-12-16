import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import { createReviewPlanLifecycleActions } from '../ReviewPlanLifecycleActions';

const modulePath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ReviewPlanLifecycleActions.ts'
);

const createFacade = () =>
  ({
    updatePlanStatus: vi.fn().mockResolvedValue(null),
    archivePlan: vi.fn().mockResolvedValue(null),
    restorePlan: vi.fn().mockResolvedValue(null),
  }) as unknown as Pick<
    ReviewPlanFacade,
    'updatePlanStatus' | 'archivePlan' | 'restorePlan'
  >;

describe('ReviewPlanLifecycleActions', () => {
  it('把计划生命周期动作抽成独立模块', () => {
    expect(existsSync(modulePath)).toBe(true);
    const source = readFileSync(modulePath, 'utf8');
    expect(source).toContain('createReviewPlanLifecycleActions');
    expect(source).not.toContain("from 'react'");
  });

  it('按当前状态暴露动作，并在成功后刷新真实快照', async () => {
    const facade = createFacade();
    const reload = vi.fn().mockResolvedValue(undefined);
    const actions = createReviewPlanLifecycleActions({
      completionAvailable: true,
      facade,
      onReload: reload,
      planId: 'plan-1',
      planStatus: 'active',
    });

    await actions.onPausePlan?.();
    await actions.onArchivePlan?.();
    await actions.onCompletePlan?.();
    await actions.onResumePlan?.();

    expect(facade.updatePlanStatus).toHaveBeenCalledWith(
      'plan-1',
      'paused',
      expect.any(Number)
    );
    expect(facade.archivePlan).toHaveBeenCalledWith(
      'plan-1',
      expect.any(Number)
    );
    expect(facade.updatePlanStatus).toHaveBeenCalledWith(
      'plan-1',
      'completed',
      expect.any(Number)
    );
    expect(facade.updatePlanStatus).toHaveBeenCalledWith(
      'plan-1',
      'active',
      expect.any(Number)
    );
    expect(reload).toHaveBeenCalledTimes(4);
  });

  it('未达成完成条件或非归档状态不暴露不适用动作', () => {
    const facade = createFacade();
    const actions = createReviewPlanLifecycleActions({
      completionAvailable: false,
      facade,
      onReload: async () => undefined,
      planId: 'plan-1',
      planStatus: 'active',
    });

    expect(actions.onCompletePlan).toBeUndefined();
    expect(actions.onRestorePlan).toBeUndefined();
  });

  it('归档计划只暴露恢复，恢复后仍刷新总览', async () => {
    const facade = createFacade();
    const reload = vi.fn().mockResolvedValue(undefined);
    const actions = createReviewPlanLifecycleActions({
      completionAvailable: false,
      facade,
      onReload: reload,
      planId: 'plan-1',
      planStatus: 'archived',
    });

    expect(actions.onArchivePlan).toBeUndefined();
    expect(actions.onRestorePlan).toBeDefined();
    await actions.onRestorePlan?.();

    expect(facade.restorePlan).toHaveBeenCalledWith(
      'plan-1',
      expect.any(Number)
    );
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
