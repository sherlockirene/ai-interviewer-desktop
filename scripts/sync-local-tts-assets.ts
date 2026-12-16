/** 中文：固定版本的 Local TTS 资源同步；归档校验通过才解包并生成安装包清单。 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type LocalTtsManifest,
  resolveLocalTtsResources,
} from '../src/main/tts/localTtsResources';
import {
  LOCAL_TTS_MODEL_SHA256,
  LOCAL_TTS_MODEL_URL,
  LOCAL_TTS_MODEL_VERSION,
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_RUNTIME_VERSION,
  LOCAL_TTS_SERVICE_ID,
} from '../src/shared/tts/localTtsResources';

type ResourceFile = LocalTtsManifest['files'][number];
/** 中文：模型/运行时版本统一固定，保留每个文件的大小和摘要供运行时校验。 */
export const createLocalTtsManifest = (
  target: string,
  files: ResourceFile[]
): LocalTtsManifest => ({
  providerId: LOCAL_TTS_PROVIDER_ID,
  serviceId: LOCAL_TTS_SERVICE_ID,
  target,
  runtimeVersion: LOCAL_TTS_RUNTIME_VERSION,
  modelVersion: LOCAL_TTS_MODEL_VERSION,
  files,
});
/** 中文：下载完整性失败时不进入解包步骤。 */
export const verifyLocalTtsArchive = (bytes: Uint8Array): void => {
  if (
    createHash('sha256').update(bytes).digest('hex') !== LOCAL_TTS_MODEL_SHA256
  ) {
    throw new Error('tts_local_archive_checksum_failed');
  }
};
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const exists = async (path: string) => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};
const listFiles = async (root: string, prefix = ''): Promise<string[]> => {
  const result: string[] = [];
  for (const entry of await readdir(join(root, prefix), {
    withFileTypes: true,
  })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...(await listFiles(root, path)));
    else if (entry.isFile()) result.push(path);
  }
  return result.sort();
};

/** 中文：构建入口保持与既有 Local STT 相同的资源目录模式，完全独立于 STT 会话。 */
export const syncLocalTtsAssets = async (
  options: { projectRoot?: string; archivePath?: string } = {}
): Promise<void> => {
  const root = options.projectRoot ?? projectRoot;
  const target = `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`;
  if (!['darwin-arm64', 'darwin-x64', 'win-x64'].includes(target))
    throw new Error('tts_local_platform_unsupported');
  const resourcesRoot = join(root, 'resources/local-tts');
  try {
    const manifest = JSON.parse(
      await readFile(join(resourcesRoot, 'manifest.json'), 'utf8')
    );
    resolveLocalTtsResources({ resourcesRoot, target, manifest });
    process.stdout.write('[local-tts] resources verified\n');
    return;
  } catch {
    /* 中文：缺资源或旧版本时重新构建；生成目录不包含用户文件。 */
  }
  const require = createRequire(join(root, 'package.json'));
  const runtimePackage = dirname(
    require.resolve('sherpa-onnx-node/package.json')
  );
  const runtime = JSON.parse(
    await readFile(join(runtimePackage, 'package.json'), 'utf8')
  );
  const nativePackage = dirname(
    createRequire(join(runtimePackage, 'package.json')).resolve(
      `sherpa-onnx-${target}/package.json`
    )
  );
  const native = JSON.parse(
    await readFile(join(nativePackage, 'package.json'), 'utf8')
  );
  if (
    runtime.version !== LOCAL_TTS_RUNTIME_VERSION ||
    native.version !== LOCAL_TTS_RUNTIME_VERSION
  )
    throw new Error('tts_local_runtime_version_mismatch');
  await mkdir(join(root, 'resources'), { recursive: true });
  const staging = await mkdtemp(join(root, 'resources', '.local-tts-build-'));
  const cache = join(tmpdir(), 'interviewer-local-tts');
  await mkdir(cache, { recursive: true });
  const archivePath =
    options.archivePath ??
    process.env.LOCAL_TTS_MODEL_ARCHIVE ??
    join(cache, `${LOCAL_TTS_MODEL_SHA256}.tar.bz2`);
  try {
    if (!(await exists(archivePath))) {
      process.stdout.write('[local-tts] downloading fixed Kokoro archive\n');
      execFileSync(
        'curl',
        ['-fL', '--max-time', '300', LOCAL_TTS_MODEL_URL, '-o', archivePath],
        { stdio: 'inherit' }
      );
    }
    verifyLocalTtsArchive(await readFile(archivePath));
    if (process.platform === 'win32') {
      execFileSync(
        'python',
        [
          '-c',
          "import sys,tarfile; assert sys.version_info[:2] == (3,11), 'Python 3.11 required'; archive=tarfile.open(sys.argv[1],mode='r:bz2'); archive.extractall(path=sys.argv[2],filter='data'); archive.close()",
          archivePath,
          staging,
        ],
        { stdio: 'inherit', timeout: 120000 }
      );
    } else
      execFileSync('tar', ['xjf', archivePath, '-C', staging], {
        stdio: 'inherit',
        timeout: 120000,
      });
    await mkdir(join(staging, 'models'), { recursive: true });
    await rename(
      join(staging, 'kokoro-multi-lang-v1_1'),
      join(staging, 'models/kokoro')
    );
    await mkdir(join(staging, 'runtime'), { recursive: true });
    for (const entry of await readdir(runtimePackage, {
      withFileTypes: true,
    })) {
      if (entry.isFile())
        await cp(
          join(runtimePackage, entry.name),
          join(staging, 'runtime', entry.name)
        );
    }
    for (const file of await readdir(nativePackage)) {
      if (/\.(node|dylib|dll|so(?:\.\d+)*)$/.test(file))
        await cp(join(nativePackage, file), join(staging, 'runtime', file));
    }
    const files: ResourceFile[] = [];
    for (const relativePath of await listFiles(staging)) {
      const bytes = await readFile(join(staging, relativePath));
      files.push({
        relativePath,
        sizeBytes: bytes.byteLength,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
    }
    const manifest = createLocalTtsManifest(target, files);
    await writeFile(
      join(staging, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    );
    resolveLocalTtsResources({ resourcesRoot: staging, target, manifest });
    await rm(resourcesRoot, { recursive: true, force: true });
    await rename(staging, resourcesRoot);
    process.stdout.write('[local-tts] model and native runtime synchronized\n');
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
};
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv.includes('--help'))
    process.stdout.write(
      'pnpm sync:local-tts-assets [LOCAL_TTS_MODEL_ARCHIVE=path]\n'
    );
  else
    void syncLocalTtsAssets().catch(error => {
      process.stderr.write(
        `${error instanceof Error ? error.message : 'tts_local_sync_failed'}\n`
      );
      process.exitCode = 1;
    });
}
