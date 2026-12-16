// CLI utility to compare energy/silero VAD compaction outputs for one WAV file.
import { access, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NonRealTimeVAD } from '@ricky0123/vad-web';
import type { AudioFormat } from 'shared/audio/types';
import { segmentSentenceWindowSamples } from 'lib/audio-core/segmenter/sentenceWindowSegmenter';
import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';

type CliArgs = {
  inputPath: string;
  outputDir: string;
  paddingMs: number;
  minSpeechMs: number;
};

type ParsedWav = {
  format: AudioFormat;
  samples: Int16Array;
};

type Segment = {
  startMs: number;
  endMs: number;
};

const encoder = new WavPcm16Encoder();

const printUsage = () => {
  process.stdout.write(
    `${[
      'Usage:',
      '  pnpm vad:compare -- --input /abs/path/input.wav [--out /abs/path/dir] [--padding-ms 80] [--min-speech-ms 300]',
      '',
      'Output files:',
      '  <input-basename>.energy_compacted.wav',
      '  <input-basename>.silero_compacted.wav',
    ].join('\n')}\n`
  );
};

const parseArgs = (): CliArgs => {
  const raw = process.argv.slice(2);
  const getValue = (flag: string): string | null => {
    const index = raw.indexOf(flag);
    if (index < 0) {
      return null;
    }
    return raw[index + 1] ?? null;
  };

  const inputPath = getValue('--input');
  if (!inputPath) {
    printUsage();
    throw new Error('missing --input');
  }

  const outputDir = getValue('--out') ?? path.dirname(path.resolve(inputPath));
  const paddingMs = Number(getValue('--padding-ms') ?? '80');
  const minSpeechMs = Number(getValue('--min-speech-ms') ?? '300');

  if (!Number.isFinite(paddingMs) || paddingMs < 0) {
    throw new Error('invalid --padding-ms');
  }
  if (!Number.isFinite(minSpeechMs) || minSpeechMs < 0) {
    throw new Error('invalid --min-speech-ms');
  }

  return {
    inputPath: path.resolve(inputPath),
    outputDir: path.resolve(outputDir),
    paddingMs: Math.floor(paddingMs),
    minSpeechMs: Math.floor(minSpeechMs),
  };
};

const parsePcm16Wav = (bytes: Uint8Array): ParsedWav => {
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength
  );

  const readAscii = (offset: number, length: number): string => {
    let value = '';
    for (let index = 0; index < length; index += 1) {
      value += String.fromCharCode(view.getUint8(offset + index));
    }
    return value;
  };

  if (readAscii(0, 4) !== 'RIFF' || readAscii(8, 4) !== 'WAVE') {
    throw new Error('input must be RIFF/WAVE');
  }

  let offset = 12;
  let channels = 1;
  let sampleRate = 16000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= view.byteLength) {
    const chunkId = readAscii(offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataOffset = offset + 8;

    if (chunkId === 'fmt ') {
      const audioFormat = view.getUint16(chunkDataOffset, true);
      channels = view.getUint16(chunkDataOffset + 2, true);
      sampleRate = view.getUint32(chunkDataOffset + 4, true);
      bitsPerSample = view.getUint16(chunkDataOffset + 14, true);
      if (audioFormat !== 1) {
        throw new Error('only PCM wav is supported');
      }
    }

    if (chunkId === 'data') {
      dataOffset = chunkDataOffset;
      dataSize = chunkSize;
      break;
    }

    offset = chunkDataOffset + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0) {
    throw new Error('wav data chunk not found');
  }
  if (bitsPerSample !== 16) {
    throw new Error('only 16-bit PCM wav is supported');
  }

  const sampleCount = Math.floor(dataSize / 2);
  const samples = new Int16Array(sampleCount);
  for (let index = 0; index < sampleCount; index += 1) {
    samples[index] = view.getInt16(dataOffset + index * 2, true);
  }

  return {
    format: {
      sampleRate,
      channels,
    },
    samples,
  };
};

const keepSegments = (input: {
  samples: Int16Array;
  format: AudioFormat;
  segments: Segment[];
  paddingMs: number;
  minSpeechMs: number;
}): Int16Array => {
  const { samples, format } = input;
  const channels = Math.max(1, format.channels);
  const frameCount = Math.floor(samples.length / channels);
  const totalMs = Math.floor((frameCount * 1000) / format.sampleRate);

  const padded = input.segments
    .map(segment => ({
      startMs: Math.max(0, Math.floor(segment.startMs - input.paddingMs)),
      endMs: Math.min(totalMs, Math.ceil(segment.endMs + input.paddingMs)),
    }))
    .filter(segment => segment.endMs > segment.startMs)
    .sort((left, right) => left.startMs - right.startMs);

  if (padded.length === 0) {
    return new Int16Array(0);
  }

  const merged: Segment[] = [];
  for (const segment of padded) {
    const last = merged[merged.length - 1];
    if (!last || segment.startMs > last.endMs) {
      merged.push(segment);
      continue;
    }
    last.endMs = Math.max(last.endMs, segment.endMs);
  }

  const totalSpeechMs = merged.reduce(
    (sum, segment) => sum + (segment.endMs - segment.startMs),
    0
  );
  if (totalSpeechMs < input.minSpeechMs) {
    return new Int16Array(0);
  }

  const ranges = merged.map(segment => {
    const startFrame = Math.floor((segment.startMs * format.sampleRate) / 1000);
    const endFrame = Math.ceil((segment.endMs * format.sampleRate) / 1000);
    return {
      startIndex: Math.max(0, startFrame * channels),
      endIndex: Math.min(samples.length, endFrame * channels),
    };
  });

  const totalLength = ranges.reduce(
    (sum, range) => sum + Math.max(0, range.endIndex - range.startIndex),
    0
  );
  const output = new Int16Array(totalLength);

  let offset = 0;
  for (const range of ranges) {
    const slice = samples.subarray(range.startIndex, range.endIndex);
    output.set(slice, offset);
    offset += slice.length;
  }

  return output;
};

