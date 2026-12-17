// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsSoftwareUpdateSection } from '../SettingsSoftwareUpdateSection';

afterEach(cleanup);

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('SettingsSoftwareUpdateSection', () => {
  it('突出显示版本，并默认选中 GitHub，允许切换到 OSS', () => {
    const onSourceChange = vi.fn();
    render(
      <SettingsSoftwareUpdateSection
        version="0.2.21"
        onSourceChange={onSourceChange}
      />
    );

    const version = screen.getByTestId('settings-software-update-version');
    const github = screen.getByRole('button', { name: 'GitHub Releases' });
    const oss = screen.getByRole('button', { name: '阿里云 OSS' });

    expect(version.textContent).toBe('v0.2.21');
    expect(version.className).toContain('text-lg');
    expect(github.getAttribute('aria-pressed')).toBe('true');
    expect(oss.getAttribute('aria-pressed')).toBe('false');
    expect(
      screen.getByTestId('settings-software-update-source-policy').textContent
    ).toContain('默认');

    fireEvent.click(oss);

    expect(onSourceChange).toHaveBeenCalledWith('oss');
    expect(github.getAttribute('aria-pressed')).toBe('false');
    expect(oss.getAttribute('aria-pressed')).toBe('true');
  });

  it('未选中来源悬停不改变背景，选中来源使用主题色', () => {
    render(<SettingsSoftwareUpdateSection version="0.2.21" />);

    const track = screen.getByTestId('settings-software-update-source-selector');
    const github = screen.getByTestId('settings-software-update-source-github');
    const oss = screen.getByTestId('settings-software-update-source-oss');

    expect(track.className).toContain('bg-[var(--ui-surface-raised)]');
    expect(track.className).toContain('p-0.5');
    expect(github.className).toContain('bg-[var(--ui-action)]');
    expect(github.className).toContain(
      'text-[color:var(--ui-action-foreground)]'
    );
    expect(github.className).toContain('shadow-[var(--ui-shadow-sm)]');
    expect(oss.className).not.toContain('hover:bg-');
    expect(oss.className).not.toContain('bg-[var(--ui-action)]');

    fireEvent.click(oss);

    expect(oss.className).toContain('bg-[var(--ui-action)]');
    expect(oss.className).toContain('shadow-[var(--ui-shadow-sm)]');
    expect(github.className).not.toContain('hover:bg-');
  });

  it('在版本信息旁提供检查更新入口', () => {
    const onCheckForUpdates = vi.fn();
    render(
      <SettingsSoftwareUpdateSection
        version="0.2.21"
        onCheckForUpdates={onCheckForUpdates}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '检查更新' }));
    expect(onCheckForUpdates).toHaveBeenCalledTimes(1);
  });

  it('展示检查中和来源不可用状态', () => {
    const { rerender } = render(
      <SettingsSoftwareUpdateSection version="0.2.21" status="checking" />
    );
    expect(screen.getByRole('status').textContent).toContain('正在检查');

    rerender(
      <SettingsSoftwareUpdateSection version="0.2.21" status="failed" />
    );
    expect(screen.getByRole('status').textContent).toContain('无法连接更新源');
  });

  it('展示检查结果、更新版本、下载进度和安装入口', () => {
    const onUpdateAction = vi.fn();
    const { rerender } = render(
      <SettingsSoftwareUpdateSection
        version="0.2.21"
        status="available"
        updateVersion="0.2.22"
        onUpdateAction={onUpdateAction}
      />
    );

    const currentVersion = screen.getByTestId('settings-software-update-version');
    const updateVersion = screen.getByTestId(
      'settings-software-update-update-version'
    );
    expect(currentVersion.textContent).toBe('v0.2.21');
    expect(updateVersion.textContent).toContain('v0.2.22');
    expect(updateVersion.className).toContain(
      'text-[color:var(--ui-status-info)]'
    );
    expect(updateVersion.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
    expect(updateVersion.getAttribute('aria-label')).toContain(
      '发现新版本 v0.2.22。'
    );
    expect(
      screen.queryByTestId('settings-software-update-status-region')
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '下载更新' }));
    expect(onUpdateAction).toHaveBeenCalledTimes(1);

    rerender(
      <SettingsSoftwareUpdateSection
        version="0.2.21"
        status="downloading"
        updateVersion="0.2.22"
        downloadPercent={42}
      />
    );
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '42'
    );
    expect(screen.getByRole('status').textContent).toContain('42%');

    rerender(
      <SettingsSoftwareUpdateSection
        version="0.2.21"
        status="downloaded"
        updateVersion="0.2.22"
        onUpdateAction={onUpdateAction}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: '安装更新' }));
    expect(onUpdateAction).toHaveBeenCalledTimes(2);
  });

  it('检查完成且没有新版本时显示已是最新', () => {
    render(<SettingsSoftwareUpdateSection version="0.2.21" status="upToDate" />);

    expect(screen.getByRole('status').textContent).toContain('已是最新版本');
  });
});
