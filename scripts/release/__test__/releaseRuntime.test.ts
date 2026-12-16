import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseFailure } from '../releaseRuntime';

const originalExitCode = process.exitCode;

afterEach(() => {
  process.exitCode = originalExitCode;
  vi.restoreAllMocks();
});

describe('release failure reporting', () => {
  it('explains that an existing object without SHA-256 metadata is not overwritten', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    releaseFailure(
      new Error(
        'release_remote_artifact_hash_missing: releases/v0.2.9/package.dmg'
      )
    );
    expect(write).toHaveBeenCalledWith(
      expect.stringContaining('没有 SHA-256 标记，已停止上传：releases/v0.2.9/package.dmg')
    );
    expect(process.exitCode).toBe(1);
  });

  it('explains that an existing object with a different digest is preserved', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    releaseFailure(
      new Error(
        'release_remote_artifact_conflict: releases/windows/x64/package.exe'
      )
    );
    expect(write).toHaveBeenCalledWith(
      expect.stringContaining('与本地产物不同，已停止上传：releases/windows/x64/package.exe')
    );
    expect(process.exitCode).toBe(1);
  });
});
