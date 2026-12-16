import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runRawTextStream } from '../rawTextStreamRunner';

const createControlledTextStream = () => {
  /** 中文：供测试按时间推进 Provider 原始响应的流控制器。 */
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(nextController) {
      controller = nextController;
    },
  });
  const encoder = new TextEncoder();

  return {
    body,
    push(line: string) {
      controller?.enqueue(encoder.encode(`${line}\n`));
    },
    close() {
      controller?.close();
    },
  };
};

const flushMicrotasks = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('runRawTextStream', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(110)
      .mockReturnValue(210);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('只传输原始增量，不读取页面节流设置', async () => {
    const stream = createControlledTextStream();
    const deltas: string[] = [];
    const runPromise = runRawTextStream({
      body: stream.body,
      onDelta: delta => deltas.push(delta.text),
      parseLine: line => ({ chunkText: line }),
    });

    stream.push('A');
    await flushMicrotasks();
    expect(deltas).toEqual(['A']);

    stream.push('B');
    await flushMicrotasks();
    expect(deltas).toEqual(['A', 'B']);

    stream.close();
    await runPromise;
  });

  it('不会把空结束帧重复转发为上一段 reasoning 增量', async () => {
    const stream = createControlledTextStream();
    const deltas: Array<{ text: string; reasoning?: string }> = [];
    const runPromise = runRawTextStream({
      body: stream.body,
      onDelta: delta => deltas.push(delta),
      parseLine: line =>
        line === 'content'
          ? { chunkText: '答案', reasoning: '正在思考' }
          : { chunkText: '', completion: { state: 'completed' } },
    });

    stream.push('content');
    stream.push('done');
    stream.close();
    await runPromise;

    expect(deltas).toEqual([{ text: '答案', reasoning: '正在思考' }]);
  });

  it('空正文且没有新 reasoning 的完成帧不会产生原始增量', async () => {
    const stream = createControlledTextStream();
    const deltas: Array<{ text: string; reasoning?: string }> = [];
    const runPromise = runRawTextStream({
      body: stream.body,
      onDelta: delta => deltas.push(delta),
      parseLine: line =>
        line === 'content'
          ? { chunkText: '答案', reasoning: '思考完成' }
          : { chunkText: '', completion: { state: 'completed' } },
    });

    stream.push('content');
    stream.push('done');
    stream.close();
    await runPromise;

    expect(deltas.every(delta => delta.text.length > 0 || delta.reasoning === undefined)).toBe(true);
  });
});
