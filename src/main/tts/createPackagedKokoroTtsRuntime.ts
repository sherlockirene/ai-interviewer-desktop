/** 中文：独立推理进程按固定资源清单加载 Kokoro，不修改现有 STT 运行时。 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { type KokoroModel, createKokoroTtsRuntime } from './kokoroTtsRuntime';
import { resolveLocalTtsResources } from './localTtsResources';

const require = createRequire(import.meta.url);

/** 中文：仅在首次真实合成时调用；缺资源/校验失败时不加载 native addon。 */
export const createPackagedKokoroTtsRuntime = (
  resourcesRoot: string,
  runtimeRoot?: string
) => {
  let manifest: unknown;
  try {
    manifest = JSON.parse(
      readFileSync(join(runtimeRoot ?? resourcesRoot, 'manifest.json'), 'utf8')
    );
  } catch {
    throw new Error('tts_local_resource_missing');
  }
  const target = `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`;
  const { runtimePath, modelPath } = resolveLocalTtsResources({
    resourcesRoot,
    runtimeRoot,
    target,
    manifest,
  });
  const module = require(runtimePath) as {
    OfflineTts?: new (config: object) => KokoroModel;
  };
  if (typeof module.OfflineTts !== 'function')
    throw new Error('tts_local_runtime_invalid');
  const model = new module.OfflineTts({
    model: {
      kokoro: {
        model: join(modelPath, 'model.onnx'),
        voices: join(modelPath, 'voices.bin'),
        tokens: join(modelPath, 'tokens.txt'),
        dataDir: join(modelPath, 'espeak-ng-data'),
        dictDir: join(modelPath, 'dict'),
        lexicon: [
          join(modelPath, 'lexicon-us-en.txt'),
          join(modelPath, 'lexicon-zh.txt'),
        ].join(','),
        lang: '',
        lengthScale: 1,
      },
      numThreads: 2,
      debug: 0,
      provider: 'cpu',
    },
    ruleFsts: ['date-zh.fst', 'number-zh.fst', 'phone-zh.fst']
      .map(file => join(modelPath, file))
      .join(','),
    maxNumSentences: 1,
  });
  return createKokoroTtsRuntime(model);
};
