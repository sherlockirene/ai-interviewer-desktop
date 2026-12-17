import { describe, expect, it, vi } from 'vitest';

const load = async () => {
  const module = await import('../ossArtifactUpload').catch(() => null);
  expect(module?.uploadOssArtifact).toBeTypeOf('function');
  if (!module) throw new Error('oss_artifact_uploader_missing');
  return module;
};

describe('OSS artifact uploader', () => {
  it('uses a regular PUT for files smaller than 100 MiB', async () => {
    const { uploadOssArtifact, OSS_MULTIPART_THRESHOLD_BYTES } = await load();
    const client = {
      put: vi.fn().mockResolvedValue({}),
      multipartUpload: vi.fn().mockResolvedValue({}),
    };

    await uploadOssArtifact(
      client,
      'releases/test.zip.blockmap',
      '/tmp/test.zip.blockmap',
      OSS_MULTIPART_THRESHOLD_BYTES - 1,
      'a'.repeat(64)
    );

    expect(client.put).toHaveBeenCalledWith(
      'releases/test.zip.blockmap',
      '/tmp/test.zip.blockmap',
      { meta: { sha256: 'a'.repeat(64) } }
    );
    expect(client.multipartUpload).not.toHaveBeenCalled();
  });

  it('multipart uploads large files with parallel parts and SHA-256 metadata', async () => {
    const { uploadOssArtifact, OSS_MULTIPART_THRESHOLD_BYTES } = await load();
    const client = {
      put: vi.fn().mockResolvedValue({}),
      multipartUpload: vi.fn().mockResolvedValue({}),
    };
    const sha256 = 'b'.repeat(64);

    await uploadOssArtifact(
      client,
      'releases/windows/installer.exe',
      '/tmp/installer.exe',
      OSS_MULTIPART_THRESHOLD_BYTES,
      sha256
    );

    expect(client.put).not.toHaveBeenCalled();
    expect(client.multipartUpload).toHaveBeenCalledWith(
      'releases/windows/installer.exe',
      '/tmp/installer.exe',
      {
        parallel: 3,
        partSize: 16 * 1024 * 1024,
        meta: { sha256 },
      }
    );
  });
});
