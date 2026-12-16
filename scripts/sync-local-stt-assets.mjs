import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** 中文：首个随包中文流式 Zipformer 模型的固定版本。 */
export const LOCAL_STT_MODEL_VERSION = '2025-06-30';
/** 中文：首个随包模型的官方压缩包地址。 */
export const LOCAL_STT_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30.tar.bz2';
/** 中文：资源目录中保持稳定的本地模型服务身份。 */
export const LOCAL_STT_SERVICE_ID = 'streaming-zipformer-zh-int8';

const MODEL_DIRECTORY = `sherpa-onnx-streaming-zipformer-zh-int8-${LOCAL_STT_MODEL_VERSION}`;
const MODEL_REQUIRED_FILES = [
  'encoder.int8.onnx',
  'decoder.onnx',
  'joiner.int8.onnx',
  'tokens.txt',
];

/** 中文：把平台和架构映射为资源清单目标。 */
export const toLocalSttTarget = (
  /** 中文：Node 返回的平台名称。 */
  platform,
  /** 中文：Node 返回的架构名称。 */
  arch
) => {
  if (platform === 'darwin' && arch === 'arm64') return 'darwin-arm64';
  if (platform === 'darwin' && arch === 'x64') return 'darwin-x64';
  if (platform === 'win32' && arch === 'x64') return 'win-x64';
  throw new Error(`Unsupported local STT target: ${platform}/${arch}`);
};

/** 中文：合并 runtime 和 model 文件摘要为主进程可校验的 manifest。 */
export const createLocalSttManifest = input => ({
  /** 中文：manifest 归属的 Provider 身份。 */
  providerId: 'local-sherpa-onnx',
  /** 中文：manifest 归属的模型 Service 身份。 */
  serviceId: LOCAL_STT_SERVICE_ID,
  /** 中文：构建产物对应的桌面平台目标。 */
  target: input.target,
  /** 中文：随包 sherpa-onnx runtime 版本。 */
  runtimeVersion: input.runtimeVersion,
  /** 中文：随包模型版本。 */
  modelVersion: input.modelVersion,
  /** 中文：主进程加载的 runtime 入口。 */
  runtimeRelativePath: 'runtime/index.js',
  /** 中文：主进程加载模型文件的目录。 */
  modelRelativePath: 'models/zipformer-zh-int8',
  /** 中文：runtime 和模型的完整校验清单。 */
  files: [
    ...input.runtimeFiles.map(file => ({ ...file, kind: 'runtime' })),
    ...input.modelFiles.map(file => ({ ...file, kind: 'model' })),
  ],
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const exists = async filePath => {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
};

const listFiles = async (directory, rootDirectory = directory) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(absolutePath, rootDirectory)));
    } else if (entry.isFile()) {
      files.push(
        path.relative(rootDirectory, absolutePath).split(path.sep).join('/')
      );
    }
  }
  return files.sort();
};

const summarizeFile = async (absolutePath, relativePath) => {
  const data = await readFile(absolutePath);
  return {
    relativePath,
    sha256: createHash('sha256').update(data).digest('hex'),
    sizeBytes: data.byteLength,
  };
};

const hasRequiredModelFiles = async modelDirectory => {
  for (const fileName of MODEL_REQUIRED_FILES) {
    if (!(await exists(path.join(modelDirectory, fileName)))) return false;
  }
  return true;
};

/** Windows 使用已有构建依赖 Python 3.11，避开 tar/bzip2 外部管道。 */
export const getLocalSttExtractionCommand = ({
  platform,
  archivePath,
  temporaryDirectory,
}) =>
  platform === 'win32'
    ? {
        executable: 'python',
        args: [
          '-c',
          "import sys, tarfile\nassert sys.version_info[:2] == (3, 11), 'Python 3.11 required'\nwith tarfile.open(sys.argv[1], mode='r:bz2') as archive:\n    archive.extractall(path='.', filter='data')",
          path.win32.basename(archivePath),
        ],
        cwd: temporaryDirectory,
        timeout: 120_000,
      }
    : {
        executable: 'tar',
        args: ['xjf', archivePath, '-C', temporaryDirectory],
      };

