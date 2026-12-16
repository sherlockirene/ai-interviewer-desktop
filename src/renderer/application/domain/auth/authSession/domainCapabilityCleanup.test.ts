import { describe, expect, it } from 'vitest';

import { computeDomainCleanup, type DomainCleanupConfig } from './domainCapabilityCleanup';

describe('computeDomainCleanup', () => {
  // ========== AI Domain Tests ==========

  it('removes AI provider when source is server without BYOK validation', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: null },
      modelByProvider: {},
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
    expect(result.selectionSource).toBe(null);
  });

  it('removes AI provider when source is server even with BYOK validation and model', () => {
    // For regular domains (AI/Embedding), server-source providers are removed completely
    // regardless of BYOK validation state. The caller uses shouldKeepSelectedProviderVisible
    // to optionally add the selected provider back.
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['openai', 'aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { openai: 'byok', aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: 1_700_000_000_000 },
      modelByProvider: { aliyun: 'qwen-plus' },
    };

    const result = computeDomainCleanup(config);

    // aliyun (server source) should be removed even with BYOK validation
    expect(result.nextProviders).not.toContain('aliyun');
    // openai (byok source) should be kept
    expect(result.nextProviders).toContain('openai');
    // Selection should be cleared since provider was removed
    expect(result.shouldKeepSelection).toBe(false);
    expect(result.selectionSource).toBe(null);
  });

  it('keeps AI provider when source is byok', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['openai', 'aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { openai: 'byok', aliyun: 'byok' },
      selectedProvider: 'openai',
      lastValidatedAt: { openai: 1_700_000_000_000 },
      modelByProvider: { openai: 'gpt-4' },
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toContain('openai');
    expect(result.shouldKeepSelection).toBe(true);
    expect(result.selectionSource).toBe('byok');
  });

  it('clears AI selection when server source provider has no BYOK validation', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: null },
      modelByProvider: { aliyun: 'qwen-plus' },
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });

  it('keeps AI provider with validation but no model', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: 1_700_000_000_000 },
      modelByProvider: {}, // No model
    };

    const result = computeDomainCleanup(config);

    // Without model, BYOK is not valid
    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });

  // ========== Embedding Domain Tests ==========

  it('removes embedding provider when source is server without BYOK validation', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'embedding',
      availableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: null },
      modelByProvider: {},
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });

  it('removes embedding provider when source is server even with BYOK validation and model', () => {
    // For regular domains (AI/Embedding), server-source providers are removed completely
    // regardless of BYOK validation state. The caller uses shouldKeepSelectedProviderVisible
    // to optionally add the selected provider back.
    const config: DomainCleanupConfig<string> = {
      domain: 'embedding',
      availableProviders: ['ollama', 'aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { ollama: 'byok', aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: 1_700_000_000_000 },
      modelByProvider: { aliyun: 'text-embedding-v4' },
    };

    const result = computeDomainCleanup(config);

    // aliyun (server source) should be removed even with BYOK validation
    expect(result.nextProviders).not.toContain('aliyun');
    // ollama (byok source) should be kept
    expect(result.nextProviders).toContain('ollama');
    // Selection should be cleared since provider was removed
    expect(result.shouldKeepSelection).toBe(false);
    expect(result.selectionSource).toBe(null);
  });

  // ========== STT Domain Tests ==========

  it('removes STT provider when source is server without BYOK credentials', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'stt',
      availableProviders: ['tencent-asr'],
      serverManagedProviders: ['tencent-asr'],
      sourceByProvider: { 'tencent-asr': 'server' },
      selectedProvider: 'tencent-asr',
      lastValidatedAt: { 'tencent-asr': null },
      hasByokCredentials: () => false,
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });

  it('keeps STT provider visible but not selected when source is server with BYOK credentials', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'stt',
      availableProviders: ['macos', 'tencent-asr'],
      serverManagedProviders: ['tencent-asr'],
      sourceByProvider: { 'tencent-asr': 'server' },
      selectedProvider: 'tencent-asr',
      lastValidatedAt: { 'tencent-asr': 1_700_000_000_000 },
      hasByokCredentials: () => true,
    };

    const result = computeDomainCleanup(config);

    // tencent-asr should remain visible (has BYOK credentials)
    expect(result.nextProviders).toContain('tencent-asr');
    // But selection should NOT be kept (server-source dual-capability provider)
    // User should explicitly choose to use BYOK capability
    expect(result.shouldKeepSelection).toBe(false);
    expect(result.selectionSource).toBe(null);
  });

  it('keeps STT provider when source is byok with valid credentials', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'stt',
      availableProviders: ['tencent-asr'],
      serverManagedProviders: [],
      sourceByProvider: { 'tencent-asr': 'byok' },
      selectedProvider: 'tencent-asr',
      lastValidatedAt: { 'tencent-asr': 1_700_000_000_000 },
      hasByokCredentials: () => true,
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toContain('tencent-asr');
    expect(result.shouldKeepSelection).toBe(true);
    expect(result.selectionSource).toBe('byok');
  });

  it('keeps local STT provider when BYOK credentials are unavailable', () => {
    /** 中文：本地 STT 不依赖账户凭据，登出或 Server 清理不能删除它。 */
    const config: DomainCleanupConfig<string> = {
      domain: 'stt',
      availableProviders: ['macos'],
      serverManagedProviders: [],
      sourceByProvider: { macos: 'local' },
      selectedProvider: 'macos',
      lastValidatedAt: { macos: null },
      /** 中文：此回调只代表 BYOK 凭据，不应否定 local 来源。 */
      hasByokCredentials: () => false,
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual(['macos']);
    expect(result.shouldKeepSelection).toBe(true);
    expect(result.selectionSource).toBe('local');
  });

  it('clears STT selection when byok source but no credentials', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'stt',
      availableProviders: ['tencent-asr'],
      serverManagedProviders: [],
      sourceByProvider: { 'tencent-asr': 'byok' },
      selectedProvider: 'tencent-asr',
      lastValidatedAt: { 'tencent-asr': 1_700_000_000_000 },
      hasByokCredentials: () => false,
    };

    const result = computeDomainCleanup(config);

    // Without credentials, tencent-asr should not be kept
    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });

  // ========== Edge Cases ==========

  it('handles empty available providers', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: [],
      serverManagedProviders: [],
      sourceByProvider: {},
      selectedProvider: null,
      lastValidatedAt: {},
      modelByProvider: {},
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });

  it('handles null selected provider', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['openai'],
      serverManagedProviders: [],
      sourceByProvider: { openai: 'byok' },
      selectedProvider: null,
      lastValidatedAt: { openai: 1_700_000_000_000 },
      modelByProvider: { openai: 'gpt-4' },
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toContain('openai');
    expect(result.shouldKeepSelection).toBe(false);
  });

  it('handles selected provider not in next providers', () => {
    const config: DomainCleanupConfig<string> = {
      domain: 'ai',
      availableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      sourceByProvider: { aliyun: 'server' },
      selectedProvider: 'aliyun',
      lastValidatedAt: { aliyun: null },
      modelByProvider: {},
    };

    const result = computeDomainCleanup(config);

    expect(result.nextProviders).toEqual([]);
    expect(result.shouldKeepSelection).toBe(false);
  });
});
