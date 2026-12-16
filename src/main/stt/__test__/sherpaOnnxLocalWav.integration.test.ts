// 中文：使用已部署的本地 Zipformer 模型验收应用主进程 STT 服务。
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { SherpaOnnxRuntimeEvent } from 'shared/stt/sherpaOnnxRuntime';
import { createPackagedSherpaOnnxSttService } from '../createSherpaOnnxSttService';
import { describe, expect, it } from 'vitest';

const runRequested = process.env.RUN_LOCAL_SHERPA_ACCEPTANCE === '1';
const supportsPackagedTarget =
  process.platform === 'darwin' && process.arch === 'arm64';

// 中文：此验收只在显式开启且运行目标为 Apple Silicon Mac 时使用本地部署模型。
describe.skipIf(!runRequested || !supportsPackagedTarget)(
  'Sherpa 本地模型 WAV 验收',
  () => {
    it('通过应用主进程服务识别已部署模型中的两道中文问题', async () => {
      const runtimeRoot = resolve(process.cwd(), 'resources/local-stt');
      const resourceManifest = JSON.parse(
        readFileSync(join(runtimeRoot, 'manifest.json'), 'utf8')
      ) as {
        /** 中文：当前随包运行时声明的本地模型版本。 */
        modelVersion: string;
      };
      const modelRoot =
        process.env.LOCAL_SHERPA_MODEL_ROOT ??
        join(
          homedir(),
          'Library',
          'Application Support',
          'ai-interviewer',
          'local-models',
          'local-sherpa-onnx',
          resourceManifest.modelVersion
        );
      // 中文：语音样本包含两道预期问题，用于检验分片输入后的最终识别顺序。
      const samplePath = resolve(
        process.cwd(),
        'docs/manual-acceptance/automatic-question-turn/03-two-questions.wav'
      );
      const service = createPackagedSherpaOnnxSttService({
        resourcesRoot: resolve(modelRoot),
        runtimeRoot,
        target: 'darwin-arm64',
      });
      const sessionId = 'sherpa-local-wav-acceptance';
      const wav = readFileSync(samplePath);
      const dataOffset = wav.indexOf(Buffer.from('data'));
      expect(dataOffset).toBeGreaterThan(0);
      const dataLength = wav.readUInt32LE(dataOffset + 4);
      const pcm = wav.subarray(dataOffset + 8, dataOffset + 8 + dataLength);
      const sampleCount = pcm.length / 2;
      // 中文：按 PCM 分片收集真实模型返回的中间与最终识别事件。
      const events: SherpaOnnxRuntimeEvent[] = [];

      try {
        await service.start({ sessionId, sampleRate: 16000 });
        for (let start = 0; start < sampleCount; start += 3200) {
          const length = Math.min(3200, sampleCount - start);
          const samples = new Float32Array(length);
          for (let index = 0; index < length; index += 1) {
            samples[index] = pcm.readInt16LE((start + index) * 2) / 32768;
          }
          events.push(
            ...(await service.sendAudio({
              sessionId,
              sampleRate: 16000,
              samples,
            }))
          );
        }
        events.push(...(await service.finish(sessionId)));

        expect(
          events.some(event => event.phase === 'partial'),
          '流式识别应在最终结果前产出中间文本'
        ).toBe(true);
        expect(events.filter(event => event.phase === 'final').map(event => event.text)).toEqual([
          '请介绍一下你最近参与的项目并说明你负责了哪些工作',
          '如果线上服务突然变慢你会怎样排查',
        ]);
      } finally {
        await service.shutdown();
      }
    }, 30000);
  }
);