const syncModel = async modelDirectory => {
  if (await hasRequiredModelFiles(modelDirectory)) return;

  await mkdir(path.dirname(modelDirectory), { recursive: true });
  const temporaryDirectory = await mkdtemp(
    path.join(path.dirname(modelDirectory), '.local-stt-download-')
  );
  const archivePath = path.join(temporaryDirectory, 'model.tar.bz2');
  try {
    process.stdout.write(`[local-stt] downloading ${LOCAL_STT_MODEL_URL}\n`);
    execFileSync('curl', ['-fL', LOCAL_STT_MODEL_URL, '-o', archivePath], {
      stdio: 'inherit',
    });
    const extraction = getLocalSttExtractionCommand({
      platform: process.platform,
      archivePath,
      temporaryDirectory,
    });
    process.stdout.write(
      `[local-stt] extracting with ${extraction.executable}\n`
    );
    execFileSync(extraction.executable, extraction.args, {
      stdio: 'inherit',
      cwd: extraction.cwd,
      timeout: extraction.timeout,
    });
    process.stdout.write('[local-stt] model archive extracted\n');
    const extractedDirectory = path.join(temporaryDirectory, MODEL_DIRECTORY);
    if (!(await hasRequiredModelFiles(extractedDirectory))) {
      throw new Error('local_stt_model_archive_missing_required_files');
    }
    await rm(modelDirectory, { recursive: true, force: true });
    await mkdir(path.dirname(modelDirectory), { recursive: true });
    await cp(extractedDirectory, modelDirectory, {
      /** 中文：模型目录必须成为安装包内的普通文件目录。 */
      recursive: true,
      dereference: true,
    });
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
};

/** 中文：同步当前平台的 runtime、模型和完整 manifest。 */
export const syncLocalSttAssets = async ({
  projectRoot = root,
  platform = process.platform,
  arch = process.arch,
} = {}) => {
  const target = toLocalSttTarget(platform, arch);
  const resourceDirectory = path.join(projectRoot, 'resources', 'local-stt');
  const runtimeDirectory = path.join(resourceDirectory, 'runtime');
  const modelDirectory = path.join(
    resourceDirectory,
    'models',
    'zipformer-zh-int8'
  );
  const runtimeSourceDirectory = path.join(
    projectRoot,
    'node_modules',
    'sherpa-onnx'
  );
  const runtimePackage = JSON.parse(
    readFileSync(path.join(runtimeSourceDirectory, 'package.json'), 'utf8')
  );

  await rm(runtimeDirectory, { recursive: true, force: true });
  await mkdir(resourceDirectory, { recursive: true });
  await cp(runtimeSourceDirectory, runtimeDirectory, {
    /** 中文：pnpm 依赖目录可能是符号链接，安装包必须复制真实文件。 */
    recursive: true,
    dereference: true,
  });
  await syncModel(modelDirectory);

  const runtimeFiles = [];
  for (const relativePath of await listFiles(
    runtimeDirectory,
    resourceDirectory
  )) {
    runtimeFiles.push(
      await summarizeFile(
        path.join(resourceDirectory, relativePath),
        relativePath
      )
    );
  }
  const modelFiles = [];
  for (const relativePath of await listFiles(
    modelDirectory,
    resourceDirectory
  )) {
    modelFiles.push(
      await summarizeFile(
        path.join(resourceDirectory, relativePath),
        relativePath
      )
    );
  }

  const manifest = createLocalSttManifest({
    target,
    runtimeVersion: runtimePackage.version,
    modelVersion: LOCAL_STT_MODEL_VERSION,
    runtimeFiles,
    modelFiles,
  });
  await writeFile(
    path.join(resourceDirectory, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );
  process.stdout.write(
    `[local-stt] synced ${target} resources into ${path.relative(projectRoot, resourceDirectory)}\n`
  );
  return manifest;
};

const isMainModule =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMainModule) {
  await syncLocalSttAssets();
}
