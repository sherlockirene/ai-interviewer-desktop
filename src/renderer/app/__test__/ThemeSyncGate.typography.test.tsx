// @vitest-environment jsdom
// 中文：正式主题同步入口将字体偏好应用到全局 sans 栈，同时保留等宽字体。
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeSyncGate } from '../ThemeSyncGate';
import { useSettingsStore } from '../../store/settings/useSettingsStore';

afterEach(cleanup);

describe('ThemeSyncGate interface typography', () => {
  it('应用并实时同步界面字体，清空后恢复系统默认栈', () => {
    const originalState = useSettingsStore.getState();
    const root = document.documentElement;
    const originalStack = root.style.getPropertyValue('--font-sans');
    const originalPriority = root.style.getPropertyPriority('--font-sans');
    const originalMonoStack = root.style.getPropertyValue('--font-mono');
    let view: ReturnType<typeof render> | undefined;

    try {
      useSettingsStore.setState({ uiFontFamily: 'Avenir Next' });
      view = render(
        <ThemeSyncGate>
          <span>content</span>
        </ThemeSyncGate>
      );
      expect(root.style.getPropertyValue('--font-sans')).toContain('Avenir Next');
      expect(root.style.getPropertyValue('--font-mono')).toBe(originalMonoStack);

      useSettingsStore.getState().setUiFontFamily(null);
      expect(root.style.getPropertyValue('--font-sans')).toBe('');
    } finally {
      view?.unmount();
      useSettingsStore.setState(originalState, true);
      if (originalStack) {
        root.style.setProperty('--font-sans', originalStack, originalPriority);
      } else {
        root.style.removeProperty('--font-sans');
      }
    }
  });

  it('将字号档位同步到全局根属性并响应实时变更', () => {
    const originalState = useSettingsStore.getState();
    const root = document.documentElement;
    const originalScale = root.getAttribute('data-ui-font-scale');
    const originalScaleVariable = root.style.getPropertyValue('--ui-font-scale');
    const originalScalePriority = root.style.getPropertyPriority('--ui-font-scale');
    let view: ReturnType<typeof render> | undefined;

    try {
      useSettingsStore.setState({ uiFontScale: 130 });
      view = render(
        <ThemeSyncGate>
          <span>content</span>
        </ThemeSyncGate>
      );
      expect(root.getAttribute('data-ui-font-scale')).toBe('130');
      expect(root.style.getPropertyValue('--ui-font-scale')).toBe('1.3');

      useSettingsStore.getState().setUiFontScale(90);
      expect(root.getAttribute('data-ui-font-scale')).toBe('90');
      expect(root.style.getPropertyValue('--ui-font-scale')).toBe('0.9');
    } finally {
      view?.unmount();
      useSettingsStore.setState(originalState, true);
      if (originalScale === null) root.removeAttribute('data-ui-font-scale');
      else root.setAttribute('data-ui-font-scale', originalScale);
      if (originalScaleVariable) {
        root.style.setProperty(
          '--ui-font-scale',
          originalScaleVariable,
          originalScalePriority
        );
      } else {
        root.style.removeProperty('--ui-font-scale');
      }
    }
  });
});
