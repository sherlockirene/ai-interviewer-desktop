export interface ProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  model: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  models?: string[];
}

export abstract class BaseProviderValidator {
  abstract getDefaultModels(): string[];
  abstract fetchModels(config: ProviderConfig): Promise<string[]>;

  async validate(config: ProviderConfig): Promise<ValidationResult> {
    if (!config.model) {
      return { valid: false, error: 'Model is required' };
    }

    if (!this.validateApiKey(config.apiKey)) {
      return { valid: false, error: 'Invalid API key' };
    }

    if (!this.validateBaseUrl(config.baseUrl)) {
      return { valid: false, error: 'Invalid base URL' };
    }

    const customResult = await this.customValidation(config);
    if (!customResult.valid) {
      return customResult;
    }

    try {
      const models = await this.fetchModels(config);
      return { valid: true, models };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'Validation failed'
      };
    }
  }

  protected async customValidation(
    _config: ProviderConfig
  ): Promise<ValidationResult> {
    return { valid: true };
  }

  protected validateApiKey(key?: string): boolean {
    return !!key && key.length > 0;
  }

  protected validateBaseUrl(url?: string): boolean {
    if (!url) return true;
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }
}
