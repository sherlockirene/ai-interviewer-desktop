/** 中文：随包受信模型声明，OSS只分发数据，不允许远端替换路径或执行代码。 */
import ppocrFiles from './local-ocr-ppocr-files.json';
import tesseractFiles from './local-ocr-tesseract-files.json';
import sttFiles from './local-stt-files.json';
import ttsFiles from './local-tts-files.json';
import type { LocalModelDescriptor, LocalModelFile } from './types';
/** 中文：复用现有公开OSS桶，模型资源与应用release前缀分离。 */
export const LOCAL_MODEL_OSS_BASE =
  'https://interviewer-oss-releases.oss-cn-hangzhou.aliyuncs.com/local-models/v1';
/** 中文：拒绝越界、Windows特殊路径及运行库文件，模型只作为数据加载。 */
export const validateLocalModelFile = (file: LocalModelFile): void => {
  if (
    !file.relativePath.startsWith('models/') ||
    file.relativePath
      .split('/')
      .some(part => !part || part === '.' || part === '..') ||
    /[\\:]/.test(file.relativePath) ||
    [...file.relativePath].some(character => character.charCodeAt(0) < 32) ||
    /\.(?:dll|node|dylib|exe|js|cjs|mjs|so(?:\.\d+)*)$/i.test(
      file.relativePath
    ) ||
    !Number.isSafeInteger(file.sizeBytes) ||
    file.sizeBytes <= 0 ||
    !/^[a-f0-9]{64}$/.test(file.sha256)
  )
    throw new Error('local_model_manifest_invalid');
};
/** 中文：模型清单不依赖软件版本或账户登录状态。 */
export const LOCAL_MODEL_CATALOG: readonly LocalModelDescriptor[] = [
  {
    id: 'local-kokoro',
    capability: 'tts',
    runtime: {
      directory: 'local-tts',
      version: '1.13.8',
      requiredFiles: ['runtime/sherpa-onnx.js', 'runtime/sherpa-onnx.node'],
      targets: ['darwin-arm64', 'darwin-x64', 'win-x64'],
    },
    name: 'Kokoro',
    version: 'v1.1-zh-fp32',
    files: ttsFiles,
    sizeBytes: ttsFiles.reduce((n, f) => n + f.sizeBytes, 0),
  },
  {
    id: 'local-sherpa-onnx',
    capability: 'stt',
    runtime: {
      directory: 'local-stt',
      version: '1.13.8',
      requiredFiles: ['runtime/index.js'],
      targets: ['darwin-arm64', 'darwin-x64', 'win-x64'],
    },
    name: 'Sherpa Zipformer',
    version: '2025-06-30',
    files: sttFiles,
    sizeBytes: sttFiles.reduce((n, f) => n + f.sizeBytes, 0),
  },
  {
    id: 'local-tesseract',
    capability: 'ocr',
    name: 'Tesseract',
    version: 'eng-chi_sim-best-int-4.0.0',
    runtime: {
      directory: 'local-ocr-tesseract',
      version: '5.1.1',
      requiredFiles: [],
      packages: [
        {
          name: 'tesseract.js',
          version: '5.1.1',
          requiredFiles: ['src/worker-script/node/index.js'],
        },
        {
          name: 'tesseract.js-core',
          version: '5.1.1',
          requiredFiles: [
            'tesseract-core-lstm.wasm.js',
            'tesseract-core-simd-lstm.wasm.js',
            'tesseract-core-lstm.wasm',
            'tesseract-core-simd-lstm.wasm',
          ],
        },
      ],
      targets: ['darwin-arm64', 'darwin-x64', 'win-x64'],
    },
    files: tesseractFiles,
    sizeBytes: tesseractFiles.reduce((n, file) => n + file.sizeBytes, 0),
  },
  {
    id: 'local-ppocr',
    capability: 'ocr',
    name: 'PP-OCRv6 Small',
    version: 'v6-small-2026-10-25',
    runtime: {
      directory: 'local-ocr-ppocr',
      version: '1.24.1',
      requiredFiles: [],
      targets: ['darwin-arm64', 'win-x64'],
      packages: [
        {
          name: 'onnxruntime-node',
          version: '1.24.1',
          requiredFiles: [
            'dist/index.js',
            'bin/napi-v6/{platform}/{arch}/onnxruntime_binding.node',
          ],
          requiredFilesByTarget: {
            'darwin-arm64': [
              'bin/napi-v6/darwin/arm64/libonnxruntime.1.24.1.dylib',
            ],
            'win-x64': [
              'bin/napi-v6/win32/x64/onnxruntime.dll',
              'bin/napi-v6/win32/x64/DirectML.dll',
              'bin/napi-v6/win32/x64/dxcompiler.dll',
              'bin/napi-v6/win32/x64/dxil.dll',
            ],
          },
        },
        {
          name: '@techstark/opencv-js',
          version: '4.12.0-release.1',
          requiredFiles: ['dist/opencv.js'],
        },
        { name: 'sharp', version: '0.34.5', requiredFiles: ['lib/index.js'] },
      ],
    },
    files: ppocrFiles,
    sizeBytes: ppocrFiles.reduce((n, file) => n + file.sizeBytes, 0),
  },
];
for (const model of LOCAL_MODEL_CATALOG)
  for (const file of model.files) validateLocalModelFile(file);
