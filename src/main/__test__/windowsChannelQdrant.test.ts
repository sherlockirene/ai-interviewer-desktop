// Windows 正式与测试包的内嵌数据库仅监听本机，不能继承外部存储或服务环境。
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildQdrantEnv } from '../qdrant/qdrantProcess';

const load = () => import('../windowsChannelQdrant');

describe('Windows bundled Qdrant channel configuration', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('isolates the formal service on loopback without overriding the profile directory', async () => {
    const { resolveWindowsChannelQdrantConfig } = await load();
    const config = resolveWindowsChannelQdrantConfig('windows-release', '/resources');
    expect(config).toEqual({url:'http://127.0.0.1:6333',grpcPort:6334,exclusive:true,binaryPath:join('/resources','qdrant','qdrant.exe')});
    vi.stubEnv('QDRANT__SERVICE__HOST','0.0.0.0');
    vi.stubEnv('QDRANT__SERVICE__HTTP_PORT','16333');
    vi.stubEnv('QDRANT__STORAGE__STORAGE_PATH','/foreign/data');
    const env = buildQdrantEnv({...config!,dataDir:'/formal/data',startupTimeoutMs:1000,healthCheckIntervalMs:10});
    expect(env).toMatchObject({QDRANT__SERVICE__HOST:'127.0.0.1',QDRANT__SERVICE__HTTP_PORT:'6333',QDRANT__SERVICE__GRPC_PORT:'6334',QDRANT__STORAGE__STORAGE_PATH:'/formal/data',QDRANT__CLUSTER__ENABLED:'false'});
  });

  it('keeps the separate test ports and leaves regular/Mac builds unchanged', async () => {
    const { resolveWindowsChannelQdrantConfig } = await load();
    expect(resolveWindowsChannelQdrantConfig('windows-test','/resources')).toMatchObject({url:'http://127.0.0.1:16333',grpcPort:16334,exclusive:true});
    expect(resolveWindowsChannelQdrantConfig(null,'/resources')).toBeUndefined();
  });

  it('wires both Windows identities into the real service manager', () => {
    const source=readFileSync(new URL('../index.ts',import.meta.url),'utf8');
    expect(source.replace(/\s+/g, ' ')).toContain("windowsTestMetadata ? 'windows-test' : windowsReleaseMetadata ? 'windows-release' : null");
    expect(source.replace(/\s+/g, ' ')).toContain(
      "config: process.env.INTERVIEWER_DEV_LOCAL_QDRANT === '1' ? { exclusive: true, grpcPort: 16344 } : resolveWindowsChannelQdrantConfig("
    );
  });
});
