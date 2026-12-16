// 中文：将已校验的演示资源写入 OSS，并保留安全的缺失对象语义。
import type {
  MarketingRemoteObject,
  MarketingStageStorage,
  MarketingUploadOptions,
} from './marketingStagePublisher';

export interface MarketingOssClient {
  head: (key: string) => Promise<{ meta?: Record<string, string> | null }>;
  put: (
    key: string,
    value: string | Buffer,
    options: {
      meta: Record<string, string>;
      headers: Record<string, string>;
    }
  ) => Promise<unknown>;
}

/** 中文：只把不存在的 OSS 对象映射为 null，其余读取失败终止发布。 */
function isMissingObject(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as {
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
  };
  return (
    value.code === 'NoSuchKey' ||
    value.status === 404 ||
    value.statusCode === 404
  );
}

/** 中文：将通用发布存储调用适配到 OSS 的对象与缓存头格式。 */
export function createMarketingStageOssStorage(
  client: MarketingOssClient
): MarketingStageStorage {
  const optionsFor = (options: MarketingUploadOptions) => ({
    meta: { sha256: options.sha256 },
    headers: {
      'x-oss-object-acl': 'public-read',
      'Cache-Control': options.cacheControl,
      'Content-Type': options.contentType,
      ...(options.contentSecurityPolicy
        ? {
            'Content-Security-Policy': options.contentSecurityPolicy,
            'X-Content-Type-Options': 'nosniff',
          }
        : {}),
    },
  });

  return {
    head: async (key): Promise<MarketingRemoteObject | null> => {
      try {
        const object = await client.head(key);
        return { sha256: object.meta?.sha256 };
      } catch (error) {
        if (isMissingObject(error)) return null;
        throw new Error('marketing_oss_read_failed');
      }
    },
    putFile: async (key, path, options) => {
      const putOptions = optionsFor(options);
      await client.put(key, path, {
        ...putOptions,
        headers: {
          ...putOptions.headers,
          'x-oss-forbid-overwrite': 'true',
        },
      });
    },
    putText: async (key, value, options) => {
      await client.put(key, Buffer.from(value, 'utf8'), optionsFor(options));
    },
  };
}
