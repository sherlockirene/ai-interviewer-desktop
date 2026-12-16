// 中文：验证套餐卡片原型的档位状态、可访问操作及加载错误反馈。
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanPurchaseCardsPreview } from '../PlanPurchaseCardsPreview';

const planPurchasePreviewStyles = readFileSync(
  'src/renderer/experimentalStories/planPurchaseCardsPreview.css',
  'utf8'
);

afterEach(() => cleanup());

describe('PlanPurchaseCardsPreview', () => {
  it('标识当前档位，阻止降档并保留升档入口', () => {
    render(<PlanPurchaseCardsPreview currentPlanId="pro" />);

    expect(screen.getByText('当前方案')).toBeTruthy();
    expect(
      screen.getByRole('img', { name: '进阶 Pro 套餐图标' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '暂不支持降档：基础' }).hasAttribute(
        'disabled'
      )
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: '当前方案：进阶 Pro' }).hasAttribute(
        'disabled'
      )
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: '选择此方案：高级 Max' }).hasAttribute(
        'disabled'
      )
    ).toBe(false);
  });

  it('实色悬停预览只作用于可购买按钮，不影响当前档位和不可购买档位', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(
      <PlanPurchaseCardsPreview
        currentPlanId="pro"
        purchaseActionState="hovered"
      />
    );

    expect(
      screen.getByRole('button', { name: '选择此方案：高级 Max' }).className
    ).toContain('is-hover-preview');
    expect(
      screen.getByRole('button', { name: '当前方案：进阶 Pro' }).className
    ).not.toContain('is-hover-preview');
    expect(
      screen.getByRole('button', { name: '暂不支持降档：基础' }).className
    ).not.toContain('is-hover-preview');
  });

  it('高级档当前生效时，基础与进阶档均不可选择', () => {
    render(<PlanPurchaseCardsPreview currentPlanId="max" />);

    expect(
      screen.getByRole('button', { name: '暂不支持降档：基础' }).hasAttribute(
        'disabled'
      )
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: '暂不支持降档：进阶 Pro' }).hasAttribute(
        'disabled'
      )
    ).toBe(true);
  });

  it('当前使用中和不支持降档按钮均使用不透明底色', () => {
    render(<PlanPurchaseCardsPreview currentPlanId="pro" />);

    const currentButton = screen.getByRole('button', {
      name: '当前方案：进阶 Pro',
    });
    const downgradeButton = screen.getByRole('button', {
      name: '暂不支持降档：基础',
    });
    expect((currentButton as HTMLButtonElement).disabled).toBe(true);
    expect((downgradeButton as HTMLButtonElement).disabled).toBe(true);
    expect(planPurchasePreviewStyles).toMatch(
      /\.plan-purchase-preview__action:disabled\s*\{[^}]*background:\s*var\(--ui-surface-raised\);/s
    );
    expect(planPurchasePreviewStyles).toContain(
      '.plan-purchase-preview__card.is-current'
    );
    expect(planPurchasePreviewStyles).toMatch(
      /background:\s*color-mix\([\s\S]*?var\(--ui-action\)\s*16%,\s*var\(--ui-surface-raised\)\s*\);/
    );
    expect(planPurchasePreviewStyles).not.toMatch(
      /\.plan-purchase-preview__action:disabled\s*\{[^}]*opacity:\s*0\.[0-9]+/s
    );
  });

  it('把每档套餐的核心权益拆成易扫读的独立条目', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<PlanPurchaseCardsPreview currentPlanId="pro" />);

    const basicCard = screen.getByRole('article', { name: '基础' });
    const benefits = within(basicCard).getAllByRole('listitem');

    expect(benefits).toHaveLength(2);
    expect(benefits[0].textContent).toContain('2 路并发');
    expect(benefits[1].textContent).toContain('短期记忆');
  });

  it('按套餐身份、主价格、次级额度、操作和权益的顺序呈现', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<PlanPurchaseCardsPreview currentPlanId="pro" />);

    const basicCard = screen.getByRole('article', { name: '基础' });
    const price = within(basicCard).getByRole('group', { name: '价格' });
    const points = within(basicCard).getByRole('group', { name: '点数额度' });

    expect(price.textContent).toContain('99');
    expect(points.textContent).toContain('9,900');
    expect(points.textContent).toContain('30 天有效');
    expect(price.parentElement).toBe(points.parentElement);
    expect(price.parentElement?.className).toContain(
      'plan-purchase-preview__price-stack'
    );
    expect(price.className).toContain('plan-purchase-preview__price-primary');
    expect(points.className).toContain('plan-purchase-preview__quota-secondary');

    const tagline = within(basicCard).getByText('适合日常面试练习');
    const action = within(basicCard).getByRole('button');
    const benefits = within(basicCard).getAllByRole('listitem');
    expect(tagline.compareDocumentPosition(price)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(price.compareDocumentPosition(action)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(action.compareDocumentPosition(benefits[0])).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(benefits[0].className).toContain('is-primary');
    expect(benefits[1].className).toContain('is-secondary');
  });

  it('为每张套餐卡复用项目自有且不拦截操作的星场', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<PlanPurchaseCardsPreview currentPlanId="pro" />);

    const particleLayers = screen.getAllByTestId('plan-purchase-particle-field');
    expect(particleLayers).toHaveLength(3);
    expect(
      particleLayers.every(layer => layer.getAttribute('aria-hidden') === 'true')
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: '选择此方案：高级 Max' }).hasAttribute(
        'disabled'
      )
    ).toBe(false);
  });

  it('点击可选档位只触发预览回调', () => {
    const onChoosePlan = vi.fn();
    render(
      <PlanPurchaseCardsPreview
        currentPlanId="pro"
        onChoosePlan={onChoosePlan}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: '选择此方案：高级 Max' })
    );

    expect(onChoosePlan).toHaveBeenCalledWith('max');
  });

  it('目录加载时显示稳定的骨架占位', () => {
    render(
      <PlanPurchaseCardsPreview currentPlanId="pro" catalogState="loading" />
    );

    expect(screen.getByRole('status', { name: '正在加载套餐' })).toBeTruthy();
    expect(screen.getAllByTestId('plan-card-skeleton')).toHaveLength(3);
  });

  it('目录加载失败时提供可访问的重试操作', () => {
    const onRetry = vi.fn();
    render(
      <PlanPurchaseCardsPreview
        currentPlanId="pro"
        catalogState="error"
        onRetry={onRetry}
      />
    );

    expect(screen.getByRole('alert').textContent).toContain(
      '暂时无法读取套餐信息'
    );
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
