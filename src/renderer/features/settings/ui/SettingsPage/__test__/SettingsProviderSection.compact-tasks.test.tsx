// @vitest-environment jsdom
// 中文：正式能力卡片的场景分组和模型/参数共用弹窗接线。
import { act } from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { afterEachCleanup, renderSection } from './SettingsProviderSection.fixtures';

afterEachCleanup();
const openModelParameterPanel = () => {
  fireEvent.click(screen.getByTestId('ai-task-model-settings-toggle'));
};
const fixture = {
  activeAiProvider: 'openai',
  aiModelOptions: { openai: ['gpt-4o-mini', 'gpt-4.1'] },
  aiSelectedModels: { openai: 'gpt-4o-mini' },
};

describe('正式任务设置紧凑交互', () => {
  it('场景标题同行显示继承数量，覆盖项直接显示，其余任务按需展开', () => {
    renderSection({ ...fixture, aiTaskModelOverrides: { 'interview-context-resume': 'gpt-4.1' } });
    openModelParameterPanel();
    expect(screen.getByRole('button', { name: 'Edit Resume Extraction' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Job Extraction' })).toBeNull();
    const scene = screen.getByRole('button', { name: 'Documents: Expand inherited tasks' });
    expect(scene.textContent).toContain('1 follows defaults');
    fireEvent.click(scene);
    expect(screen.getByRole('button', { name: 'Edit Job Extraction' })).toBeTruthy();
    fireEvent.click(scene);
    expect(screen.getByRole('button', { name: 'Edit Resume Extraction' })).toBeTruthy();
  });
  it('点击整行在同一弹窗修改模型，通过原有设置动作写入', () => {
    const { onAiTaskModelOverrideChange } = renderSection({ ...fixture, aiTaskModelOverrides: { 'interview-context-resume': 'gpt-4.1' } });
    openModelParameterPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Resume Extraction' }));
    const dialog = screen.getByRole('dialog');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    const select = within(dialog).getByRole('combobox', { name: 'Model' });
    expect((select as HTMLSelectElement).value).toBe('gpt-4.1');
    fireEvent.change(select, { target: { value: 'gpt-4o-mini' } });
    expect(onAiTaskModelOverrideChange).toHaveBeenLastCalledWith('interview-context-resume', 'gpt-4o-mini');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit Resume Extraction' }));
  });
  it('恢复任务默认清理当前模型参数和模型覆盖，不影响其他任务', () => {
    const { onAiTaskModelOverrideChange, onAiTaskParameterOverrideChange } = renderSection({ ...fixture, aiTaskModelOverrides: { 'interview-context-resume': 'gpt-4.1', 'replay-card-review': 'gpt-4.1' } });
    openModelParameterPanel();
    act(() => screen.getByRole('button', { name: 'Reset Resume Extraction' }).click());
    expect(onAiTaskModelOverrideChange).toHaveBeenCalledExactlyOnceWith('interview-context-resume', null);
    expect(onAiTaskParameterOverrideChange).toHaveBeenCalledWith(expect.any(String), 'gpt-4.1', 'interview-context-resume', null);
    expect(screen.getByRole('button', { name: 'Edit Replay Card Review' })).toBeTruthy();
  });
  it('默认参数从一个入口编辑，不在能力卡片中展开整组控件', () => {
    const onDefault = vi.fn();
    renderSection({ ...fixture, aiDefaultMaxOutputTokens: 8192, onAiDefaultMaxOutputTokensChange: onDefault });
    openModelParameterPanel();
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByTestId('ai-default-parameters-summary'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /：16384$/ }));
    expect(onDefault).toHaveBeenCalledExactlyOnceWith(16384);
  });
});
