import { describe, expect, it } from 'vitest';

import { createEmbeddingOperationDescriptor } from '../../ai/request/embedding/embeddingOperationDescriptor';
import {
  METERED_OPERATION_DOMAINS,
  createOcrMeteredOperationDescriptor,
} from '../metered/meteredOperationDescriptor';

describe('metered operation descriptor contract', () => {
  it('uses the Embedding capability type instead of the LLM type', () => {
    const descriptor = createEmbeddingOperationDescriptor({
      /** 中文：测试 Embedding 实际选择的 Provider。 */
      providerId: 'aliyun',
      /** 中文：测试 Embedding 实际使用的模型。 */
      model: 'text-embedding-v4',
      /** 中文：测试 Server 计费描述。 */
      isServerManaged: true,
      /** 中文：测试预留阶段的输入 token 估算。 */
      estimatedInputTokens: 12,
    });

    expect(descriptor).toMatchObject({
      domain: 'embedding',
      providerType: 'EMBEDDING',
      operation: 'generate_embedding',
    });
  });

  it('keeps metered capability domains in the shared lifecycle registry', () => {
    expect(METERED_OPERATION_DOMAINS).toEqual([
      'ai',
      'embedding',
      'stt',
      'ocr',
      'tts',
    ]);
  });

  it('defines future server OCR descriptors without raw image payloads', () => {
    const descriptor = createOcrMeteredOperationDescriptor({
      providerId: 'server-ocr',
      operation: 'recognize_text',
      model: 'ocr-v1',
      estimatedImageInputTokens: 120,
      requestDigest: 'digest-ocr-1',
      reserveExpiresInSeconds: 300,
    });

    expect(descriptor).toMatchObject({
      domain: 'ocr',
      providerType: 'OCR',
      providerId: 'server-ocr',
      operation: 'recognize_text',
      model: 'ocr-v1',
      mode: 'direct',
      isServerManaged: true,
      authorize: {
        requestDigest: 'digest-ocr-1',
      },
      reserve: {
        estimatedImageInputTokens: 120,
      },
    });
    expect(descriptor.reserve.estimatedInputTokens).toBeUndefined();
    expect(JSON.stringify(descriptor)).not.toContain('imageBytes');
    expect(JSON.stringify(descriptor)).not.toContain('screenshot');
  });
});
