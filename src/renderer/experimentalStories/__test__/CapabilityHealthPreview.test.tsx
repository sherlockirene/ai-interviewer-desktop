// @vitest-environment jsdom
// Visual experiment must expose preferred and current service identities.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CapabilityHealthPreview } from '../CapabilityHealthPreview';

describe('capability health preview', () => {
  it('renders a fallback scenario with both identities and settings', () => {
    const html = renderToStaticMarkup(<CapabilityHealthPreview initialScenario="fallback" />);
    expect(html).not.toContain('设为首选');
    expect(html).not.toContain('当前使用');
    expect(html).toContain('自动切换可用服务');
    expect(html).toContain('Ollama');
    expect(html).toContain('DeepSeek');
  });

  it('switches preview scenarios and keeps controls in local state', () => {
    render(<CapabilityHealthPreview initialScenario="fallback" />);
    const ollama = screen.getByRole('group', { name: 'Ollama 服务商卡片' });
    const deepseek = screen.getByRole('group', { name: 'DeepSeek 服务商卡片' });
    expect(ollama.querySelector('article')?.dataset.selected).toBe('true');
    fireEvent.click(within(deepseek).getByRole('button', { name: '模型' }));
    expect(ollama.querySelector('article')?.dataset.selected).toBe('true');
    expect(within(deepseek).getByRole('listbox', { name: '模型' })).toBeTruthy();
    fireEvent.keyDown(within(deepseek).getByRole('button', { name: '模型' }), { key: 'Escape' });
    expect(within(deepseek).queryByRole('listbox', { name: '模型' })).toBeNull();
    fireEvent.click(within(deepseek).getByRole('button', { name: '模型' }));
    fireEvent.click(within(deepseek).getByRole('option', { name: 'deepseek-reasoner' }));
    expect(within(deepseek).getByRole('button', { name: '模型' }).textContent).toContain('deepseek-reasoner');
    expect(ollama.querySelector('article')?.dataset.selected).toBe('true');
    fireEvent.click(within(deepseek).getByRole('button', { name: '密钥' }));
    fireEvent.pointerDown(document.body);
    expect(within(deepseek).queryByRole('listbox', { name: '密钥' })).toBeNull();
    fireEvent.click(deepseek.querySelector('article')!);
    expect(deepseek.querySelector('article')?.dataset.selected).toBe('true');
    expect(screen.getByText('服务不可用')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '全部不可用' }));
    expect(screen.getAllByText('服务不可用')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '首选可用' }));
    expect(screen.getAllByText('服务可用')).toHaveLength(2);
    fireEvent.click(screen.getByRole('checkbox', { name: '自动切换可用服务' }));
    expect((screen.getByRole('checkbox', { name: '允许从本地切换到云端' }) as HTMLInputElement).disabled).toBe(true);
  });
});
