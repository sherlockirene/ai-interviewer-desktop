import type { ValidationConfig, ValidatedResult, FieldType, } from './types';

export class SchemaValidator {
  validate(input: Record<string, unknown>, config: ValidationConfig): ValidatedResult {
    const warnings: string[] = [];
    const result: Record<string, unknown> = {};

    for (const [fieldName, rule] of Object.entries(config.rules)) {
      const value = input[fieldName];

      if (value === undefined || value === null) {
        if (rule.required) {
          if (config.strictMode) {
            throw new Error(`Required field "${fieldName}" is missing`);
          }
          result[fieldName] = rule.default;
          warnings.push(`Required field "${fieldName}" was missing, using default`);
        } else {
          result[fieldName] = rule.default;
          if (!Object.hasOwn(input, fieldName)) {
            warnings.push(`Field "${fieldName}" was missing, using default`);
          }
        }
      } else {
        const validatedValue = this.validateAndConvert(value, rule.type, fieldName, config.strictMode, warnings);
        result[fieldName] = validatedValue;
      }
    }

    // Include extra fields not in schema
    for (const [key, value] of Object.entries(input)) {
      if (!(key in config.rules)) {
        result[key] = value;
      }
    }

    return { data: result, warnings };
  }

  private validateAndConvert(
    value: unknown,
    expectedType: FieldType,
    fieldName: string,
    strictMode: boolean,
    warnings: string[]
  ): unknown {
    const actualType = this.getFieldType(value);

    if (actualType === expectedType) {
      return value;
    }

    // Try conversion in non-strict mode
    if (!strictMode) {
      const converted = this.tryConvert(value, expectedType);
      if (converted !== undefined) {
        warnings.push(`Field "${fieldName}" converted from ${actualType} to ${expectedType}`);
        return converted;
      }
    }

    if (strictMode) {
      throw new Error(`Field "${fieldName}" expected ${expectedType} but got ${actualType}`);
    }
    warnings.push(`Field "${fieldName}" type mismatch: expected ${expectedType}, got ${actualType}`);
    return value;
  }

  private getFieldType(value: unknown): FieldType | 'unknown' {
    if (typeof value === 'string') return 'string';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return 'object';
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return 'stringArray'; // Default to stringArray for empty
      const firstType = typeof value[0];
      if (firstType === 'object') return 'objectArray';
      return 'stringArray';
    }
    return 'unknown';
  }

  private tryConvert(value: unknown, targetType: FieldType): unknown | undefined {
    switch (targetType) {
      case 'string':
        if (typeof value === 'number' || typeof value === 'boolean') {
          return String(value);
        }
        break;
      case 'number':
        if (typeof value === 'string') {
          const parsed = Number.parseFloat(value);
          if (!Number.isNaN(parsed)) return parsed;
        }
        if (typeof value === 'boolean') {
          return value ? 1 : 0;
        }
        break;
      case 'boolean':
        if (typeof value === 'string') {
          if (value.toLowerCase() === 'true') return true;
          if (value.toLowerCase() === 'false') return false;
        }
        if (typeof value === 'number') {
          return value !== 0;
        }
        break;
      case 'stringArray':
        if (typeof value === 'string') {
          return this.splitStructuredText(value);
        }
        if (Array.isArray(value)) {
          if (
            value.every(
              item =>
                typeof item === 'string' ||
                typeof item === 'number' ||
                typeof item === 'boolean'
            )
          ) {
            return value.map(item => String(item));
          }
        }
        break;
      case 'object':
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          return value;
        }
        break;
      case 'objectArray':
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          return [value];
        }
        break;
    }
    return undefined;
  }

  private splitStructuredText(value: string): string[] {
    return value
      .split(/\n+/)
      .map(item =>
        item
          .replace(/^\s*(?:[-*]|\d+[.、)]|[一二三四五六七八九十]+[、.])\s*/, '')
          .trim()
      )
      .filter(item => item.length > 0);
  }
}
