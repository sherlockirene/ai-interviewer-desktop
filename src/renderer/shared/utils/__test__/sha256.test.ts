import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256 } from '../sha256';

describe('sha256', () => {
  const originalCrypto = globalThis.crypto;

  afterEach(() => {
    vi.stubGlobal('crypto', originalCrypto);
  });

  it('在不支持 Web Crypto 的 HTTP 来源仍返回标准 SHA-256 摘要', async () => {
    vi.stubGlobal('crypto', undefined);

    await expect(sha256('')).resolves.toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    await expect(sha256('abc')).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    await expect(sha256('a'.repeat(56))).resolves.toBe(
      'b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a'
    );
    await expect(sha256('你好，世界')).resolves.toBe(
      '46932f1e6ea5216e77f58b1908d72ec9322ed129318c6d4bd4450b5eaab9d7e7'
    );
  });
});
