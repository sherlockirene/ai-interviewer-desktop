// 中文：共享同一服务和凭据的并发目录探测，不缓存凭据明文或目录。
type CatalogResult = { ok: boolean; models?: string[]; error?: { reason?: string } } | null;
const pendingCatalogs = new Map<string, Promise<CatalogResult>>();
/** 检查目标模型是否在共享的服务目录中，不生成模型输出。 */
export async function probeOllamaEmbedding(
  target: {
    model: string;
    baseUrl: string;
    credentialId: string;
    secretsProfileId: string;
    normalizeOllamaTags?: boolean;
    providerId?: string;
  },
  deps: {
    credential: () => Promise<{ apiKey: string; baseUrl: string } | null>;
    list: (config: {
      apiKey: string;
      baseUrl: string;
      model: string;
    }) => Promise<Exclude<CatalogResult, null>>;
  }
): Promise<'ok' | 'service_unavailable' | 'model_missing' | 'unknown'> {
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const key = JSON.stringify([
      target.providerId ?? 'ollama',
      target.baseUrl,
      target.secretsProfileId,
      target.credentialId,
    ]);
    let operation = pendingCatalogs.get(key);
    if (!operation) {
      operation = (async () => {
        const credential = await deps.credential();
        if (expired || !credential) return null;
        return deps.list({
          apiKey: credential.apiKey,
          baseUrl: credential.baseUrl || target.baseUrl,
          model: target.model,
        });
      })();
      pendingCatalogs.set(key, operation);
      const pending = operation;
      void pending
        .finally(() => {
          if (pendingCatalogs.get(key) === pending) pendingCatalogs.delete(key);
        })
        .catch(() => undefined);
    }
    const selectedOperation = operation;
    const result = await Promise.race([
      operation,
      new Promise<null>(resolve => {
        timer = setTimeout(() => {
          expired = true;
          if (pendingCatalogs.get(key) === selectedOperation)
            pendingCatalogs.delete(key);
          resolve(null);
        }, 5000);
      }),
    ]);
    if (!result) return 'unknown';
    if (!result.ok)
      return result.error?.reason === 'rate_limited' ? 'unknown' : 'service_unavailable';
    if (!result.models) return 'unknown';
    // 中文：Ollama 无标签时等价于 latest，仓库地址中的端口不属于模型标签。
    const normalize = (model: string) =>
      model.lastIndexOf(':') > model.lastIndexOf('/')
        ? model
        : `${model}:latest`;
    return result.models.some(model =>
      target.normalizeOllamaTags === false
        ? model === target.model
        : normalize(model) === normalize(target.model)
    )
      ? ('ok' as const)
      : ('model_missing' as const);
  } catch {
    return 'service_unavailable';
  } finally {
    if (timer) clearTimeout(timer);
  }
}
