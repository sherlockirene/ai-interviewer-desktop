// Navigation helpers for main screen state machine.
import type { NavigateFunction } from 'react-router-dom';

export const handleMainNavSelect = (
  id: string,
  setActiveModal: (value: 'about' | null) => void,
  /** 中文：设置进入整页路由，关于仍使用小弹窗。 */
  navigate: NavigateFunction
) => {
  if (id === 'settings') {
    navigate('/settings');
    return;
  }
  if (id === 'about') {
    setActiveModal('about');
    return;
  }
  setActiveModal(null);
};

export const bindMainNavigation = (input: {
  app: typeof window.App;
  navigate: NavigateFunction;
  setActiveModal: (value: 'about' | null) => void;
}) => {
  const rendererEnvironment = import.meta.env;
  const shouldOpenDevOnlyTest =
    rendererEnvironment?.DEV === true &&
    (rendererEnvironment?.VITE_DEV_ONLY_TEST === 'true' ||
      globalThis.process?.env?.DEV_ONLY_TEST === 'true');
  if (shouldOpenDevOnlyTest) {
    input.navigate('/dev/dev-only-test');
    return;
  }
  if (!input.app) {
    return;
  }
  input.app.onNavigate((route: string) => {
    if (route === '/about') {
      input.setActiveModal('about');
      return;
    }
    if (route === '/') {
      input.setActiveModal(null);
    }
    input.navigate(route);
  });
};
