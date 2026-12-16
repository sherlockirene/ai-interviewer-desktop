import { access, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_DATA_ROOT = ['Library', 'Application Support'] as const;
const APP_DIR_CANDIDATES = ['ai-interviewer', 'Interview Assistant', '面试舱'] as const;
const CLEANUP_RELATIVE_PATHS = [
  'byok.secrets.secure',
  'settings.json',
  'qdrant',
] as const;
const LOCK_FILENAMES = ['SingletonLock', 'SingletonSocket'] as const;

const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const resolveUserDataDirs = (home: string): string[] => {
  const base = join(home, ...APP_DATA_ROOT);
  return APP_DIR_CANDIDATES.map(appDir => join(base, appDir));
};

const resolveCleanupTargets = (home: string): string[] => {
  const userDataDirs = resolveUserDataDirs(home);
  const targets: string[] = [];
  for (const userDataDir of userDataDirs) {
    for (const relativePath of CLEANUP_RELATIVE_PATHS) {
      targets.push(join(userDataDir, relativePath));
    }
  }
  return targets;
};

const resolveLockTargets = (home: string): string[] => {
  const userDataDirs = resolveUserDataDirs(home);
  const targets: string[] = [];
  for (const userDataDir of userDataDirs) {
    for (const filename of LOCK_FILENAMES) {
      targets.push(join(userDataDir, filename));
    }
  }
  return targets;
};

const hasRunningInstance = async (home: string): Promise<boolean> => {
  const lockTargets = resolveLockTargets(home);
  for (const lockTarget of lockTargets) {
    if (await pathExists(lockTarget)) {
      return true;
    }
  }
  return false;
};

const main = async (): Promise<void> => {
  const home = homedir();
  if (await hasRunningInstance(home)) {
    throw new Error(
      '检测到应用可能仍在运行，请先完全退出应用后再执行 clean:byok:data。'
    );
  }
  const targets = resolveCleanupTargets(home);
  await Promise.all(
    targets.map(path => rm(path, { force: true, recursive: true }))
  );
  process.stdout.write(
    `[clean:byok:data] 已清理 ${targets.length} 个目标（settings/byok/qdrant）\n`
  );
};

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  void main();
}

export {
  APP_DIR_CANDIDATES,
  CLEANUP_RELATIVE_PATHS,
  LOCK_FILENAMES,
  resolveUserDataDirs,
  resolveCleanupTargets,
  resolveLockTargets,
};
