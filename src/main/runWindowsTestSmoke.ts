import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
// 在显式 Windows 原生冒烟模式检查真实依赖；构建器为测试/正式候选包隔离身份与端口。
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import type { Logger } from '../lib/logger/Logger';
import { createQdrantServiceManager } from './qdrant/QdrantServiceManager';
import { createBackgroundSherpaOnnxSttService } from './stt/createBackgroundSherpaOnnxSttService';
import {
  type ResponsivenessEvidence,
  measureResponsiveness,
} from './stt/measureResponsiveness';
import { executeWindowsTestSmoke } from './windowsTestSmoke';

const readPcm16Wave = (data: Buffer) => {
  if (
    data.toString('ascii', 0, 4) !== 'RIFF' ||
    data.toString('ascii', 8, 12) !== 'WAVE'
  )
    throw new Error('smoke_wave_invalid');
  let sampleRate = 0;
  let audio: Buffer | undefined;
  for (let offset = 12; offset + 8 <= data.length; ) {
    const kind = data.toString('ascii', offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > data.length) throw new Error('smoke_wave_invalid');
    if (kind === 'fmt ') {
      if (
        size < 16 ||
        data.readUInt16LE(start) !== 1 ||
        data.readUInt16LE(start + 2) !== 1 ||
        data.readUInt16LE(start + 14) !== 16
      )
        throw new Error('smoke_wave_format');
      sampleRate = data.readUInt32LE(start + 4);
    }
    if (kind === 'data') audio = data.subarray(start, start + size);
    offset = start + size + (size % 2);
  }
  if (!audio?.length || sampleRate !== 16000 || audio.length % 2)
    throw new Error('smoke_wave_format');
  const samples = new Float32Array(audio.length / 2 + sampleRate / 2);
  for (let i = 0; i < audio.length / 2; i++)
    samples[i] = audio.readInt16LE(i * 2) / 32768;
  return { samples, sampleRate };
};

/** 报告路径由构建器通过环境传入；检查不连接后端、不录音、不输出转写。 */
export const runWindowsTestSmoke = async (
  resources: string,
  output: string,
  logger: Logger,
  ports = { http: 16333, grpc: 16334 }
) => {
  const directory = await mkdtemp(join(tmpdir(), 'interviewer-test-smoke-'));
  const qdrant = createQdrantServiceManager({
    logger,
    config: {
      url: `http://127.0.0.1:${ports.http}`,
      grpcPort: ports.grpc,
      exclusive: true,
      dataDir: join(directory, 'qdrant'),
      binaryPath: join(resources, 'qdrant', 'qdrant.exe'),
      startupTimeoutMs: 15_000,
    },
  });
  const service = createBackgroundSherpaOnnxSttService({
    resourcesRoot: join(resources, 'local-stt'),
  });
  const responsiveness: Partial<
    Record<'startup' | 'decode', ResponsivenessEvidence>
  > = {};
  return executeWindowsTestSmoke({
    sqlite: async () => {
      const database = new Database(join(directory, 'smoke.sqlite'));
      try {
        database.exec(
          'CREATE TABLE smoke (value INTEGER); INSERT INTO smoke VALUES (42)'
        );
        const row = database.prepare('SELECT value FROM smoke').get() as {
          value: number;
        };
        if (row.value !== 42) throw new Error('sqlite_smoke_failed');
      } finally {
        database.close();
      }
    },
    startQdrant: qdrant.start,
    stopQdrant: qdrant.stop,
    tts: async () => {
      const runtime = createRequire(import.meta.url)(join(resources, 'local-tts/runtime/sherpa-onnx.js'));
      if(typeof runtime.OfflineTts !== 'function') throw new Error('local_tts_runtime_missing');
    },
    stt: async () => {
      // 中文：基础安装包不带模型，仍校验真正加载WASM；已提供模型夹具时保留推理冒烟。
      if(!existsSync(join(resources, 'local-stt/models/zipformer-zh-int8/test_wavs/0.wav'))) {
        const runtime = createRequire(import.meta.url)(join(resources, 'local-stt/runtime/index.js'));
        if(typeof runtime.createOnlineRecognizer !== 'function') throw new Error('local_stt_runtime_missing');
        return;
      }

      const wave = readPcm16Wave(
        await readFile(
          join(
            resources,
            'local-stt',
            'models',
            'zipformer-zh-int8',
            'test_wavs',
            '0.wav'
          )
        )
      );
      try {
        responsiveness.startup = await measureResponsiveness(() =>
          service.start({
            sessionId: 'package-smoke',
            sampleRate: wave.sampleRate,
          })
        );
        responsiveness.decode = await measureResponsiveness(async () => {
          const events = [
            ...(await service.sendAudio({
              sessionId: 'package-smoke',
              ...wave,
            })),
            ...(await service.finish('package-smoke')),
          ];
          if (!events.some(event => event.text.trim().length > 0))
            throw new Error('stt_smoke_empty');
        });
        if (Object.values(responsiveness).some(item => item.maxGapMs > 1000))
          throw new Error('stt_smoke_main_thread_blocked');
      } finally {
        await service.shutdown();
      }
    },
    cleanup: () => rm(directory, { recursive: true, force: true }),
    write: report =>
      writeFile(
        output,
        JSON.stringify({ ...report, responsiveness, modelValidation: existsSync(join(resources, 'local-stt/models')) ? 'fixture-inference' : 'runtime-only-models-optional' }, null, 2),
        'utf8'
      ),
  });
};
