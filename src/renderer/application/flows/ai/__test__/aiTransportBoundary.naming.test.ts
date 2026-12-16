import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as aiTransport from '../aiTaskTransport';

const flowRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('AI 传输边界命名', () => {
  it('只暴露等待和流式两个语义明确的传输入口', () => {
    expect(aiTransport.executeAiTransportWait).toEqual(expect.any(Function));
    expect(aiTransport.startAiTransportStream).toEqual(expect.any(Function));
  });

  it('删除旧的通用请求兼容桥文件', () => {
    expect(existsSync(resolve(flowRoot, 'executeTimedAiTask.ts'))).toBe(false);
    expect(existsSync(resolve(flowRoot, 'requestAiTask.ts'))).toBe(false);
  });
});
