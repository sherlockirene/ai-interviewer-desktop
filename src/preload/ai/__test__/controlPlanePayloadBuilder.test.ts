import { describe, expect, it } from 'vitest';
import {
  buildEgressReportPayload,
  buildReservePayload,
  buildUsageSettlePayload,
} from '../controlPlane/controlPlanePayloadBuilder';

describe('controlPlanePayloadBuilder', () => {
  it('builds reserve payload with usage unit fields', () => {
    expect(
      buildReservePayload({
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
        usage: { unit: 'call', quantity: 1 },
        expiresInSeconds: 300,
      })
    ).toMatchObject({
      providerType: 'STT',
      providerId: 'real-tencent-asr',
      operation: 'onesentence',
      usageUnit: 'call',
      expiresInSeconds: 300,
    });
  });

  it('builds reserve payload with image estimate for future server OCR', () => {
    const payload = buildReservePayload({
      providerType: 'OCR',
      providerId: 'server-ocr',
      operation: 'recognize_text',
      estimatedImageInputTokens: 120,
      estimatedOutputTokens: 0,
      expiresInSeconds: 300,
    });

    expect(payload).toMatchObject({
      providerType: 'OCR',
      providerId: 'server-ocr',
      operation: 'recognize_text',
      estimatedImageInputTokens: 120,
      estimatedOutputTokens: 0,
      expiresInSeconds: 300,
    });
    expect(JSON.stringify(payload)).not.toContain('imageBytes');
    expect(JSON.stringify(payload)).not.toContain('screenshot');
  });

  it('builds egress report payload with normalized usage shape', () => {
    expect(
      buildEgressReportPayload({
        usageIntentId: 'intent-1',
        egressTicket: 'ticket-1',
        providerType: 'STT',
        providerId: 'real-tencent-asr',
        operation: 'onesentence',
        requestDigest: 'digest-1',
        providerRequestId: 'provider-1',
        finishReason: 'success',
        clientTraceId: 'trace-1',
        evidenceLevel: 'strong',
      })
    ).toMatchObject({
      usageIntentId: 'intent-1',
      egressTicket: 'ticket-1',
      providerType: 'STT',
      providerId: 'real-tencent-asr',
      operation: 'onesentence',
      requestDigest: 'digest-1',
      finishReason: 'success',
      clientTraceId: 'trace-1',
      evidenceLevel: 'strong',
    });
  });

  it('builds egress and settle payloads with evidence source fields', () => {
    expect(
      buildEgressReportPayload({
        usageIntentId: 'intent-source',
        egressTicket: 'ticket-source',
        providerType: 'LLM',
        providerId: 'aliyun',
        operation: 'generate_answer',
        requestDigest: 'digest-source',
        providerRequestId: 'req-native',
        providerRequestIdSource: 'provider_native',
        finishReason: 'success',
        clientTraceId: 'trace-source',
        evidenceLevel: 'strong',
        usageSource: 'provider_response',
      })
    ).toMatchObject({
      providerRequestIdSource: 'provider_native',
      usageSource: 'provider_response',
    });

    expect(
      buildUsageSettlePayload({
        usageIntentId: 'intent-source',
        provider: 'aliyun',
        mode: 'direct',
        providerRequestId: 'client-egress-trace-source',
        providerRequestIdSource: 'client_generated',
        finishReason: 'success',
        clientTraceId: 'trace-source',
        evidenceLevel: 'weak',
        usageSource: 'client_telemetry',
      })
    ).toMatchObject({
      providerRequestIdSource: 'client_generated',
      usageSource: 'client_telemetry',
    });
  });

  it('omits usage quantities from settle payload because backend settles from report', () => {
    const payload = buildUsageSettlePayload({
      usageIntentId: 'intent-2',
      provider: 'aliyun',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-2',
      evidenceLevel: 'strong',
      usage: {
        unit: 'token',
        inputQuantity: 7,
        outputQuantity: 3,
      },
    });
    expect(payload).toMatchObject({
      usageIntentId: 'intent-2',
      provider: 'aliyun',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-2',
      evidenceLevel: 'strong',
    });
    expect(payload).not.toHaveProperty('usageUnit');
    expect(payload).not.toHaveProperty('usageInputQuantity');
    expect(payload).not.toHaveProperty('usageOutputQuantity');
    expect(payload).not.toHaveProperty('usageQuantity');
  });

  it('builds settle payload with modal-specific token fields for multimodal billing', () => {
    const payload = buildUsageSettlePayload({
      usageIntentId: 'intent-3',
      provider: 'dashscope',
      mode: 'multimodal_direct',
      finishReason: 'success',
      clientTraceId: 'trace-3',
      evidenceLevel: 'strong',
      usage: {
        unit: 'token',
        inputQuantity: 1000,
        outputQuantity: 200,
        textInputTokens: 200,
        imageInputTokens: 800,
        audioInputTokens: 0,
        videoInputTokens: 0,
        cachedInputTokens: 0,
      },
    });
    expect(payload).toMatchObject({
      usageIntentId: 'intent-3',
      provider: 'dashscope',
      mode: 'multimodal_direct',
      finishReason: 'success',
      clientTraceId: 'trace-3',
      evidenceLevel: 'strong',
    });
    expect(payload).not.toHaveProperty('usageUnit');
    expect(payload).not.toHaveProperty('usageInputQuantity');
    expect(payload).not.toHaveProperty('usageOutputQuantity');
    expect(payload).not.toHaveProperty('usageTextInputTokens');
    expect(payload).not.toHaveProperty('usageImageInputTokens');
    expect(payload).not.toHaveProperty('usageAudioInputTokens');
    expect(payload).not.toHaveProperty('usageVideoInputTokens');
    expect(payload).not.toHaveProperty('usageCachedInputTokens');
    expect(payload).not.toHaveProperty('usageQuantity');
  });
});
