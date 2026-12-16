import { cp, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const sourceVadDist = path.join(
  root,
  'node_modules',
  '@ricky0123',
  'vad-web',
  'dist'
);
const sourceOrtDist = path.join(root, 'node_modules', 'onnxruntime-web', 'dist');
const targetVadDir = path.join(root, 'src', 'resources', 'public', 'vad');
const targetOrtDir = path.join(targetVadDir, 'ort');

const ensureExists = async targetPath => {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
};

const copyIfExists = async (sourcePath, targetPath) => {
  if (!(await ensureExists(sourcePath))) {
    throw new Error(`Missing source asset: ${sourcePath}`);
  }
  await cp(sourcePath, targetPath, { force: true });
};

const syncVadAssets = async () => {
  await mkdir(targetVadDir, { recursive: true });
  await mkdir(targetOrtDir, { recursive: true });

  await copyIfExists(
    path.join(sourceVadDist, 'silero_vad_legacy.onnx'),
    path.join(targetVadDir, 'silero_vad_legacy.onnx')
  );
  await copyIfExists(
    path.join(sourceVadDist, 'silero_vad_v5.onnx'),
    path.join(targetVadDir, 'silero_vad_v5.onnx')
  );

  await rm(targetOrtDir, { recursive: true, force: true });
  await mkdir(targetOrtDir, { recursive: true });

  const ortFiles = [
    'ort-wasm-simd-threaded.wasm',
    'ort-wasm-simd-threaded.mjs',
    'ort-wasm-simd-threaded.jsep.wasm',
    'ort-wasm-simd-threaded.jsep.mjs',
    'ort-wasm-simd-threaded.asyncify.wasm',
    'ort-wasm-simd-threaded.asyncify.mjs',
    'ort-wasm-simd-threaded.jspi.wasm',
    'ort-wasm-simd-threaded.jspi.mjs',
  ];

  for (const fileName of ortFiles) {
    await copyIfExists(
      path.join(sourceOrtDist, fileName),
      path.join(targetOrtDir, fileName)
    );
  }

  process.stdout.write(
    `[sync-vad-assets] synced assets into ${path.relative(root, targetVadDir)}\n`
  );
};

await syncVadAssets();
