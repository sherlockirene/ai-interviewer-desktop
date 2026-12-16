// 同一个无版本参数命令：Windows 本机构建，Mac 经 SSH 构建并取回白名单文件。
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type ReleaseManifest,
  verifyReleaseManifest,
  windowsReleaseFiles,
  writeReleaseManifest,
} from './releaseArtifactManifest';
import { resolveReleaseIdentity } from './releaseIdentity';
import {
  loadReleaseEnvironment,
  releaseFailure,
  runPnpm,
  runReleaseCommand,
} from './releaseRuntime';
import {
  WINDOWS_UPDATE_BASE,
  createWindowsRemotePlan,
  windowsOutputName,
} from './releaseWindowsPlan';

const main = async () => {
  if (process.argv.length !== 2)
    throw new Error('release_no_version_arguments');
  const root = process.cwd();
  const identity = resolveReleaseIdentity(root);
  const directory = windowsOutputName(identity);
  if (process.platform === 'win32') {
    if (
      process.env.RELEASE_EXPECTED_COMMIT &&
      process.env.RELEASE_EXPECTED_COMMIT !== identity.commit
    )
      throw new Error('release_remote_tag_mismatch');
    // 不继承 Mac 的签名、后端和更新 feed；未签名是明确策略而非证书失败回退。
    const env = {
      ...process.env,
      WINDOWS_RELEASE_VERSION: identity.version,
      GITHUB_SHA: identity.commit,
      WINDOWS_SIGNING_MODE: 'unsigned',
      WINDOWS_PUBLISHER_NAME: '',
      API_BASE_URL: 'https://api.simpleloop.cn',
      WINDOWS_UPDATE_BASE_URL: WINDOWS_UPDATE_BASE,
      WINDOWS_RELEASE_OUTPUT_NAME: directory,
      // 中文：限制 esbuild 并行度，降低 Windows source map 阶段的峰值提交内存。
      GOMAXPROCS: process.env.GOMAXPROCS ?? '2',
    };
    await runPnpm(['run', 'package:windows:release'], env);
    const names = windowsReleaseFiles(identity.version);
    const source = join(root, 'dist', directory);
    const exportRoot = process.env.RELEASE_EXPORT_ROOT ?? root;
    const target = join(exportRoot, 'dist', directory);
    if (exportRoot !== root) {
      await mkdir(join(exportRoot, 'dist'), { recursive: true });
      await mkdir(target);
      for (const name of names)
        await copyFile(join(source, name), join(target, name));
    }
    await writeReleaseManifest(
      exportRoot,
      identity,
      'windows',
      'x64',
      target,
      names
    );
  } else if (process.platform === 'darwin') {
    loadReleaseEnvironment(root);
    const plan = createWindowsRemotePlan(
      identity,
      process.env.WINDOWS_RELEASE_SSH_HOST ?? '',
      process.env.WINDOWS_RELEASE_REPO ?? ''
    );
    await runReleaseCommand('ssh', [
      '-o',
      'BatchMode=yes',
      plan.host,
      'powershell.exe',
      '-NoProfile',
      '-EncodedCommand',
      Buffer.from(plan.bootstrap, 'utf16le').toString('base64'),
    ]);
    await mkdir(join(root, 'dist'), { recursive: true });
    const target = join(root, 'dist', directory);
    await mkdir(target);
    const receiptPath = join(target, 'release-manifest.json');
    await runReleaseCommand('scp', [
      '-o',
      'BatchMode=yes',
      `${plan.host}:${plan.remoteDist}/release-windows-x64.json`,
      receiptPath,
    ]);
    const manifest: ReleaseManifest = JSON.parse(
      await readFile(receiptPath, 'utf8')
    );
    if (manifest.directory !== directory)
      throw new Error('release_remote_directory_mismatch');
    for (const name of plan.files)
      await runReleaseCommand('scp', [
        '-o',
        'BatchMode=yes',
        `${plan.host}:${plan.remoteDist}/${directory}/${name}`,
        join(target, name),
      ]);
    await verifyReleaseManifest(root, manifest, identity, 'windows', 'x64');
    await writeFile(
      join(root, 'dist/release-windows-x64.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    );
  } else throw new Error('release_supported_host_required');
  process.stdout.write(`Windows ${identity.tag} unsigned: dist/${directory}\n`);
};
void main().catch(releaseFailure);
