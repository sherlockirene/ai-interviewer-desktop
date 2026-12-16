import { InputSanitizer } from './InputSanitizer';
import { StructureFlattener } from './StructureFlattener';
import { SchemaValidator } from './SchemaValidator';
import type { ParserConfig, ParseResult } from './types';

export class RobustJsonParser {
  private sanitizer = new InputSanitizer();
  private flattener = new StructureFlattener();
  private validator = new SchemaValidator();

  parse(input: unknown, config: ParserConfig): ParseResult {
    try {
      // Step 1: Sanitize
      const sanitized = this.sanitizer.sanitize(input, config.sanitize);

      // Step 2: Flatten
      const flattened = this.flattener.flatten(sanitized.data, config.flatten);

      // Step 3: Validate
      const validated = this.validator.validate(flattened.data, config.validation);

      return {
        success: true,
        data: validated.data,
        warnings: [...sanitized.warnings, ...flattened.warnings, ...validated.warnings],
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        partialData: this.extractPartialData(input),
      };
    }
  }

  private extractPartialData(input: unknown): Record<string, unknown> | null {
    try {
      if (typeof input === 'string') {
        return JSON.parse(input) as Record<string, unknown>;
      }
      if (typeof input === 'object' && input !== null) {
        return input as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }
}
