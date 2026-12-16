import { access, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_DATA_ROOT = ['Library', 'Application Support'] as const;
const APP_DIR_CANDIDATES = [
  'ai-interviewer',
  'Interview Assistant',
  '面试舱',
] as const;
const SETTINGS_FILE = 'settings.json';
const SETTINGS_KEY = 'settings.v1';

const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const resolveSettingsFiles = (home: string): string[] => {
  const base = join(home, ...APP_DATA_ROOT);
  return APP_DIR_CANDIDATES.map(appDir => join(base, appDir, SETTINGS_FILE));
};

const clearFocusModeSettings = async (filePath: string): Promise<boolean> => {
  if (!(await pathExists(filePath))) {
    return false;
  }

  const store = JSON.parse(await readFile(filePath, 'utf8')) as Record<
    string,
    string
  >;
  const persistedSettings = store[SETTINGS_KEY];
  if (typeof persistedSettings !== 'string') {
    return false;
  }

  const parsed = JSON.parse(persistedSettings) as {
    state?: Record<string, unknown> & {
      focusModeSettings?: unknown;
    };
  };
  if (!parsed.state || !('focusModeSettings' in parsed.state)) {
    return false;
  }

  const { focusModeSettings: _focusModeSettings, ...stateWithoutFocusMode } =
    parsed.state;
  parsed.state = stateWithoutFocusMode;
  store[SETTINGS_KEY] = JSON.stringify(parsed);
  await writeFile(filePath, JSON.stringify(store, null, 2), 'utf8');
  return true;
};

const main = async (): Promise<void> => {
  const files = resolveSettingsFiles(
    process.env.AI_INTERVIEWER_SETTINGS_HOME ?? homedir()
  );
  const results = await Promise.all(files.map(clearFocusModeSettings));
  const changedCount = results.filter(Boolean).length;

  process.stdout.write(
    `[clear:focus-mode-settings] 已清除 ${changedCount} 个聚焦模式设置\n`
  );
};

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  void main().catch(error => {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'clear focus mode settings failed'}\n`
    );
    process.exit(1);
  });
}

export {
  APP_DIR_CANDIDATES,
  SETTINGS_FILE,
  SETTINGS_KEY,
  clearFocusModeSettings,
  resolveSettingsFiles,
};
