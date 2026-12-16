// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import i18n from 'i18n';
import { TeleprompterViewToggle } from '../TeleprompterViewToggle';

let previousLanguage = 'zh-CN';

beforeEach(async () => {
  previousLanguage = i18n.language;
  await i18n.changeLanguage('en');
});

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage(previousLanguage);
});

it('语言切换后更新视图名称与无障碍提示', async () => {
  render(
    <TeleprompterViewToggle viewMode="standard" onViewModeChange={() => {}} />
  );

  expect(screen.getByRole('group', { name: 'View Mode' })).toBeTruthy();
  expect(screen.getByTitle('Standard (Ctrl+Shift+V)')).toBeTruthy();

  await act(async () => {
    await i18n.changeLanguage('zh-CN');
  });

  expect(screen.getByRole('group', { name: '视图模式' })).toBeTruthy();
  expect(screen.getByTitle('标准 (Ctrl+Shift+V)')).toBeTruthy();
  expect(screen.getByTitle('提词器 (Ctrl+Shift+V)')).toBeTruthy();
  expect(screen.getByTitle('专注 (Ctrl+Shift+V)')).toBeTruthy();
});
