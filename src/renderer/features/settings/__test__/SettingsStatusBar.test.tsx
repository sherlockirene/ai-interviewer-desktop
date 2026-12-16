// @vitest-environment jsdom
// 中文：设置页使用实时采集状态和现有记忆设置驱动公共状态栏。
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { SettingsStatusBar } from '../ui/SettingsStatusBar';

vi.mock('renderer/shared/ui/StatusBar/StatusBar', () => ({
  StatusBar: (props: { micState: string; sttState: string; shortTermMemoryEnabled: boolean; hints?: string[] }) => <output data-testid="settings-status">{props.micState}/{props.sttState}/{String(props.shortTermMemoryEnabled)}/{props.hints?.join('|')}</output>,
}));
vi.mock('renderer/store/shortcut/shortcutCacheStore', () => ({
  useShortcutCacheStore: (selector: (state: unknown) => unknown) => selector({ config: { bindings: [{ enabled: true, actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+H' }] } }),
}));
vi.mock('renderer/features/localModels/LocalModelDownloadStatus.container', () => ({ LocalModelDownloadStatus: () => null }));
afterEach(() => cleanup());

it('按照实时 STT 状态更新麦克风和转写指示', () => {
  const snapshot = { stt: { status: 'listening' }, ai: { status: 'idle' }, status: 'idle' } as InterviewViewState;
  const view = render(<MemoryRouter><SettingsStatusBar viewState={snapshot} /></MemoryRouter>);
  expect(screen.getByTestId('settings-status').textContent).toContain('capturing/capturing');
  expect(screen.getByTestId('settings-status').textContent).toContain('H');
  view.rerender(<MemoryRouter><SettingsStatusBar viewState={{ ...snapshot, stt: { ...snapshot.stt, status: 'idle' } }} /></MemoryRouter>);
  expect(screen.getByTestId('settings-status').textContent).toContain('idle/idle');
});
