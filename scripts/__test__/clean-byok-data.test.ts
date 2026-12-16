import { describe, expect, it } from 'vitest';
import { join } from 'node:path';

import {
  APP_DIR_CANDIDATES,
  CLEANUP_RELATIVE_PATHS,
  LOCK_FILENAMES,
  resolveCleanupTargets,
  resolveLockTargets,
  resolveUserDataDirs,
} from '../clean-byok-data';

describe('clean-byok-data script helpers', () => {
  it('resolves userData dirs for all supported app names', () => {
    const home = '/Users/tester';
    const dirs = resolveUserDataDirs(home);

    expect(dirs).toEqual(
      APP_DIR_CANDIDATES.map(appDir =>
        join(home, 'Library', 'Application Support', appDir)
      )
    );
  });

  it('includes settings, byok secrets and qdrant targets', () => {
    const home = '/Users/tester';
    const targets = resolveCleanupTargets(home);

    expect(targets.length).toBe(
      APP_DIR_CANDIDATES.length * CLEANUP_RELATIVE_PATHS.length
    );
    expect(
      targets.some(path => path.endsWith(`/${CLEANUP_RELATIVE_PATHS[2]}`))
    ).toBe(true);
    expect(
      targets.some(path => path.endsWith(`/${CLEANUP_RELATIVE_PATHS[1]}`))
    ).toBe(true);
  });

  it('builds lock file target list for run-state detection', () => {
    const home = '/Users/tester';
    const lockTargets = resolveLockTargets(home);

    expect(lockTargets.length).toBe(
      APP_DIR_CANDIDATES.length * LOCK_FILENAMES.length
    );
    expect(
      lockTargets.some(path => path.endsWith(`/${LOCK_FILENAMES[0]}`))
    ).toBe(true);
  });
});