const toMonoFloat32 = (samples: Int16Array, channels: number): Float32Array => {
  if (channels <= 1) {
    const mono = new Float32Array(samples.length);
    for (let index = 0; index < samples.length; index += 1) {
      mono[index] = Math.max(-1, Math.min(1, samples[index] / 32768));
    }
    return mono;
  }

  const frameCount = Math.floor(samples.length / channels);
  const mono = new Float32Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      sum += samples[frame * channels + channel] ?? 0;
    }
    mono[frame] = Math.max(-1, Math.min(1, sum / channels / 32768));
  }
  return mono;
};

const runEnergyVad = (input: {
  samples: Int16Array;
  format: AudioFormat;
  paddingMs: number;
  minSpeechMs: number;
}): Int16Array => {
  const result = segmentSentenceWindowSamples(input.samples, input.format, {
    trimLeadingSilence: true,
    minSpeechMs: input.minSpeechMs,
  });
  return result.samples ?? new Int16Array(0);
};

const runSileroVad = async (input: {
  samples: Int16Array;
  format: AudioFormat;
  paddingMs: number;
  minSpeechMs: number;
}): Promise<Int16Array> => {
  const cwd = process.cwd();
  const modelPath = path.resolve(
    cwd,
    'src/resources/public/vad/silero_vad_legacy.onnx'
  );
  const ortDir = path.resolve(cwd, 'src/resources/public/vad/ort');
  const wasmPath = path.resolve(ortDir, 'ort-wasm-simd-threaded.wasm');
  const mjsPath = path.resolve(ortDir, 'ort-wasm-simd-threaded.mjs');

  await Promise.all([
    access(modelPath),
    access(wasmPath),
    access(mjsPath),
  ]);

  const modelUrl = pathToFileURL(modelPath).toString();
  const wasmUrl = pathToFileURL(wasmPath).toString();
  const mjsUrl = pathToFileURL(mjsPath).toString();

  const vad = await NonRealTimeVAD.new({
    modelURL: modelUrl,
    modelFetcher: async () => {
      const bytes = await readFile(modelPath);
      return bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      );
    },
    ortConfig: ort => {
      ort.env.logLevel = 'warning';
      ort.env.wasm.proxy = false;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = {
        wasm: wasmUrl,
        mjs: mjsUrl,
      };
    },
  });

  const mono = toMonoFloat32(input.samples, input.format.channels);
  const segments: Segment[] = [];
  for await (const item of vad.run(mono, input.format.sampleRate)) {
    segments.push({
      startMs: item.start,
      endMs: item.end,
    });
  }

  return keepSegments({
    samples: input.samples,
    format: input.format,
    segments,
    paddingMs: input.paddingMs,
    minSpeechMs: input.minSpeechMs,
  });
};

const writeOutputWav = async (input: {
  pcm: Int16Array;
  format: AudioFormat;
  outputPath: string;
}): Promise<void> => {
  const encoded = encoder.encode(input.pcm, input.format);
  await writeFile(input.outputPath, encoded.bytes);
};

const main = async () => {
  const args = parseArgs();
  const inputBytes = await readFile(args.inputPath);
  const parsed = parsePcm16Wav(inputBytes);
  const baseName = path.basename(args.inputPath, path.extname(args.inputPath));

  const energyPcm = runEnergyVad({
    samples: parsed.samples,
    format: parsed.format,
    paddingMs: args.paddingMs,
    minSpeechMs: args.minSpeechMs,
  });

  const sileroPcm = await runSileroVad({
    samples: parsed.samples,
    format: parsed.format,
    paddingMs: args.paddingMs,
    minSpeechMs: args.minSpeechMs,
  });

  const energyOut = path.join(args.outputDir, `${baseName}.energy_compacted.wav`);
  const sileroOut = path.join(args.outputDir, `${baseName}.silero_compacted.wav`);

  await writeOutputWav({
    pcm: energyPcm,
    format: parsed.format,
    outputPath: energyOut,
  });
  await writeOutputWav({
    pcm: sileroPcm,
    format: parsed.format,
    outputPath: sileroOut,
  });

  process.stdout.write(
    `${[
      'VAD compare completed.',
      `input:  ${args.inputPath}`,
      `energy: ${energyOut}`,
      `silero: ${sileroOut}`,
      `paddingMs=${args.paddingMs}, minSpeechMs=${args.minSpeechMs}`,
    ].join('\n')}\n`
  );
};

void main().catch(error => {
  process.stderr.write(`vad compare failed: ${String(error)}\n`);
  process.exitCode = 1;
});
