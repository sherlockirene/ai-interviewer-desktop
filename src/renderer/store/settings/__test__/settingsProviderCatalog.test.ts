// Tests for provider catalog and state builders.
import { describe, expect, it } from 'vitest';
import { listProviderIdsByDomain } from 'shared/providers';

import {
  buildProviderCatalog,
  buildProviderStateFromCatalog,
  buildAiProviderRecord,
  ensureProviderState,
} from '../settingsProviderCatalog';

describe('settingsProviderCatalog', () => {
  describe('buildProviderCatalog', () => {
    it('returns catalog with all domains', () => {
      const catalog = buildProviderCatalog();

      expect(catalog.ai).toBeDefined();
      expect(catalog.ai.length).toBeGreaterThan(0);
      expect(catalog.embedding).toEqual(listProviderIdsByDomain('embedding'));
      expect(catalog.stt).toEqual(listProviderIdsByDomain('stt'));
      expect(catalog.ocr).toEqual(listProviderIdsByDomain('ocr'));
    });

    it('ai providers match manifest list', () => {
      const catalog = buildProviderCatalog();

      expect(catalog.ai).toEqual(listProviderIdsByDomain('ai'));
    });
  });

  describe('buildProviderStateFromCatalog', () => {
    it('builds state from catalog using value factory', () => {
      const catalog = buildProviderCatalog();
      const state = buildProviderStateFromCatalog(catalog, 'ai', id => `value:${id}`);

      expect(state.openai).toBe('value:openai');
      expect(state.claude).toBe('value:claude');
      expect(state.ollama).toBe('value:ollama');
      expect(state.volcengine).toBe('value:volcengine');
      expect(state.aliyun).toBe('value:aliyun');
    });

    it('builds records for both local OCR services', () => {
      const catalog = buildProviderCatalog();
      const state = buildProviderStateFromCatalog(catalog, 'ocr', () => 'value');

      expect(state).toEqual({ 'local-tesseract': 'value','local-ppocr':'value' });
    });
  });

  describe('buildAiProviderRecord', () => {
    it('builds AI provider record from catalog', () => {
      const record = buildAiProviderRecord(id => `selected:${id}`);

      expect(record.openai).toBe('selected:openai');
      expect(record.claude).toBe('selected:claude');
      expect(record.ollama).toBe('selected:ollama');
      expect(record.volcengine).toBe('selected:volcengine');
      expect(record.aliyun).toBe('selected:aliyun');
    });
  });

  describe('ensureProviderState', () => {
    it('fills missing keys with default values', () => {
      const providerIds = ['openai', 'claude', 'ollama'];
      const currentState = { openai: 100 };

      const result = ensureProviderState(
        currentState,
        providerIds,
        id => (id === 'openai' ? 0 : 999)
      );

      expect(result.openai).toBe(100); // preserved
      expect(result.claude).toBe(999); // filled
      expect(result.ollama).toBe(999); // filled
    });

    it('handles undefined current state', () => {
      const providerIds = ['openai', 'claude'];

      const result = ensureProviderState(
        undefined,
        providerIds,
        () => 'default'
      );

      expect(result).toEqual({
        openai: 'default',
        claude: 'default',
      });
    });

    it('handles empty provider list', () => {
      const result = ensureProviderState(
        { openai: 'value' },
        [],
        () => 'default'
      );

      expect(result).toEqual({});
    });
  });
});
