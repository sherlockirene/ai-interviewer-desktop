import { describe, expect, it, vi } from 'vitest';

import {
  parseCurrentWorktreeElectronPids,
  stopExistingMacDevApps,
} from '../stopExistingDevApps';

describe('stopExistingDevApps', () => {
  it('only selects Electron processes whose working directory is the current worktree', () => {
    expect(
      parseCurrentWorktreeElectronPids(
        'p101\nfcwd\nn/Users/example/project\np202\nfcwd\nn/Users/example/other\np303\nfcwd\nn/Users/example/project\n',
        '/Users/example/project'
      )
    ).toEqual([101, 303]);
  });

  it('quits the packaged app before terminating current-worktree Electron processes', async () => {
    const events: string[] = [];
    await stopExistingMacDevApps({
      platform: 'darwin',
      projectRoot: '/Users/example/project',
      runCommand: async command => {
        events.push(`command:${command}`);
      },
      listCurrentWorktreeElectronPids: async () => [101, 303],
      terminateProcess: pid => {
        events.push(`terminate:${pid}`);
      },
      isProcessAlive: () => false,
      wait: async () => {
        events.push('wait');
      },
    });

    expect(events).toEqual([
      'command:osascript',
      'command:pkill',
      'terminate:101',
      'terminate:303',
    ]);
  });

  it('does not start another app if the previous Electron does not terminate', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValue(21000);
    try {
      await expect(stopExistingMacDevApps({
        platform: 'darwin', projectRoot: '/workspace', runCommand: async () => {},
        listCurrentWorktreeElectronPids: async () => [101], terminateProcess: vi.fn(),
        isProcessAlive: () => true, wait: async () => {},
      })).rejects.toThrow('开发 Electron 未能退出');
    } finally {
      clock.mockRestore();
    }
  });

  it('does nothing outside macOS', async () => {
    const runCommand = vi.fn();
    await stopExistingMacDevApps({
      platform: 'linux',
      projectRoot: '/Users/example/project',
      runCommand,
      listCurrentWorktreeElectronPids: async () => [101],
      terminateProcess: vi.fn(),
      isProcessAlive: () => false,
      wait: async () => undefined,
    });

    expect(runCommand).not.toHaveBeenCalled();
  });
});
