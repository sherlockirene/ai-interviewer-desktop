// 中文：设置引导的登录变化、选择结果和异常结束回归测试。
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { EventData, Step } from 'react-joyride';
import type { ReactElement } from 'react';
import type { SettingsTourTooltipProps } from '../SettingsTourTooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPageTour } from '../SettingsPageTour';

/** 中文：仅替代浮层渲染引擎，测试真实引导编排与 DOM 选择结果。 */
const harness = vi.hoisted(() => ({
  authenticated: false,
  props: null as null | {
    steps: Step[];
    stepIndex: number;
    onEvent: (event: EventData) => void;
    tooltipComponent: (props: never) => ReactElement<SettingsTourTooltipProps>;
  },
}));
vi.mock('react-joyride', () => ({
  Joyride: (props: typeof harness.props) => {
    harness.props = props;
    return null;
  },
  EVENTS: {
    STEP_AFTER: 'step:after',
    TOUR_END: 'tour:end',
    TARGET_NOT_FOUND: 'error:target_not_found',
    ERROR: 'error',
  },
}));
vi.mock('renderer/features/auth', () => ({
  useAuthSessionState: () => ({
    state: { session: { status: harness.authenticated ? 'authenticated' : 'anonymous' } },
  }),
}));
vi.mock('../scrollUtils', () => ({ scrollTargetIntoView: vi.fn() }));
vi.mock('../useTooltipNudge', () => ({ useTooltipNudge: vi.fn() }));

/** 中文：外部 Joyride 事件只保留编排实际消费的字段。 */
function emit(type: string, action = 'next') {
  act(() => harness.props?.onEvent({
    type, action, index: harness.props.stepIndex,
  } as EventData));
}
function mount(mode: 'server' | 'byok' = 'server') {
  const callbacks = { onComplete: vi.fn(), onAbort: vi.fn(), onSkip: vi.fn() };
  const props = {
    usageMode: mode,
    tourContext: {
      textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {},
    },
    ...callbacks,
  };
  return { ...render(<SettingsPageTour {...props} />), callbacks, props };
}
beforeEach(() => { harness.authenticated = false; harness.props = null; });
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('settings tour transitions', () => {
  it('离开引导后，迟到的设置挂载不能重新打开账户', async () => {
    const view = mount();
    const preparation = harness.props?.steps[0].before?.({} as never);
    await new Promise(resolve => requestAnimationFrame(resolve));
    view.unmount();
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    const click = vi.fn();
    account.onclick = click;
    document.body.append(account);
    await preparation;
    expect(click).not.toHaveBeenCalled();
  });
  it('跳过登录直接进入能力介绍，不展示匿名余额步骤；后退回登录', () => {
    mount();
    act(() => harness.props?.tooltipComponent({ step: harness.props.steps[0] } as never).props.onConfirmSkip());
    expect(harness.props?.steps[harness.props.stepIndex].target).toBe('[data-testid="settings-text-cards"]');
    emit('step:after', 'prev');
    expect(harness.props?.steps[harness.props.stepIndex].id).toBe('login');
  });
  it('凭据验证中禁止前进、后退和跳过，失败后可继续', () => {
    const form = document.createElement('fieldset');
    form.dataset.testid = 'byok-add-form';
    document.body.append(form);
    const { callbacks } = mount('byok');
    emit('step:after');
    form.disabled = true;
    emit('step:after');
    expect(harness.props?.stepIndex).toBe(1);
    emit('step:after', 'prev');
    expect(harness.props?.stepIndex).toBe(1);
    emit('tour:end', 'skip');
    expect(callbacks.onSkip).not.toHaveBeenCalled();
    form.disabled = false;
    emit('step:after');
    expect(harness.props?.stepIndex).toBe(2);
  });
  it.each(['skip', 'abort', 'unmount'] as const)('结束 %s 时使用已有关闭动作清理浮层', kind => {
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    const accountClick = vi.fn();
    account.onclick = accountClick;
    const dialog = document.createElement('div');
    dialog.dataset.testid = 'byok-add-dialog';
    const cancel = document.createElement('button');
    cancel.dataset.testid = 'byok-add-cancel';
    cancel.onclick = () => dialog.remove();
    dialog.append(cancel);
    document.body.append(account, dialog);
    const view = mount('byok');
    if (kind === 'unmount') view.unmount();
    else emit(kind === 'skip' ? 'tour:end' : 'error:target_not_found', kind);
    expect(accountClick).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="byok-add-dialog"]')).toBeNull();
  });
  it('moves from login to billing exactly once without removing a running step', () => {
    const view = mount();
    const billingTitle = harness.props?.steps[1].title;
    harness.authenticated = true;
    view.rerender(<SettingsPageTour {...view.props} />);
    expect(harness.props?.steps).toHaveLength(5);
    expect(harness.props?.steps[harness.props.stepIndex].title).toBe(billingTitle);
  });
  it('does not change the current provider step when login occurs later', () => {
    const view = mount();
    emit('step:after'); emit('step:after');
    harness.authenticated = true;
    view.rerender(<SettingsPageTour {...view.props} />);
    expect(harness.props?.steps[harness.props.stepIndex].target)
      .toBe('[data-testid="settings-text-cards"]');
  });
  it('aborts once when the target remains unavailable instead of getting stuck', () => {
    const { callbacks } = mount();
    emit('error:target_not_found');
    expect(callbacks.onAbort).toHaveBeenCalledOnce();
    emit('tour:end');
    expect(callbacks.onAbort).toHaveBeenCalledOnce();
    expect(callbacks.onComplete).not.toHaveBeenCalled();
  });
  it('recognizes skip from the event instead of translated button text', () => {
    const { callbacks } = mount();
    emit('tour:end', 'skip');
    expect(callbacks.onSkip).toHaveBeenCalledOnce();
    expect(callbacks.onAbort).not.toHaveBeenCalled();
  });
  it('does not advance when clicking a provider whose selection failed', async () => {
    harness.authenticated = true;
    mount();
    emit('step:after');
    expect(harness.props?.stepIndex).toBe(1);
    const cards = document.createElement('div'); cards.dataset.testid = 'settings-text-cards';
    const button = document.createElement('button'); button.dataset.testid = 'provider-card-select';
    button.setAttribute('aria-pressed', 'false'); cards.append(button); document.body.append(cards);
    fireEvent.click(button);
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(harness.props?.stepIndex).toBe(1);
    act(() => button.setAttribute('aria-pressed', 'true'));
    fireEvent.click(button);
    await waitFor(() => expect(harness.props?.stepIndex).toBe(2));
  });
});
