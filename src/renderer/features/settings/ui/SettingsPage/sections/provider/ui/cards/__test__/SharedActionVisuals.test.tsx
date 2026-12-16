// @vitest-environment jsdom
/** 中文：卡片动作与下载任务操作共用基础控件，区别只在业务语义和尺寸。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocalModelActionButton } from 'renderer/features/localModels/LocalModelActionButton';
import { CapabilityCardAction } from '../capability/CapabilityCardAction';
afterEach(cleanup);
it('两种入口复用按钮几何与层级，并保持各自的业务意图', () => {
  const onAction = vi.fn(); const onClick = vi.fn();
  render(<><CapabilityCardAction action={{ id: 'preview', label: '试听', variant: 'secondary', icon: 'play' }} onAction={onAction} /><LocalModelActionButton action="pause" label="暂停" variant="secondary" size="regular" onClick={onClick} /></>);
  for (const button of screen.getAllByRole('button')) {
    expect(button.className).toContain('utility-action--secondary');
    expect(button.className).toContain('utility-action--regular');
    fireEvent.click(button);
  }
  expect(onAction).toHaveBeenCalledWith('preview'); expect(onClick).toHaveBeenCalledOnce();
});
it('等待动作复用相同禁用语义，不重复提交', () => {
  const onAction=vi.fn();
  render(<CapabilityCardAction action={{ id: 'remove', label: '删除', variant: 'quiet', pending: true }} onAction={onAction} />);
  const button=screen.getByRole('button');
  expect(button.className).toContain('utility-action');
  expect(button.getAttribute('aria-busy')).toBe('true');
  fireEvent.click(button);expect(onAction).not.toHaveBeenCalled();
});

it('正式选择图标没有旧伪元素或整卡覆盖，视觉只由公共卡片定义', async () => {
  const { readFileSync } = await import('node:fs');
  const workspace = readFileSync('src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/SettingsProviderDomainWorkspace.css', 'utf8');
  const global = readFileSync('src/renderer/globals.css', 'utf8');
  expect(workspace).not.toContain('[aria-pressed="true"]::before');
  expect(global).not.toContain('.settings-capability-card');
});
