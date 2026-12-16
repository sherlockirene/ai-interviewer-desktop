import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

/** 仅从各平台的固定安装目录定位 GitHub CLI，不通过 PATH 搜索可执行文件。 */
export const resolveGithubCliPath = (
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  isFile: (path: string) => boolean = existsSync
): string => {
  let candidates: string[];
  if (platform === 'darwin') {
    candidates = ['/opt/homebrew/bin/gh', '/usr/local/bin/gh'];
  } else if (platform === 'win32') {
    const programFiles = env.ProgramFiles ?? 'C:\\Program Files';
    const programFilesX86 =
      env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
    candidates = [
      win32.join(programFiles, 'GitHub CLI', 'gh.exe'),
      win32.join(programFilesX86, 'GitHub CLI', 'gh.exe'),
    ];
    if (env.LOCALAPPDATA)
      candidates.push(
        win32.join(env.LOCALAPPDATA, 'Programs', 'GitHub CLI', 'gh.exe')
      );
  } else {
    candidates = ['/usr/bin/gh', '/usr/local/bin/gh'];
  }

  const executable = candidates.find(isFile);
  if (!executable) throw new Error('github_release_cli_not_found');
  return executable;
};
