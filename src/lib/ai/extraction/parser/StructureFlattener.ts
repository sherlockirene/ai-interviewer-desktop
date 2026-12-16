import type { FlattenConfig, FlattenedResult, NestedFieldMapping, FieldMapping } from './types';

export class StructureFlattener {
  flatten(input: Record<string, unknown>, config: FlattenConfig): FlattenedResult {
    const warnings: string[] = [];
    const result: Record<string, unknown> = {};

    this.flattenRecursive(input, config.mapping, result, '', config, warnings, 0);

    return { data: result, warnings };
  }

  private flattenRecursive(
    input: unknown,
    mapping: NestedFieldMapping,
    result: Record<string, unknown>,
    prefix: string,
    config: FlattenConfig,
    warnings: string[],
    depth: number
  ): void {
    if (depth > config.maxDepth) {
      warnings.push(`Max depth (${config.maxDepth}) exceeded at path: ${prefix || 'root'}`);
      return;
    }

    if (input === null || typeof input !== 'object') {
      return;
    }

    const obj = input as Record<string, unknown>;

    for (const [key, value] of Object.entries(obj)) {
      const currentPath = prefix ? `${prefix}.${key}` : key;

      // Check if this key has a mapping
      const fieldMapping = mapping[key];

      if (fieldMapping && typeof fieldMapping === 'object') {
        // This is a nested group with field mappings
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          const nestedObj = value as Record<string, unknown>;
          for (const [nestedKey, nestedValue] of Object.entries(nestedObj)) {
            const targetField = (fieldMapping as FieldMapping)[nestedKey];
            if (targetField) {
              this.setField(result, targetField, nestedValue, config.conflictResolution, warnings);
            }
          }
        }
      } else if (fieldMapping === 'flatten' || mapping._default === 'flatten') {
        // Recursively flatten if value is an object, otherwise set directly
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          this.flattenRecursive(value, mapping, result, currentPath, config, warnings, depth + 1);
        } else {
          this.setField(result, key, value, config.conflictResolution, warnings);
        }
      } else if (!fieldMapping) {
        // No mapping - check if it's an object that needs flattening
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          // Recurse into nested objects
          this.flattenRecursive(value, mapping, result, currentPath, config, warnings, depth + 1);
        } else {
          // Keep primitive values and arrays as-is
          this.setField(result, key, value, config.conflictResolution, warnings);
        }
      }
    }
  }

  private setField(
    result: Record<string, unknown>,
    key: string,
    value: unknown,
    conflictResolution: 'topPriority' | 'nestedPriority' | 'merge',
    warnings: string[]
  ): void {
    if (key in result) {
      if (conflictResolution === 'topPriority') {
        // Keep existing (top-level) value
        warnings.push(`Field "${key}" conflict resolved with topPriority strategy`);
        return;
      }
      if (conflictResolution === 'nestedPriority') {
        // Replace with nested value
        result[key] = value;
        warnings.push(`Field "${key}" conflict resolved with nestedPriority strategy`);
        return;
      }
      if (conflictResolution === 'merge') {
        // Merge into array
        const existing = result[key];
        if (Array.isArray(existing)) {
          existing.push(value);
        } else {
          result[key] = [existing, value];
        }
        warnings.push(`Field "${key}" conflict resolved with merge strategy`);
      }
      return;
    }
    result[key] = value;
  }
}
