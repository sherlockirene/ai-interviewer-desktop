// 保留已验证的 Mac 打包流程，前后只增加版本身份检查和产物清单。
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { writeReleaseManifest } from './releaseArtifactManifest';
import { resolveReleaseIdentity } from './releaseIdentity';
import { releaseFailure, runPnpm } from './releaseRuntime';

const main = async () => {
  if (process.argv.length !== 2)
    throw new Error('release_no_version_arguments');
  if (process.platform !== 'darwin' || !['arm64', 'x64'].includes(process.arch))
    throw new Error('release_mac_host_required');
  const root = process.cwd();
  const identity = resolveReleaseIdentity(root);
  await runPnpm(['run', 'package:prod:mac:adhoc']);
  const directory = join(root, 'dist', identity.tag);
  const arch = process.arch as 'arm64' | 'x64';
  const prefix = `ai-interviewer-v${identity.version}-mac-${arch}`;
  const allowed = ['.dmg', '.zip', '.dmg.blockmap', '.zip.blockmap'].map(
    extension => `${prefix}${extension}`
  );
  const names = (await readdir(directory)).filter(name =>
    allowed.includes(name)
  );
  await writeReleaseManifest(root, identity, 'mac', arch, directory, names);
  process.stdout.write(`macOS ${identity.tag} ${arch}: dist/${identity.tag}\n`);
};
void main().catch(releaseFailure);
