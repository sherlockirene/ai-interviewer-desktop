import { describe, it, expect } from 'vitest';
import { BaseProviderValidator, type ProviderConfig } from '../ProviderValidator';

class TestValidator extends BaseProviderValidator {
  getDefaultModels(): string[] {
    return ['model-1', 'model-2'];
  }

  async fetchModels(_config: ProviderConfig): Promise<string[]> {
    return ['model-1', 'model-2'];
  }
}

describe('BaseProviderValidator', () => {
  const validator = new TestValidator();

  it('returns error when model is empty', async () => {
    const result = await validator.validate({
      model: '',
      apiKey: 'test-key'
    });

    expect(result.valid).toBe(false);
    expect(result.error).toBe('Model is required');
  });

  it('returns error when apiKey is empty', async () => {
    const result = await validator.validate({
      model: 'model-1',
      apiKey: ''
    });

    expect(result.valid).toBe(false);
    expect(result.error).toBe('Invalid API key');
  });

  it('returns valid when config is correct', async () => {
    const result = await validator.validate({
      model: 'model-1',
      apiKey: 'test-key'
    });

    expect(result.valid).toBe(true);
    expect(result.models).toEqual(['model-1', 'model-2']);
  });
});
