import { describe, expect, it } from 'vitest';

import { createAiRenderLifecycleDiagnostics } from '../aiRenderLifecycleDiagnostics';

describe('AI 渲染生命周期诊断', () => {
  it('开发开关开启时记录渲染、挂载和卸载次数', () => {
    const diagnostics = createAiRenderLifecycleDiagnostics({
      /** 中文：测试开发诊断已启用，允许计数器记录事件。 */
      enabled: true,
    });

    diagnostics.recordRender('qa-answer-area');
    diagnostics.recordRender('qa-answer-area');
    diagnostics.recordMount('qa-answer-area');
    diagnostics.recordUnmount('qa-answer-area');

    expect(diagnostics.getSnapshot()).toEqual({
      'qa-answer-area': {
        /** 中文：组件函数实际执行的渲染次数。 */
        renderCount: 2,
        /** 中文：组件副作用建立的挂载次数。 */
        mountCount: 1,
        /** 中文：组件副作用清理的卸载次数。 */
        unmountCount: 1,
      },
    });
  });

  it('关闭开关时不记录事件，也不暴露计数结果', () => {
    const diagnostics = createAiRenderLifecycleDiagnostics({
      /** 中文：测试生产诊断已关闭，所有记录操作都应为空操作。 */
      enabled: false,
    });

    diagnostics.recordRender('main-screen-view');
    diagnostics.recordMount('main-screen-view');
    diagnostics.recordUnmount('main-screen-view');

    expect(diagnostics.getSnapshot()).toEqual({});
  });

  it('重置时清空已有计数，且不会改变诊断对象', () => {
    const diagnostics = createAiRenderLifecycleDiagnostics({
      /** 中文：测试重置行为时启用开发诊断。 */
      enabled: true,
    });

    diagnostics.recordRender('main-context-region');
    diagnostics.reset();

    expect(diagnostics.getSnapshot()).toEqual({});
  });
});
