// 中文：所有主页设置入口进入同一整页路由，不能再打开设置模态框。
import { describe, expect, it, vi } from 'vitest';
import { bindMainNavigation, handleMainNavSelect } from '../mainState.nav';

describe('main settings navigation', () => {
  it('routes the settings navigation button instead of opening a modal', () => {
    const modal = vi.fn();
    const navigate = vi.fn();
    handleMainNavSelect('settings', modal, navigate);
    expect(navigate).toHaveBeenCalledWith('/settings');
    expect(modal).not.toHaveBeenCalledWith('settings');
  });
  it('routes the native settings menu through the same page', () => {
    let receive: (route: string) => void = () => {};
    const modal = vi.fn();
    const navigate = vi.fn();
    bindMainNavigation({
      app: {
        onNavigate: callback => {
          receive = callback;
        },
      } as typeof window.App,
      navigate,
      setActiveModal: modal,
    });
    receive('/settings');
    expect(navigate).toHaveBeenCalledWith('/settings');
    expect(modal).not.toHaveBeenCalledWith('settings');
  });

});
