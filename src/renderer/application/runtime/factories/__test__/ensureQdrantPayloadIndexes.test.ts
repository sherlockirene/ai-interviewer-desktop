/** 中文：验证 Qdrant 知识资料过滤字段的 payload 索引请求契约。 */
import { describe, expect, it, vi } from 'vitest';

import { ensureQdrantPayloadIndexes } from '../ensureQdrantPayloadIndexes';

describe('ensureQdrantPayloadIndexes', () => {
  it('为知识库和资料版本字段依次创建 keyword 索引', async () => {
    const requests: Array<{ url: string; body: unknown }> = [];
    const methods: Array<string | undefined> = [];
    const request: typeof fetch = vi.fn(async (input, init) => {
      requests.push({
        url: String(input),
        body: JSON.parse(String(init?.body)),
      });
      methods.push(init?.method);
      return new Response(JSON.stringify({ result: { status: 'completed' } }), {
        status: 200,
      });
    });

    await ensureQdrantPayloadIndexes(
      'http://127.0.0.1:6333',
      'test-collection',
      request
    );

    expect(requests).toEqual([
      {
        url: 'http://127.0.0.1:6333/collections/test-collection/index?wait=true',
        body: {
          field_name: 'metadata.knowledgeBaseId',
          field_schema: 'keyword',
        },
      },
      {
        url: 'http://127.0.0.1:6333/collections/test-collection/index?wait=true',
        body: {
          field_name: 'metadata.documentVersion',
          field_schema: 'keyword',
        },
      },
    ]);
    expect(methods).toEqual(['PUT', 'PUT']);
  });

  it('索引请求失败时返回不含响应正文的明确错误', async () => {
    const request: typeof fetch = vi.fn(async () =>
      new Response('private server detail', { status: 503 })
    );

    await expect(
      ensureQdrantPayloadIndexes(
        'http://127.0.0.1:6333',
        'test-collection',
        request
      )
    ).rejects.toThrow(
      'qdrant_payload_index_failed:metadata.knowledgeBaseId:503'
    );
  });
});
