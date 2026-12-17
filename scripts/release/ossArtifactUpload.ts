// Uploads large release assets in bounded multipart requests to OSS.

export const OSS_MULTIPART_THRESHOLD_BYTES = 100 * 1024 * 1024;
export const OSS_MULTIPART_PART_SIZE_BYTES = 16 * 1024 * 1024;
export const OSS_MULTIPART_PARALLEL = 3;

interface OssArtifactClient {
  put: (
    key: string,
    filePath: string,
    options: { meta: Record<string, string> }
  ) => Promise<unknown>;
  multipartUpload: (
    key: string,
    filePath: string,
    options: {
      parallel: number;
      partSize: number;
      meta: Record<string, string>;
    }
  ) => Promise<unknown>;
}

/** Uses multipart requests for large files and preserves the verified digest. */
export const uploadOssArtifact = async (
  client: OssArtifactClient,
  key: string,
  filePath: string,
  sizeBytes: number,
  sha256: string
): Promise<void> => {
  if (sizeBytes >= OSS_MULTIPART_THRESHOLD_BYTES) {
    await client.multipartUpload(key, filePath, {
      parallel: OSS_MULTIPART_PARALLEL,
      partSize: OSS_MULTIPART_PART_SIZE_BYTES,
      meta: { sha256 },
    });
    return;
  }
  await client.put(key, filePath, { meta: { sha256 } });
};
