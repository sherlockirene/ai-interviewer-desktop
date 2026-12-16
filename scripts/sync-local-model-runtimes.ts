/** 中文：构建仅准备当前平台运行库及受信清单，绝不下载或复制大模型。 */
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_MODEL_CATALOG } from '../src/shared/localModels/catalog';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const listFiles = async (directory: string, prefix = ''): Promise<string[]> => {
  const result: string[] = [];
  for (const entry of await readdir(join(directory, prefix), {
    withFileTypes: true,
  })) {
    const file = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...(await listFiles(directory, file)));
    else if (entry.isFile()) result.push(file);
  }
  return result.sort();
};
/** 中文：仅构建端解析固定依赖，产物不依赖开发node_modules。 */
export const syncLocalModelRuntimes = async (capability?: 'stt' | 'tts' | 'ocr') => {
  const require = createRequire(join(root, 'package.json'));
  const target = `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`;
  if (!['darwin-arm64', 'darwin-x64', 'win-x64'].includes(target))
    throw new Error('local_model_platform_unsupported');
  for (const model of LOCAL_MODEL_CATALOG) {
    if (capability && model.capability !== capability) continue;
    if (model.runtime.packages) continue;
    const destination = join(root, `resources/${model.runtime.directory}`);
    const runtimeRoot = join(destination, 'runtime');
    const packageName =
      model.capability === 'tts' ? 'sherpa-onnx-node' : 'sherpa-onnx';
    const source = dirname(require.resolve(`${packageName}/package.json`));
    const metadata = JSON.parse(
      await readFile(join(source, 'package.json'), 'utf8')
    );
    if (metadata.version !== model.runtime.version)
      throw new Error('local_model_runtime_version_mismatch');
    await rm(runtimeRoot, { recursive: true, force: true });
    await mkdir(runtimeRoot, { recursive: true });
    for (const entry of await readdir(source, { withFileTypes: true }))
      if (entry.isFile())
        await cp(join(source, entry.name), join(runtimeRoot, entry.name));
    if (model.capability === 'tts') {
      const native = dirname(
        createRequire(join(source, 'package.json')).resolve(
          `sherpa-onnx-${target}/package.json`
        )
      );
      if (
        JSON.parse(await readFile(join(native, 'package.json'), 'utf8'))
          .version !== metadata.version
      )
        throw new Error('local_model_runtime_version_mismatch');
      for (const file of await readdir(native))
        if (/\.(node|dylib|dll|so(?:\.\d+)*)$/.test(file))
          await cp(join(native, file), join(runtimeRoot, file));
    }
    const files = [];
    for (const file of await listFiles(runtimeRoot)) {
      const bytes = await readFile(join(runtimeRoot, file));
      files.push({
        relativePath: `runtime/${file}`,
        sizeBytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        ...(model.capability === 'stt' ? { kind: 'runtime' } : {}),
      });
    }
    const manifest = {
      providerId: model.id,
      serviceId:
        model.capability === 'tts'
          ? 'kokoro-v1_1'
          : 'streaming-zipformer-zh-int8',
      target,
      runtimeVersion: metadata.version,
      modelVersion: model.version,
      ...(model.capability === 'stt'
        ? {
            runtimeRelativePath: 'runtime/index.js',
            modelRelativePath: 'models/zipformer-zh-int8',
          }
        : {}),
      files: [
        ...files,
        ...model.files.map(file => ({
          ...file,
          ...(model.capability === 'stt' ? { kind: 'model' } : {}),
        })),
      ],
    };
    await writeFile(
      join(destination, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    );
    process.stdout.write(
      `[local-models] ${model.capability} runtime ready; models excluded from installer\n`
    );
  }
};
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  void syncLocalModelRuntimes(
    process.argv[2] as 'stt' | 'tts' | undefined
  ).catch(() => {
    process.stderr.write('local_model_runtime_sync_failed\n');
    process.exitCode = 1;
  });
