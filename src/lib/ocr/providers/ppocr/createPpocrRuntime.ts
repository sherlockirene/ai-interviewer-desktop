/** 中文：Small 原生 ONNX 适配器；只负责图像与模型协议，不接触账户或用户选择。 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import sharp from 'sharp';
import type { OcrBlock, OcrProvider } from 'shared/ocr/types';
import { cropTextBox, detectBoxes } from './ppocrGeometry';
import { decodeCtc, toChw } from './ppocrTensors';
/** 中文：模型推理端口，生产使用 CPU 原生会话，测试替换权重执行。 */
interface ModelSession {
  /** 中文：ONNX 导出输入名称。 */ inputNames: readonly string[];
  /** 中文：ONNX 导出输出名称。 */ outputNames: readonly string[];
  /** 中文：一次推理的张量输入/输出。 */ run(
    feeds: Record<string, Tensor>
  ): Promise<Record<string, { data: unknown; dims: readonly number[] }>>;
  /** 中文：释放原生模型内存。 */ release(): Promise<void>;
}
/** 中文：创建本地 Small 会话；模型文件路径只由主进程受控目录拼接。 */
export const createPpocrRuntime = async (
  /** 中文：已验证的当前版本 models/ppocr 目录。 */ root: string,
  /** 中文：原生会话工厂，测试不加载外部模型。 */ dependencies: {
    createSession?: (path: string) => Promise<ModelSession>;
  } = {}
): Promise<OcrProvider & { dispose(): Promise<void> }> => {
  const dictionary = (await readFile(join(root, 'ppocrv6_dict.txt'), 'utf8'))
    .replace(/\r/g, '')
    .trimEnd()
    .split('\n');
  const createSession =
    dependencies.createSession ??
    (path =>
      InferenceSession.create(path, {
        executionProviders: ['cpu'],
        intraOpNumThreads: 1,
        interOpNumThreads: 1,
        executionMode: 'sequential',
        graphOptimizationLevel: 'all',
      }));
  const detector = await createSession(join(root, 'det-inference.onnx'));
  let recognizer: ModelSession;
  try {
    recognizer = await createSession(join(root, 'rec-inference.onnx'));
  } catch (error) {
    await detector.release();
    throw error;
  }
  let disposed = false;
  return {
    async dispose() {
      if (disposed) return;
      disposed = true;
      await Promise.all([detector.release(), recognizer.release()]);
    },
    async recognize(input, options) {
      const check = () => {
        if (disposed) throw new Error('ocr_local_disposed');
        if (options?.signal?.aborted) throw new Error('ocr_cancelled');
      };
      check();
      // 中文：只信解码后的尺寸，限制解压后像素，防止伪造截图尺寸撑爆内存。
      const decoded = await sharp(input.image, { limitInputPixels: 16_777_216 })
        .removeAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      const { width, height } = decoded.info;
      const ratio = Math.min(1, 1536 / Math.max(width, height));
      const w = Math.max(32, Math.round((width * ratio) / 32) * 32);
      const h = Math.max(32, Math.round((height * ratio) / 32) * 32);
      const resized = await sharp(decoded.data, {
        raw: { width, height, channels: 3 },
      })
        .resize(w, h, { fit: 'fill', kernel: 'linear' })
        .raw()
        .toBuffer();
      check();
      const detection = await detector.run({
        [detector.inputNames[0]]: new Tensor(
          'float32',
          toChw(resized, w, h, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
          [1, 3, h, w]
        ),
      });
      const output = detection[detector.outputNames[0]];
      if (
        output.dims.length !== 4 ||
        output.dims[0] !== 1 ||
        output.dims[1] !== 1 ||
        !(output.data instanceof Float32Array)
      )
        throw new Error('ocr_output_invalid');
      const boxes = await detectBoxes(
        output.data,
        output.dims[3],
        output.dims[2],
        width,
        height
      );
      const blocks: OcrBlock[] = [];
      for (const box of boxes) {
        check();
        const crop = await cropTextBox(decoded.data, width, height, box);
        let line = sharp(crop.pixels, {
          raw: { width: crop.width, height: crop.height, channels: 3 },
        });
        const tall = crop.height / crop.width >= 1.5;
        if (tall) line = line.rotate(270);
        const lineWidth = Math.min(
          4096,
          Math.max(
            8,
            Math.ceil(
              48 * (tall ? crop.height / crop.width : crop.width / crop.height)
            )
          )
        );
        const pixels = await line
          .resize(lineWidth, 48, { fit: 'fill', kernel: 'linear' })
          .raw()
          .toBuffer();
        const recognized = await recognizer.run({
          [recognizer.inputNames[0]]: new Tensor(
            'float32',
            toChw(pixels, lineWidth, 48, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]),
            [1, 3, 48, lineWidth]
          ),
        });
        const row = recognized[recognizer.outputNames[0]];
        if (!(row.data instanceof Float32Array))
          throw new Error('ocr_output_invalid');
        const result = decodeCtc(row.data, row.dims, dictionary);
        if (result.text && result.confidence >= 0.5) {
          const { points: _, ...boundingBox } = box;
          blocks.push({ ...result, boundingBox });
        }
      }
      check();
      return {
        text: blocks.map(b => b.text).join('\n'),
        blocks,
        source: input.source,
      };
    },
  };
};
