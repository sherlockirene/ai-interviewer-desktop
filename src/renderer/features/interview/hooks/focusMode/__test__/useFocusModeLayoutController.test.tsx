// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useFocusModeLayoutController } from '../useFocusModeLayoutController';
import type { FocusModeWindowAdapter } from '../focusModeLayoutTypes';

const createWindowAdapterMock = (): FocusModeWindowAdapter => ({
  getBounds: vi.fn().mockResolvedValue({ width: 1000, height: 800 }),
  getOpacity: vi.fn().mockResolvedValue(91),
  setBounds: vi.fn().mockResolvedValue(undefined),
  setOpacity: vi.fn().mockResolvedValue(undefined),
  setAlwaysOnTop: vi.fn().mockResolvedValue(undefined),
});

describe('useFocusModeLayoutController', () => {
  it('applies focus profile on entry and restores snapshot on exit', async () => {
    const windowAdapter = createWindowAdapterMock();
    const setFocusModeSettings = vi.fn();
    const setReplayListCollapsed = vi.fn();
    const setSidebarWidthPercent = vi.fn();
    const setInterviewContextCollapsed = vi.fn();
    const setQuickControlsCollapsed = vi.fn();
    const setOverlayOpacity = vi.fn();
    const setAlwaysOnTop = vi.fn();

    const { rerender } = renderHook(
      ({ viewMode }: { viewMode: 'standard' | 'focus' }) =>
        useFocusModeLayoutController({
          viewMode,
          focusModeSettings: DEFAULT_SETTINGS.focusModeSettings,
          setFocusModeSettings,
          windowAdapter,
          overlayOpacity: 91,
          alwaysOnTop: false,
          replayListCollapsed: false,
          sidebarWidthPercent: 24,
          interviewContextCollapsed: false,
          quickControlsCollapsed: false,
          teleprompterSettings: DEFAULT_SETTINGS.teleprompterSettings,
          setOverlayOpacity,
          setAlwaysOnTop,
          setReplayListCollapsed,
          setSidebarWidthPercent,
          setInterviewContextCollapsed,
          setQuickControlsCollapsed,
        }),
      { initialProps: { viewMode: 'standard' } }
    );

    rerender({ viewMode: 'focus' });

    await waitFor(() => {
      expect(windowAdapter.setBounds).toHaveBeenCalledWith({
        width: 546,
        height: 720,
      });
    });
    expect(windowAdapter.setAlwaysOnTop).toHaveBeenCalledWith(true);
    expect(setReplayListCollapsed).toHaveBeenCalledWith(true);
    expect(setQuickControlsCollapsed).toHaveBeenCalledWith(true);

    rerender({ viewMode: 'standard' });

    await waitFor(() => {
      expect(windowAdapter.setBounds).toHaveBeenLastCalledWith({
        width: 1000,
        height: 800,
      });
    });
    expect(windowAdapter.setAlwaysOnTop).toHaveBeenLastCalledWith(false);
    expect(setOverlayOpacity).toHaveBeenLastCalledWith(91);
    expect(setAlwaysOnTop).toHaveBeenLastCalledWith(false);
    expect(setSidebarWidthPercent).toHaveBeenLastCalledWith(24);
    expect(setFocusModeSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        overlayOpacity: 91,
      })
    );
  });

  it('persists the latest focused window bounds and opacity on exit', async () => {
    const windowAdapter = createWindowAdapterMock();
    const getBoundsMock = vi.mocked(windowAdapter.getBounds);
    const getOpacityMock = vi.mocked(windowAdapter.getOpacity);
    getBoundsMock
      .mockResolvedValueOnce({ width: 1000, height: 800 })
      .mockResolvedValueOnce({ width: 520, height: 660 });
    getOpacityMock?.mockResolvedValueOnce(72);
    const setFocusModeSettings = vi.fn();
    const setReplayListCollapsed = vi.fn();
    const setSidebarWidthPercent = vi.fn();
    const setInterviewContextCollapsed = vi.fn();
    const setQuickControlsCollapsed = vi.fn();
    const setOverlayOpacity = vi.fn();
    const setAlwaysOnTop = vi.fn();

    const focusProfile = {
      ...DEFAULT_SETTINGS.focusModeSettings,
      overlayOpacity: 85,
      windowBounds: { width: 546, height: 720 },
    };

    const { rerender } = renderHook(
      ({
        viewMode,
        overlayOpacity,
      }: {
        viewMode: 'standard' | 'focus';
        overlayOpacity: number;
      }) =>
        useFocusModeLayoutController({
          viewMode,
          focusModeSettings: focusProfile,
          setFocusModeSettings,
          windowAdapter,
          overlayOpacity,
          alwaysOnTop: false,
          replayListCollapsed: false,
          sidebarWidthPercent: 24,
          interviewContextCollapsed: false,
          quickControlsCollapsed: false,
          teleprompterSettings: DEFAULT_SETTINGS.teleprompterSettings,
          setOverlayOpacity,
          setAlwaysOnTop,
          setReplayListCollapsed,
          setSidebarWidthPercent,
          setInterviewContextCollapsed,
          setQuickControlsCollapsed,
        }),
      { initialProps: { viewMode: 'standard', overlayOpacity: 91 } }
    );

    rerender({ viewMode: 'focus', overlayOpacity: 91 });

    await waitFor(() => {
      expect(windowAdapter.setBounds).toHaveBeenCalledWith({
        width: 546,
        height: 720,
      });
    });

    rerender({ viewMode: 'focus', overlayOpacity: 72 });
    rerender({ viewMode: 'standard', overlayOpacity: 72 });

    await waitFor(() => {
      expect(setFocusModeSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          overlayOpacity: 72,
          windowBounds: { width: 520, height: 660 },
        })
      );
    });
  });

  it('does not persist restored standard window values during exit rerenders', async () => {
    const windowAdapter = createWindowAdapterMock();
    const getBoundsMock = vi.mocked(windowAdapter.getBounds);
    const getOpacityMock = vi.mocked(windowAdapter.getOpacity);
    getBoundsMock
      .mockResolvedValueOnce({ width: 1000, height: 800 })
      .mockResolvedValueOnce({ width: 520, height: 660 })
      .mockResolvedValue({ width: 1000, height: 800 });
    getOpacityMock?.mockResolvedValueOnce(72).mockResolvedValue(91);
    type HookProps = {
      viewMode: 'standard' | 'focus';
      overlayOpacity: number;
    };
    let rerender: ((props: HookProps) => void) | null = null;
    const setFocusModeSettings = vi.fn(() => {
      rerender?.({ viewMode: 'standard', overlayOpacity: 91 });
    });
    const setReplayListCollapsed = vi.fn();
    const setSidebarWidthPercent = vi.fn();
    const setInterviewContextCollapsed = vi.fn();
    const setQuickControlsCollapsed = vi.fn();
    const setOverlayOpacity = vi.fn();
    const setAlwaysOnTop = vi.fn();

    const hook = renderHook(
      ({
        viewMode,
        overlayOpacity,
      }: HookProps) =>
        useFocusModeLayoutController({
          viewMode,
          focusModeSettings: DEFAULT_SETTINGS.focusModeSettings,
          setFocusModeSettings,
          windowAdapter,
          overlayOpacity,
          alwaysOnTop: false,
          replayListCollapsed: false,
          sidebarWidthPercent: 24,
          interviewContextCollapsed: false,
          quickControlsCollapsed: false,
          teleprompterSettings: DEFAULT_SETTINGS.teleprompterSettings,
          setOverlayOpacity,
          setAlwaysOnTop,
          setReplayListCollapsed,
          setSidebarWidthPercent,
          setInterviewContextCollapsed,
          setQuickControlsCollapsed,
        }),
      { initialProps: { viewMode: 'standard', overlayOpacity: 91 } }
    );
    rerender = hook.rerender;

    rerender({ viewMode: 'focus', overlayOpacity: 91 });

    await waitFor(() => {
      expect(windowAdapter.setBounds).toHaveBeenCalledWith({
        width: 546,
        height: 720,
      });
    });

    rerender({ viewMode: 'standard', overlayOpacity: 72 });

    await waitFor(() => {
      expect(setFocusModeSettings).toHaveBeenCalledTimes(1);
    });
    expect(setFocusModeSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        overlayOpacity: 72,
        windowBounds: { width: 520, height: 660 },
      })
    );
  });
});
