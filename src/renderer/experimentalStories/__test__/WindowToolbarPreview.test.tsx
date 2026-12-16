/** @vitest-environment jsdom */
// 中文：实验工具栏的基本交互与平台窗口按钮验证。
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../productStage/ProductStageApplication', () => ({
  ProductStageApplication: () => null,
}));
import { WindowToolbarPreview } from '../WindowToolbarPreview';

describe('WindowToolbarPreview', () => {
  it('展示各平台窗口按钮并允许打开透明度面板', () => {
    const { rerender } = render(<WindowToolbarPreview platform="mac" scene="home" />);
    expect(screen.getByLabelText('macOS 窗口控制示意')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '外观' }));
    expect(screen.getByRole('slider', { name: '窗口透明度' })).toBeTruthy();
    rerender(<WindowToolbarPreview platform="windows" scene="home" />);
    expect(screen.getByLabelText('Windows 窗口控制示意')).toBeTruthy();
  });
});
