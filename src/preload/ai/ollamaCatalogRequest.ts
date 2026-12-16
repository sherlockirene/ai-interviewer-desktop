// 中文：合并并发 Ollama 目录请求，各调用方取消互不干扰，不持久化密钥。
type CatalogPage = { ok: boolean; status: number; payload?: unknown };
type SharedRequest = {
  controller: AbortController;
  task: Promise<CatalogPage>;
  consumers: number;
};
const pending = new Map<string, SharedRequest>();

/** 同地址及凭据的并发 tags 请求共享网络调用；全部调用方退出后才中止。 */
export async function fetchOllamaCatalogPage(
  url: string,
  headers: Record<string, string> | undefined,
  signal?: AbortSignal
): Promise<CatalogPage> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const digest = globalThis.crypto?.subtle;
  if (!digest) {
    const response = await fetch(url, { method: 'GET', headers, signal });
    return {
      ok: response.ok,
      status: response.status,
      ...(response.ok ? { payload: await response.json() } : {}),
    };
  }
  const identity = JSON.stringify([
    url,
    Object.entries(headers ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  ]);
  const fingerprint = await digest.digest(
    'SHA-256',
    new TextEncoder().encode(identity)
  );
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const key = Array.from(new Uint8Array(fingerprint), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  let entry = pending.get(key);
  if (!entry) {
    const controller = new AbortController();
    const task = (async () => {
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      return {
        ok: response.ok,
        status: response.status,
        ...(response.ok ? { payload: await response.json() } : {}),
      };
    })();
    entry = { controller, task, consumers: 0 };
    pending.set(key, entry);
    const current = entry;
    void task
      .finally(() => {
        if (pending.get(key) === current) pending.delete(key);
      })
      .catch(() => undefined);
  }
  const current = entry;
  current.consumers++;
  let abort: (() => void) | undefined;
  try {
    if (!signal) return await current.task;
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(new DOMException('Aborted', 'AbortError'));
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
    });
    return await Promise.race([current.task, cancelled]);
  } finally {
    if (signal && abort) signal.removeEventListener('abort', abort);
    current.consumers--;
    if (current.consumers === 0 && pending.get(key) === current) {
      pending.delete(key);
      current.controller.abort();
    }
  }
}
