import { useEffect } from 'react';

import { getAiRenderLifecycleDiagnostics } from './aiRenderLifecycleDiagnostics';

/**
 * 记录真实生产组件的函数渲染、挂载和卸载。
 * 诊断模块不使用 React state，因此记录操作不会触发当前组件或其他区域更新。
 */
export const useAiRenderLifecycleDiagnostics = (
  /** 中文：在 DevTools 快照中显示的稳定组件名称。 */
  componentName: string
): void => {
  const diagnostics = getAiRenderLifecycleDiagnostics();
  diagnostics?.recordRender(componentName);

  useEffect(() => {
    diagnostics?.recordMount(componentName);
    return () => {
      diagnostics?.recordUnmount(componentName);
    };
  }, [componentName, diagnostics]);
};
