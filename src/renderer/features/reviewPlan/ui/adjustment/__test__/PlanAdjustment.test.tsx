// 计划调整正常态必须展示可追溯版本差异与用户决策边界。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlanAdjustmentDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { PlanAdjustmentSummary } from '../PlanAdjustmentSummary';
import { PlanChangeApproval } from '../PlanChangeApproval';

const minorAdjustment: PlanAdjustmentDisplayModel = {
  planId: 'plan-backend-1',
  planTitle: '后端工程师冲刺计划',
  status: 'applied',
  patchId: 'patch-minor-1',
  title: '降低明日新卡密度',
  summary: '近三天到期卡增多，先保证旧卡回忆质量。',
  changeLevel: 'minor',
  changes: [
    {
      id: 'daily-new-cards',
      label: '每日新卡上限',
      before: '5 张',
      after: '3 张',
    },
    {
      id: 'recovery-cards',
      label: '短期补强',
      before: '未安排',
      after: '3 张卡·3 天',
    },
  ],
  baseVersionLabel: 'v3',
  targetVersionLabel: 'v4',
  provenance: {
    evidenceLabel: '近 7 天练习聚合',
    proposalLabel: 'AI 计划调整建议',
    validationLabel: '客户端自动应用规则',
    decisionLabel: '系统自动应用',
  },
  createdAtLabel: '今天 20:40',
};

const majorAdjustment: PlanAdjustmentDisplayModel = {
  ...minorAdjustment,
  status: 'approval_required',
  patchId: 'patch-major-1',
  title: '增加“并发失败恢复”专项阶段',
  summary: '连续两次遗漏失败窗口与补偿边界，建议调整主阶段。',
  changeLevel: 'major',
  changes: [
    {
      id: 'stages',
      label: '主训练阶段',
      before: '3 个阶段',
      after: '4 个阶段',
    },
    {
      id: 'duration',
      label: '计划周期',
      before: '14 天',
      after: '18 天',
    },
  ],
  targetVersionLabel: '候选 v4',
  provenance: {
    ...minorAdjustment.provenance,
    decisionLabel: '等待用户确认',
  },
};

const roots: ReturnType<typeof createRoot>[] = [];

const render = (node: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(node));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PlanAdjustment normal states', () => {
  it('小调整展示自动应用结果、版本来源和完整差异', () => {
    const onBackToPlan = vi.fn();
    const container = render(
      <PlanAdjustmentSummary
        model={minorAdjustment}
        onBackToPlan={onBackToPlan}
      />
    );

    expect(container.textContent).toContain(minorAdjustment.planTitle);
    expect(container.textContent).toContain('返回计划总览');
    expect(container.textContent).toContain('已自动应用');
    expect(container.textContent).toContain(minorAdjustment.title);
    expect(container.textContent).toContain(minorAdjustment.summary);
    expect(container.textContent).toContain('v3');
    expect(container.textContent).toContain('v4');
    expect(container.textContent).toContain(
      minorAdjustment.provenance.evidenceLabel
    );
    expect(container.textContent).toContain(
      minorAdjustment.provenance.proposalLabel
    );
    expect(container.textContent).toContain(
      minorAdjustment.provenance.validationLabel
    );
    expect(container.textContent).toContain(
      minorAdjustment.provenance.decisionLabel
    );
    expect(container.textContent).toContain(minorAdjustment.createdAtLabel);
    expect(container.querySelectorAll('[data-plan-change]')).toHaveLength(2);
    const changeRows = Array.from(
      container.querySelectorAll<HTMLElement>('[data-plan-change]')
    );
    expect(changeRows.every(row => row.className.includes('bg-[var(--ui-surface-raised)]'))).toBe(true);
    expect(changeRows.every(row => !row.className.includes('border'))).toBe(true);
    expect(container.textContent).toContain('5 张');
    expect(container.textContent).toContain('3 张');
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-back-to-review-plan]')
        ?.click();
    });
    expect(onBackToPlan).toHaveBeenCalledOnce();
  });

  it('重大调整保留当前版本并将批准或拒绝交给用户', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const container = render(
      <PlanChangeApproval
        model={majorAdjustment}
        onApprove={onApprove}
        onBackToPlan={vi.fn()}
        onReject={onReject}
      />
    );

    expect(container.textContent).toContain('等待你确认');
    expect(container.textContent).toContain('当前 v3 继续生效');
    expect(container.textContent).toContain('批准并应用');
    expect(container.textContent).toContain('保留当前计划');
    expect(container.querySelectorAll('[data-plan-change]')).toHaveLength(2);

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-approve-plan-change]')
        ?.click();
      container
        .querySelector<HTMLButtonElement>('[data-reject-plan-change]')
        ?.click();
    });
    expect(onApprove).toHaveBeenCalledOnce();
    expect(onReject).toHaveBeenCalledOnce();
  });
});
