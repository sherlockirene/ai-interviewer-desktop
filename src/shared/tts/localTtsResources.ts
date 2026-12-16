/** 中文：Local TTS 固定资源版本；模型文件仅从官方校验过的归档同步。 */
export const LOCAL_TTS_PROVIDER_ID = 'local-kokoro';
export const LOCAL_TTS_SERVICE_ID = 'kokoro-v1_1';
export const LOCAL_TTS_MODEL_VERSION = 'v1.1-zh-fp32';
export const LOCAL_TTS_RUNTIME_VERSION = '1.13.8';
export const LOCAL_TTS_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2';
export const LOCAL_TTS_MODEL_SHA256 =
  'a3f4c73d043860e3fd2e5b06f36795eb81de0fc8e8de6df703245edddd87dbad';

/** 中文：独立资源目录避免耦合 STT 模型或其会话生命周期。 */
export const LOCAL_TTS_REQUIRED_FILES = [
  'runtime/sherpa-onnx.js',
  'runtime/sherpa-onnx.node',
  'models/kokoro/model.onnx',
  'models/kokoro/voices.bin',
  'models/kokoro/tokens.txt',
  'models/kokoro/lexicon-zh.txt',
  'models/kokoro/lexicon-us-en.txt',
  'models/kokoro/date-zh.fst',
  'models/kokoro/number-zh.fst',
  'models/kokoro/phone-zh.fst',
] as const;
