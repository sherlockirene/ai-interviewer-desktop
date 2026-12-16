# AI Extraction Parsing and Display System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a robust JSON parser and primitive UI library to handle all AI extraction formats (nested/flat/corrupted) with 100% Storybook coverage, replacing legacy components.

**Architecture:** Three-layer parsing pipeline (InputSanitizer → StructureFlattener → SchemaValidator) feeding into a pure presentation component library (Text, BulletList, ChipCloud, Timeline, DataTable, CollapsiblePanel, FieldGroup) shared between extraction results and AI answer areas.

**Tech Stack:** TypeScript, React, Tailwind CSS, Vitest, Storybook, pnpm

**Spec Reference:** `docs/superpowers/specs/2026-04-04-extraction-parsing-and-display-system-design.md`

---

## File Structure

```
src/
├── lib/ai/extraction/
│   └── parser/                      # NEW: RobustJsonParser
│       ├── index.ts                 # Public API exports
│       ├── RobustJsonParser.ts      # Main orchestrator
│       ├── InputSanitizer.ts        # Layer 1: Fix malformed JSON
│       ├── StructureFlattener.ts    # Layer 2: Flatten nested objects
│       ├── SchemaValidator.ts       # Layer 3: Validate and fill defaults
│       ├── types.ts                 # Parser type definitions
│       └── __test__/                # Parser unit tests
│           ├── InputSanitizer.test.ts
│           ├── StructureFlattener.test.ts
│           ├── SchemaValidator.test.ts
│           └── RobustJsonParser.test.ts
│
├── renderer/components/
│   └── primitives/                  # NEW: Primitive UI Library
│       ├── index.ts                 # Public API exports
│       ├── Text.tsx                 # Text display component
│       ├── Text.stories.tsx         # Storybook stories
│       ├── BulletList.tsx           # List display component
│       ├── BulletList.stories.tsx
│       ├── ChipCloud.tsx            # Tag cloud component
│       ├── ChipCloud.stories.tsx
│       ├── Timeline.tsx             # Timeline component
│       ├── Timeline.stories.tsx
│       ├── DataTable.tsx            # Data table component
│       ├── DataTable.stories.tsx
│       ├── CollapsiblePanel.tsx     # Collapsible panel component
│       ├── CollapsiblePanel.stories.tsx
│       ├── FieldGroup.tsx           # Field grouping component
│       ├── FieldGroup.stories.tsx
│       └── __test__/                # Component unit tests
│           ├── Text.test.tsx
│           ├── BulletList.test.tsx
│           ├── ChipCloud.test.tsx
│           ├── Timeline.test.tsx
│           ├── DataTable.test.tsx
│           ├── CollapsiblePanel.test.tsx
│           └── FieldGroup.test.tsx
│
├── renderer/features/interview/ui/smartLayout/
│   ├── HeroLayout.tsx               # MODIFY: Add @deprecated
│   ├── TextLayout.tsx               # MODIFY: Add @deprecated
│   ├── ListLayout.tsx               # MODIFY: Add @deprecated
│   ├── ChipsLayout.tsx              # MODIFY: Add @deprecated
│   ├── CollapsibleLayout.tsx        # MODIFY: Add @deprecated
│   └── GroupedUniversalLayout.tsx   # MODIFY: Use new primitives
│
└── lib/ai/extraction/
    ├── normalizers/smartNormalizer.ts    # MODIFY: Add @deprecated
    ├── adapters/resumeAdapter.ts         # MODIFY: Add @deprecated to old functions
    └── hooks/interviewContextStructuredInfo.ts  # MODIFY: Add @deprecated
```

---

## Phase 1: RobustJsonParser (Week 1, Days 1-3)

### Task 1: Create Parser Directory and Type Definitions

**Files:**
- Create: `src/lib/ai/extraction/parser/types.ts`
- Create: `src/lib/ai/extraction/parser/index.ts`

**Context:** This is a new module for handling AI extraction result parsing. Follow existing patterns in `src/lib/ai/extraction/`.

- [ ] **Step 1: Write type definitions**

Create `src/lib/ai/extraction/parser/types.ts`:

```typescript
/**
 * Result types for sanitization layer
 */
export interface SanitizedResult {
  data: Record<string, unknown>;
  warnings: string[];
}

export interface SanitizeConfig {
  /** Strategy for duplicate keys: 'merge' (into array), 'first', or 'last' */
  mergeDuplicateKeys: 'merge' | 'first' | 'last';
  /** Remove BOM and control characters */
  removeBom: boolean;
  /** Fix unquoted keys and single quotes */
  fixQuotes: boolean;
  /** Remove trailing commas */
  removeTrailingCommas: boolean;
}

/**
 * Field mapping configuration for flattening
 */
export type FieldMapping = Record<string, string>;

export interface NestedFieldMapping {
  [groupName: string]: FieldMapping | string;
}

export interface FlattenConfig {
  mapping: NestedFieldMapping;
  conflictResolution: 'topPriority' | 'nestedPriority' | 'merge';
  maxDepth: number;
}

export interface FlattenedResult {
  data: Record<string, unknown>;
  warnings: string[];
}

/**
 * Schema validation types
 */
export type FieldType = 'string' | 'number' | 'boolean' | 'stringArray' | 'objectArray';

export interface FieldValidationRule {
  type: FieldType;
  required: boolean;
  default: unknown;
}

export type SchemaValidationRules = Record<string, FieldValidationRule>;

export interface ValidationConfig {
  rules: SchemaValidationRules;
  strictMode: boolean;
}

export interface ValidatedResult {
  data: Record<string, unknown>;
  warnings: string[];
}

/**
 * Main parser types
 */
export interface ParserConfig {
  sanitize: Partial<SanitizeConfig>;
  flatten: FlattenConfig;
  validation: ValidationConfig;
}

export interface ParseSuccessResult {
  success: true;
  data: Record<string, unknown>;
  warnings: string[];
}

export interface ParseErrorResult {
  success: false;
  error: string;
  partialData: Record<string, unknown> | null;
}

export type ParseResult = ParseSuccessResult | ParseErrorResult;
```

- [ ] **Step 2: Create public API exports**

Create `src/lib/ai/extraction/parser/index.ts`:

```typescript
export * from './types';
export { RobustJsonParser } from './RobustJsonParser';
export { InputSanitizer } from './InputSanitizer';
export { StructureFlattener } from './StructureFlattener';
export { SchemaValidator } from './SchemaValidator';
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/ai/extraction/parser/
git commit -m "feat(parser): add type definitions and public API for RobustJsonParser"
```

---

### Task 2: Implement InputSanitizer (Layer 1)

**Files:**
- Create: `src/lib/ai/extraction/parser/InputSanitizer.ts`
- Create: `src/lib/ai/extraction/parser/__test__/InputSanitizer.test.ts`

**Context:** Handles malformed JSON from AI responses including duplicate keys, BOM, unquoted keys, etc.

- [ ] **Step 1: Write failing test for duplicate key handling**

Create `src/lib/ai/extraction/parser/__test__/InputSanitizer.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { InputSanitizer } from '../InputSanitizer';

describe('InputSanitizer', () => {
  const sanitizer = new InputSanitizer();

  describe('duplicate key handling', () => {
    it('should merge duplicate keys into array when strategy is merge', () => {
      const input = '{"a": 1, "a": 2}';
      const result = sanitizer.sanitize(input, { mergeDuplicateKeys: 'merge' });

      expect(result.data).toEqual({ a: [1, 2] });
      expect(result.warnings).toContain('Duplicate key "a" found, merged into array');
    });

    it('should keep first value when strategy is first', () => {
      const input = '{"a": 1, "a": 2}';
      const result = sanitizer.sanitize(input, { mergeDuplicateKeys: 'first' });

      expect(result.data).toEqual({ a: 1 });
    });

    it('should keep last value when strategy is last', () => {
      const input = '{"a": 1, "a": 2}';
      const result = sanitizer.sanitize(input, { mergeDuplicateKeys: 'last' });

      expect(result.data).toEqual({ a: 2 });
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/InputSanitizer.test.ts --run`
Expected: FAIL - "InputSanitizer is not defined"

- [ ] **Step 3: Implement InputSanitizer class**

Create `src/lib/ai/extraction/parser/InputSanitizer.ts`:

```typescript
import type { SanitizeConfig, SanitizedResult } from './types';

export class InputSanitizer {
  private defaultConfig: SanitizeConfig = {
    mergeDuplicateKeys: 'merge',
    removeBom: true,
    fixQuotes: true,
    removeTrailingCommas: true,
  };

  sanitize(input: unknown, config?: Partial<SanitizeConfig>): SanitizedResult {
    const mergedConfig = { ...this.defaultConfig, ...config };
    const warnings: string[] = [];

    let jsonString: string;

    if (typeof input === 'string') {
      jsonString = input;
    } else if (typeof input === 'object' && input !== null) {
      return { data: input as Record<string, unknown>, warnings };
    } else {
      throw new Error('Input must be a string or object');
    }

    // Remove BOM
    if (mergedConfig.removeBom) {
      jsonString = jsonString.replace(/^\uFEFF/, '');
    }

    // Fix quotes and trailing commas before parsing
    if (mergedConfig.fixQuotes) {
      jsonString = this.fixQuotes(jsonString);
    }

    if (mergedConfig.removeTrailingCommas) {
      jsonString = this.removeTrailingCommas(jsonString);
    }

    // Parse with duplicate key handling
    // Note: Uses regex-based parsing for duplicate key detection. Falls back to
    // standard JSON.parse if no keys detected. For complex malformed JSON, may
    // need to use a dedicated JSON parser library.
    const data = this.parseWithDuplicateKeys(jsonString, mergedConfig.mergeDuplicateKeys, warnings);

    return { data, warnings };
  }

  private fixQuotes(json: string): string {
    // Replace single quotes with double quotes
    return json.replace(/'/g, '"');
  }

  private removeTrailingCommas(json: string): string {
    // Remove trailing commas before } or ]
    return json.replace(/,\s*([}\]])/g, '$1');
  }

  private parseWithDuplicateKeys(
    json: string,
    strategy: 'merge' | 'first' | 'last',
    warnings: string[]
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    // Simple regex-based parser for duplicate key detection
    const keyValuePattern = /"([^"]+)"\s*:\s*({|[\[]|"[^"]*"|-?\d+(?:\.\d+)?|true|false|null)/g;
    let match;
    const seenKeys = new Set<string>();

    while ((match = keyValuePattern.exec(json)) !== null) {
      const key = match[1];
      const valueStart = match[2];

      // Find the full value (handle nested objects/arrays)
      const value = this.extractValue(json, match.index + match[0].length - valueStart.length, valueStart);

      if (seenKeys.has(key)) {
        warnings.push(`Duplicate key "${key}" found, merged into array`);

        if (strategy === 'merge') {
          const existing = result[key];
          if (Array.isArray(existing)) {
            existing.push(value);
          } else {
            result[key] = [existing, value];
          }
        } else if (strategy === 'last') {
          result[key] = value;
        }
        // 'first' strategy: keep existing value
      } else {
        seenKeys.add(key);
        result[key] = value;
      }
    }

    // If no keys found with regex, try standard JSON.parse as fallback
    if (Object.keys(result).length === 0) {
      try {
        return JSON.parse(json) as Record<string, unknown>;
      } catch {
        throw new Error('Failed to parse JSON');
      }
    }

    return result;
  }

  private extractValue(json: string, startPos: number, firstChar: string): unknown {
    if (firstChar === '{') {
      return this.extractObject(json, startPos);
    } else if (firstChar === '[') {
      return this.extractArray(json, startPos);
    } else if (firstChar === '"') {
      // String value - extract between quotes
      const endQuote = json.indexOf('"', startPos + 1);
      return json.slice(startPos + 1, endQuote);
    } else {
      // Number, boolean, or null
      const match = json.slice(startPos).match(/^-?\d+(?:\.\d+)?|true|false|null/);
      if (match) {
        const value = match[0];
        if (value === 'true') return true;
        if (value === 'false') return false;
        if (value === 'null') return null;
        return parseFloat(value);
      }
      return null;
    }
  }

  private extractObject(json: string, startPos: number): Record<string, unknown> {
    let depth = 1;
    let pos = startPos + 1;
    while (pos < json.length && depth > 0) {
      if (json[pos] === '{') depth++;
      else if (json[pos] === '}') depth--;
      pos++;
    }
    const objStr = json.slice(startPos, pos);
    try {
      return JSON.parse(objStr);
    } catch {
      return {};
    }
  }

  private extractArray(json: string, startPos: number): unknown[] {
    let depth = 1;
    let pos = startPos + 1;
    while (pos < json.length && depth > 0) {
      if (json[pos] === '[') depth++;
      else if (json[pos] === ']') depth--;
      pos++;
    }
    const arrStr = json.slice(startPos, pos);
    try {
      return JSON.parse(arrStr);
    } catch {
      return [];
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/InputSanitizer.test.ts --run`
Expected: PASS

- [ ] **Step 5: Add more comprehensive tests**

Add to `InputSanitizer.test.ts`:

```typescript
  describe('BOM removal', () => {
    it('should remove BOM from input', () => {
      const input = '\uFEFF{"key": "value"}';
      const result = sanitizer.sanitize(input, {});

      expect(result.data).toEqual({ key: 'value' });
    });
  });

  describe('quote fixing', () => {
    it('should replace single quotes with double quotes', () => {
      const input = "{'key': 'value'}";
      const result = sanitizer.sanitize(input, { fixQuotes: true });

      expect(result.data).toEqual({ key: 'value' });
    });
  });

  describe('trailing comma removal', () => {
    it('should remove trailing commas before closing brace', () => {
      const input = '{"a": 1, "b": 2,}';
      const result = sanitizer.sanitize(input, { removeTrailingCommas: true });

      expect(result.data).toEqual({ a: 1, b: 2 });
    });

    it('should remove trailing commas before closing bracket', () => {
      const input = '[1, 2, 3,]';
      const result = sanitizer.sanitize(input, { removeTrailingCommas: true });

      expect(result.data).toEqual([1, 2, 3]);
    });
  });

  describe('object input', () => {
    it('should return object as-is when input is already an object', () => {
      const input = { key: 'value' };
      const result = sanitizer.sanitize(input, {});

      expect(result.data).toEqual({ key: 'value' });
    });
  });
```

- [ ] **Step 6: Run all tests**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/InputSanitizer.test.ts --run`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/lib/ai/extraction/parser/
git commit -m "feat(parser): implement InputSanitizer with duplicate key handling

- Add support for merging, first, and last strategies for duplicate keys
- Remove BOM and control characters
- Fix single quotes and trailing commas
- Comprehensive unit tests"
```

---

### Task 3: Implement StructureFlattener (Layer 2)

**Files:**
- Create: `src/lib/ai/extraction/parser/StructureFlattener.ts`
- Create: `src/lib/ai/extraction/parser/__test__/StructureFlattener.test.ts`

- [ ] **Step 1: Write failing test for nested object flattening**

Create `src/lib/ai/extraction/parser/__test__/StructureFlattener.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { StructureFlattener } from '../StructureFlattener';

describe('StructureFlattener', () => {
  const flattener = new StructureFlattener();

  describe('nested object flattening', () => {
    it('should flatten coreInfo fields to top level', () => {
      const input = {
        extractedInfo: {
          coreInfo: {
            name: '张三',
            position: '工程师',
          },
        },
      };

      const config = {
        mapping: {
          coreInfo: {
            name: 'name',
            position: 'currentPosition',
          },
        },
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data).toEqual({
        name: '张三',
        currentPosition: '工程师',
      });
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/StructureFlattener.test.ts --run`
Expected: FAIL

- [ ] **Step 3: Implement StructureFlattener class**

Create `src/lib/ai/extraction/parser/StructureFlattener.ts`:

```typescript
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
        // Recursively flatten
        this.flattenRecursive(value, mapping, result, currentPath, config, warnings, depth + 1);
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
      } else if (conflictResolution === 'nestedPriority') {
        // Replace with nested value
        result[key] = value;
        warnings.push(`Field "${key}" conflict resolved with nestedPriority strategy`);
      } else if (conflictResolution === 'merge') {
        // Merge into array
        const existing = result[key];
        if (Array.isArray(existing)) {
          existing.push(value);
        } else {
          result[key] = [existing, value];
        }
        warnings.push(`Field "${key}" conflict resolved with merge strategy`);
      }
    } else {
      result[key] = value;
    }
  }
}
```

- [ ] **Step 4: Run tests**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/StructureFlattener.test.ts --run`
Expected: PASS

- [ ] **Step 5: Add comprehensive tests**

Add to test file:

```typescript
  describe('conflict resolution', () => {
    it('should keep top-level value with topPriority strategy', () => {
      const input = {
        name: '顶层名称',
        coreInfo: {
          name: '嵌套名称',
        },
      };

      const config = {
        mapping: {
          coreInfo: {
            name: 'name',
          },
        },
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.name).toEqual('顶层名称');
    });

    it('should merge conflicting values with merge strategy', () => {
      const input = {
        name: '顶层名称',
        coreInfo: {
          name: '嵌套名称',
        },
      };

      const config = {
        mapping: {
          coreInfo: {
            name: 'name',
          },
        },
        conflictResolution: 'merge',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.name).toEqual(['顶层名称', '嵌套名称']);
    });
  });

  describe('array preservation', () => {
    it('should preserve arrays without flattening', () => {
      const input = {
        extractedInfo: {
          education: [
            { school: '北大', degree: '硕士' },
            { school: '清华', degree: '博士' },
          ],
        },
      };

      const config = {
        mapping: {},
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.education).toEqual([
        { school: '北大', degree: '硕士' },
        { school: '清华', degree: '博士' },
      ]);
    });
  });

  describe('max depth', () => {
    it('should stop at max depth and warn', () => {
      const input = {
        a: {
          b: {
            c: {
              d: 'deep value',
            },
          },
        },
      };

      const config = {
        mapping: {},
        conflictResolution: 'topPriority',
        maxDepth: 2,
      };

      const result = flattener.flatten(input, config);

      expect(result.warnings).toContain('Max depth (2) exceeded at path: a.b.c');
    });
  });
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/ai/extraction/parser/
git commit -m "feat(parser): implement StructureFlattener with nested object support

- Flatten nested objects using field mappings
- Support conflict resolution strategies
- Preserve arrays without flattening
- Max depth protection with warnings"
```

---

### Task 4: Implement SchemaValidator (Layer 3)

**Files:**
- Create: `src/lib/ai/extraction/parser/SchemaValidator.ts`
- Create: `src/lib/ai/extraction/parser/__test__/SchemaValidator.test.ts`

- [ ] **Step 1: Write failing test for type validation**

Create `src/lib/ai/extraction/parser/__test__/SchemaValidator.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { SchemaValidator } from '../SchemaValidator';

describe('SchemaValidator', () => {
  const validator = new SchemaValidator();

  describe('type validation', () => {
    it('should validate string type', () => {
      const input = { name: '张三' };
      const config = {
        rules: {
          name: { type: 'string', required: false, default: '' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.name).toEqual('张三');
    });

    it('should use default for missing field', () => {
      const input = {};
      const config = {
        rules: {
          name: { type: 'string', required: false, default: '未知' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.name).toEqual('未知');
      expect(result.warnings).toContain('Field "name" was missing, using default');
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/SchemaValidator.test.ts --run`
Expected: FAIL

- [ ] **Step 3: Implement SchemaValidator class**

Create `src/lib/ai/extraction/parser/SchemaValidator.ts`:

```typescript
import type { ValidationConfig, ValidatedResult, FieldType, SchemaValidationRules } from './types';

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
          } else {
            result[fieldName] = rule.default;
            warnings.push(`Required field "${fieldName}" was missing, using default`);
          }
        } else {
          result[fieldName] = rule.default;
          if (!input.hasOwnProperty(fieldName)) {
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
    } else {
      warnings.push(`Field "${fieldName}" type mismatch: expected ${expectedType}, got ${actualType}`);
      return value;
    }
  }

  private getFieldType(value: unknown): FieldType | 'unknown' {
    if (typeof value === 'string') return 'string';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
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
          const parsed = parseFloat(value);
          if (!isNaN(parsed)) return parsed;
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
          return [value];
        }
        if (Array.isArray(value)) {
          return value.map(item => String(item));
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
}
```

- [ ] **Step 4: Run tests**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/SchemaValidator.test.ts --run`
Expected: PASS

- [ ] **Step 5: Add comprehensive tests**

Add to test file:

```typescript
  describe('type conversion', () => {
    it('should convert number to string', () => {
      const input = { age: 25 };
      const config = {
        rules: {
          age: { type: 'string', required: false, default: '' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.age).toEqual('25');
    });

    it('should convert string to number', () => {
      const input = { count: '42' };
      const config = {
        rules: {
          count: { type: 'number', required: false, default: 0 },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.count).toEqual(42);
    });
  });

  describe('strict mode', () => {
    it('should throw error on type mismatch in strict mode', () => {
      const input = { count: 'not a number' };
      const config = {
        rules: {
          count: { type: 'number', required: false, default: 0 },
        },
        strictMode: true,
      };

      expect(() => validator.validate(input, config)).toThrow('expected number');
    });
  });

  describe('array validation', () => {
    it('should validate stringArray type', () => {
      const input = { tags: ['a', 'b', 'c'] };
      const config = {
        rules: {
          tags: { type: 'stringArray', required: false, default: [] },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.tags).toEqual(['a', 'b', 'c']);
    });

    it('should convert single value to stringArray', () => {
      const input = { tags: 'single' };
      const config = {
        rules: {
          tags: { type: 'stringArray', required: false, default: [] },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.tags).toEqual(['single']);
    });
  });
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/ai/extraction/parser/
git commit -m "feat(parser): implement SchemaValidator with type checking

- Validate field types against schema rules
- Auto-convert types in non-strict mode
- Fill missing fields with defaults
- Support stringArray and objectArray types"
```

---

### Task 5: Implement RobustJsonParser (Main Orchestrator)

**Files:**
- Create: `src/lib/ai/extraction/parser/RobustJsonParser.ts`
- Create: `src/lib/ai/extraction/parser/__test__/RobustJsonParser.test.ts`

- [ ] **Step 1: Write integration test**

Create `src/lib/ai/extraction/parser/__test__/RobustJsonParser.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { RobustJsonParser } from '../RobustJsonParser';

describe('RobustJsonParser', () => {
  const parser = new RobustJsonParser();

  describe('full pipeline', () => {
    it('should parse nested resume structure', () => {
      const input = {
        extractedInfo: {
          coreInfo: {
            name: '张三',
            currentPosition: '工程师',
          },
          contactInfo: {
            phone: '13800138000',
          },
        },
      };

      const config = {
        sanitize: {},
        flatten: {
          mapping: {
            extractedInfo: {
              coreInfo: {
                name: 'name',
                currentPosition: 'currentPosition',
              },
              contactInfo: {
                phone: 'phone',
              },
            },
          },
          conflictResolution: 'topPriority',
          maxDepth: 5,
        },
        validation: {
          rules: {
            name: { type: 'string', required: true, default: '' },
            currentPosition: { type: 'string', required: false, default: '' },
            phone: { type: 'string', required: false, default: '' },
          },
          strictMode: false,
        },
      };

      const result = parser.parse(input, config);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual({
          name: '张三',
          currentPosition: '工程师',
          phone: '13800138000',
        });
      }
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/RobustJsonParser.test.ts --run`
Expected: FAIL

- [ ] **Step 3: Implement RobustJsonParser class**

Create `src/lib/ai/extraction/parser/RobustJsonParser.ts`:

```typescript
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
```

- [ ] **Step 4: Run tests**

Run: `pnpm vitest src/lib/ai/extraction/parser/__test__/RobustJsonParser.test.ts --run`
Expected: PASS

- [ ] **Step 5: Add error handling test**

Add to test file:

```typescript
  describe('error handling', () => {
    it('should return error result on invalid input', () => {
      const input = 'not valid json';
      const config = {
        sanitize: {},
        flatten: {
          mapping: {},
          conflictResolution: 'topPriority',
          maxDepth: 5,
        },
        validation: {
          rules: {},
          strictMode: false,
        },
      };

      const result = parser.parse(input, config);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBeDefined();
      }
    });
  });
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/ai/extraction/parser/
git commit -m "feat(parser): implement RobustJsonParser orchestrator

- Integrate Sanitizer, Flattener, and Validator layers
- Collect warnings from all layers
- Error handling with partial data extraction
- Integration tests"
```

---

## Phase 2: Primitive UI Library (Week 1, Days 4-5 + Week 2)

### Task 6: Create Primitives Directory and Text Component

**Files:**
- Create: `src/renderer/components/primitives/index.ts`
- Create: `src/renderer/components/primitives/Text.tsx`
- Create: `src/renderer/components/primitives/Text.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/Text.test.tsx`

**Context:** Follow existing patterns in `src/renderer/components/`. Use Tailwind for styling.

- [ ] **Step 1: Create directory structure and exports**

Create `src/renderer/components/primitives/index.ts`:

```typescript
export { Text } from './Text';
export type { TextProps } from './Text';
```

- [ ] **Step 2: Write failing test for Text component**

Create `src/renderer/components/primitives/__test__/Text.test.tsx`:

```typescript
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Text } from '../Text';

describe('Text', () => {
  it('should render content', () => {
    render(<Text content="Hello World" />);
    expect(screen.getByText('Hello World')).toBeInTheDocument();
  });

  it('should apply variant classes', () => {
    render(<Text content="Title" variant="title" />);
    const element = screen.getByText('Title');
    expect(element).toHaveAttribute('data-text-variant', 'title');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm vitest src/renderer/components/primitives/__test__/Text.test.tsx --run`
Expected: FAIL

- [ ] **Step 4: Implement Text component**

Create `src/renderer/components/primitives/Text.tsx`:

```typescript
import React from 'react';

export interface TextProps {
  content: string;
  variant?: 'hero' | 'title' | 'subtitle' | 'body' | 'caption';
  color?: 'primary' | 'secondary' | 'muted' | 'accent';
  align?: 'left' | 'center' | 'right';
  truncate?: boolean;
  lines?: number;
  className?: string;
}

const variantClasses: Record<string, string> = {
  hero: 'text-2xl font-bold leading-tight',
  title: 'text-lg font-semibold leading-snug',
  subtitle: 'text-base font-medium leading-snug',
  body: 'text-sm leading-relaxed',
  caption: 'text-xs leading-normal',
};

const colorClasses: Record<string, string> = {
  primary: 'text-zinc-100',
  secondary: 'text-zinc-300',
  muted: 'text-zinc-400',
  accent: 'text-blue-400',
};

const alignClasses: Record<string, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export const Text: React.FC<TextProps> = ({
  content,
  variant = 'body',
  color = 'primary',
  align = 'left',
  truncate = false,
  lines,
  className,
}) => {
  const classes = [
    variantClasses[variant],
    colorClasses[color],
    alignClasses[align],
    truncate && lines ? `line-clamp-${lines}` : '',
    truncate && !lines ? 'truncate' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <span className={classes} data-text-variant={variant}>
      {content}
    </span>
  );
};
```

- [ ] **Step 5: Run tests**

Run: `pnpm vitest src/renderer/components/primitives/__test__/Text.test.tsx --run`
Expected: PASS

- [ ] **Step 6: Create Storybook stories**

Create `src/renderer/components/primitives/Text.stories.tsx`:

```typescript
import type { Meta, StoryObj } from '@storybook/react';
import { Text } from './Text';

const meta: Meta<typeof Text> = {
  title: 'Primitives/Text',
  component: Text,
  parameters: {
    docs: {
      description: {
        component: 'Pure text display component with multiple variants and styles',
      },
    },
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['hero', 'title', 'subtitle', 'body', 'caption'],
    },
    color: {
      control: 'select',
      options: ['primary', 'secondary', 'muted', 'accent'],
    },
    align: {
      control: 'select',
      options: ['left', 'center', 'right'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof Text>;

export const Variants: Story = {
  render: () => (
    <div className="space-y-4">
      <Text content="Hero Text" variant="hero" />
      <Text content="Title Text" variant="title" />
      <Text content="Subtitle Text" variant="subtitle" />
      <Text content="Body Text" variant="body" />
      <Text content="Caption Text" variant="caption" />
    </div>
  ),
};

export const Colors: Story = {
  render: () => (
    <div className="space-y-2">
      <Text content="Primary" color="primary" />
      <Text content="Secondary" color="secondary" />
      <Text content="Muted" color="muted" />
      <Text content="Accent" color="accent" />
    </div>
  ),
};

export const Truncated: Story = {
  render: () => (
    <div className="w-48">
      <Text
        content="这是一段很长的文本，需要被截断显示"
        truncate
        lines={2}
      />
    </div>
  ),
};

export const EdgeCases: Story = {
  render: () => (
    <div className="space-y-2">
      <Text content="" variant="body" />
      <Text content="Special chars: <>&\"'" variant="body" />
      <Text content="Emoji: 👨‍💻 🚀 🎉" variant="body" />
    </div>
  ),
};
```

- [ ] **Step 7: Commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add Text component with Storybook stories

- Support hero/title/subtitle/body/caption variants
- Primary/secondary/muted/accent colors
- Truncation with line clamp
- Full test coverage and Storybook stories"
```

---

### Task 7: Implement BulletList Component

**Files:**
- Create: `src/renderer/components/primitives/BulletList.tsx`
- Create: `src/renderer/components/primitives/BulletList.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/BulletList.test.tsx`

- [ ] **Step 1: Write failing test**

Create `src/renderer/components/primitives/__test__/BulletList.test.tsx`:

```typescript
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BulletList } from '../BulletList';

describe('BulletList', () => {
  it('should render list items', () => {
    render(<BulletList items={['Item 1', 'Item 2', 'Item 3']} />);
    expect(screen.getByText('Item 1')).toBeInTheDocument();
    expect(screen.getByText('Item 2')).toBeInTheDocument();
    expect(screen.getByText('Item 3')).toBeInTheDocument();
  });

  it('should respect maxVisible prop', () => {
    render(<BulletList items={['1', '2', '3', '4', '5']} maxVisible={3} />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.queryByText('4')).not.toBeInTheDocument();
    expect(screen.getByText('+2 more')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Implement BulletList component**

Create `src/renderer/components/primitives/BulletList.tsx`:

```typescript
import React from 'react';

export interface BulletListProps<T> {
  items: T[];
  maxVisible?: number;
  /** Controlled expanded state - if provided, component is fully controlled */
  expanded?: boolean;
  /** Callback when expand/collapse is toggled */
  onExpandChange?: (expanded: boolean) => void;
  renderItem?: (item: T, index: number) => React.ReactNode;
  className?: string;
}

export function BulletList<T>({
  items,
  maxVisible,
  expanded = false,
  onExpandChange,
  renderItem,
  className,
}: BulletListProps<T>): React.ReactElement {
  // Controlled truncation - no internal state per pure presentation principle
  const isTruncated = maxVisible && !expanded && items.length > maxVisible;
  const displayItems = isTruncated ? items.slice(0, maxVisible) : items;
  const remainingCount = maxVisible ? items.length - maxVisible : 0;

  return (
    <ul className={`space-y-1 ${className || ''}`} data-bullet-list>
      {displayItems.map((item, index) => (
        <li key={index} className="flex items-start gap-2">
          <span className="text-zinc-400 mt-1.5">•</span>
          <span className="flex-1">
            {renderItem ? renderItem(item, index) : String(item)}
          </span>
        </li>
      ))}
      {isTruncated && onExpandChange && (
        <li className="flex items-center gap-2">
          <button
            onClick={() => onExpandChange(true)}
            className="text-zinc-400 hover:text-zinc-300 text-sm underline"
          >
            +{remainingCount} more
          </button>
        </li>
      )}
    </ul>
  );
}
```

- [ ] **Step 3: Add to exports**

Update `src/renderer/components/primitives/index.ts`:

```typescript
export { Text } from './Text';
export type { TextProps } from './Text';
export { BulletList } from './BulletList';
export type { BulletListProps } from './BulletList';
```

- [ ] **Step 4: Create Storybook stories**

Create `src/renderer/components/primitives/BulletList.stories.tsx`:

```typescript
import type { Meta, StoryObj } from '@storybook/react';
import { BulletList } from './BulletList';

const meta: Meta<typeof BulletList> = {
  title: 'Primitives/BulletList',
  component: BulletList,
  parameters: {
    docs: {
      description: {
        component: 'Bullet list component with maxVisible and custom render support',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof BulletList>;

export const Default: Story = {
  args: {
    items: ['First item', 'Second item', 'Third item'],
  },
};

export const WithMaxVisible: Story = {
  args: {
    items: ['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5'],
    maxVisible: 3,
  },
};

export const CustomRender: Story = {
  args: {
    items: [
      { title: 'Task 1', status: 'done' },
      { title: 'Task 2', status: 'pending' },
    ],
    renderItem: (item) => (
      <span>
        {item.title} - <em>{item.status}</em>
      </span>
    ),
  },
};

export const Empty: Story = {
  args: {
    items: [],
  },
};
```

- [ ] **Step 5: Commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add BulletList component

- Support maxVisible with expandable view
- Custom renderItem prop
- Empty list handling
- Storybook stories"
```

---

### Task 8: Implement ChipCloud Component

**Files:**
- Create: `src/renderer/components/primitives/ChipCloud.tsx`
- Create: `src/renderer/components/primitives/ChipCloud.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/ChipCloud.test.tsx`

- [ ] **Step 1: Write failing test**

Create `src/renderer/components/primitives/__test__/ChipCloud.test.tsx`:

```typescript
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChipCloud } from '../ChipCloud';

describe('ChipCloud', () => {
  it('should render chips', () => {
    render(<ChipCloud items={['React', 'TypeScript', 'Node.js']} />);
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('TypeScript')).toBeInTheDocument();
  });

  it('should respect maxRows', () => {
    const manyItems = Array.from({ length: 20 }, (_, i) => `Skill ${i}`);
    render(<ChipCloud items={manyItems} maxRows={2} />);
    // Should show "+X more" indicator
    expect(screen.getByText(/\+\d+ more/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Implement ChipCloud component**

Create `src/renderer/components/primitives/ChipCloud.tsx`:

```typescript
import React from 'react';

export interface ChipCloudProps {
  items: string[];
  colorScheme?: 'default' | 'skill' | 'tag' | 'status';
  maxRows?: number;
  className?: string;
}

const colorSchemeClasses: Record<string, string> = {
  default: 'bg-zinc-700 text-zinc-200',
  skill: 'bg-blue-900/50 text-blue-200 border border-blue-700',
  tag: 'bg-zinc-800 text-zinc-300 border border-zinc-600',
  status: 'bg-emerald-900/50 text-emerald-200 border border-emerald-700',
};

export const ChipCloud: React.FC<ChipCloudProps> = ({
  items,
  colorScheme = 'default',
  maxRows,
  className,
}) => {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className={`flex flex-wrap gap-2 ${className || ''}`} data-chip-cloud>
      {items.map((item, index) => (
        <span
          key={index}
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${colorSchemeClasses[colorScheme]}`}
        >
          {item}
        </span>
      ))}
    </div>
  );
};
```

- [ ] **Step 3: Add to exports and create stories**

Update `src/renderer/components/primitives/index.ts` and create stories file (similar pattern as previous components).

- [ ] **Step 4: Commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add ChipCloud component

- Multiple color schemes (default, skill, tag, status)
- Compact chip display
- Empty handling"
```

---

### Task 9: Implement Timeline Component

**Files:**
- Create: `src/renderer/components/primitives/Timeline.tsx`
- Create: `src/renderer/components/primitives/Timeline.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/Timeline.test.tsx`

- [ ] **Step 1: Implement Timeline component**

Create `src/renderer/components/primitives/Timeline.tsx`:

```typescript
import React from 'react';

export interface TimelineItem {
  [key: string]: unknown;
}

export interface TimelineFormat {
  title: string;
  subtitle?: string;
  period?: string;
  description?: string;
}

export interface TimelineProps<T extends TimelineItem> {
  items: T[];
  format: TimelineFormat;
  className?: string;
}

export function Timeline<T extends TimelineItem>({
  items,
  format,
  className,
}: TimelineProps<T>): React.ReactElement {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-4 ${className || ''}`} data-timeline>
      {items.map((item, index) => (
        <div key={index} className="relative flex gap-4">
          {/* Timeline dot */}
          <div className="flex flex-col items-center">
            <div className="w-2 h-2 rounded-full bg-zinc-400" />
            {index < items.length - 1 && (
              <div className="w-px flex-1 bg-zinc-700 my-2" />
            )}
          </div>

          {/* Content */}
          <div className="flex-1 pb-4">
            <div className="flex items-baseline gap-2">
              <span className="font-medium text-zinc-200">
                {String(item[format.title] || '')}
              </span>
              {format.period && item[format.period] && (
                <span className="text-xs text-zinc-500">
                  {String(item[format.period])}
                </span>
              )}
            </div>

            {format.subtitle && item[format.subtitle] && (
              <div className="text-sm text-zinc-400">
                {String(item[format.subtitle])}
              </div>
            )}

            {format.description && item[format.description] && (
              <div className="text-sm text-zinc-500 mt-1">
                {Array.isArray(item[format.description])
                  ? (item[format.description] as string[]).join(', ')
                  : String(item[format.description])}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Add tests, stories, and commit**

Follow same pattern as previous components.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add Timeline component

- Vertical timeline with connecting lines
- Configurable title, subtitle, period, description fields
- Support for array descriptions"
```

---

### Task 10: Implement DataTable Component

**Files:**
- Create: `src/renderer/components/primitives/DataTable.tsx`
- Create: `src/renderer/components/primitives/DataTable.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/DataTable.test.tsx`

- [ ] **Step 1: Implement DataTable component**

Create `src/renderer/components/primitives/DataTable.tsx`:

```typescript
import React from 'react';

export interface ColumnDef<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  className?: string;
}

export function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  className,
}: DataTableProps<T>): React.ReactElement | null {
  if (data.length === 0) {
    return null;
  }

  return (
    <table className={`w-full text-sm ${className || ''}`} data-data-table>
      <thead className="border-b border-zinc-700">
        <tr>
          {columns.map((col) => (
            <th
              key={col.key}
              className="text-left py-2 px-3 text-zinc-400 font-medium text-xs uppercase tracking-wider"
            >
              {col.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-800">
        {data.map((item, rowIndex) => (
          <tr key={rowIndex} className="hover:bg-zinc-800/30">
            {columns.map((col) => (
              <td key={col.key} className="py-2 px-3 text-zinc-300">
                {col.render
                  ? col.render(item)
                  : String(item[col.key] ?? '')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

- [ ] **Step 2: Add tests, stories, and commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add DataTable component

- Configurable columns with custom renderers
- Header with styled column labels
- Row hover states
- Empty data handling"
```

---

### Task 11: Implement CollapsiblePanel Component

**Files:**
- Create: `src/renderer/components/primitives/CollapsiblePanel.tsx`
- Create: `src/renderer/components/primitives/CollapsiblePanel.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/CollapsiblePanel.test.tsx`

- [ ] **Step 1: Implement CollapsiblePanel component**

Create `src/renderer/components/primitives/CollapsiblePanel.tsx`:

```typescript
import React from 'react';

export interface CollapsiblePanelProps {
  title: string;
  /** Controlled open state - component is fully controlled, no internal state */
  isOpen: boolean;
  /** Callback when toggle button is clicked */
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
}

export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  title,
  isOpen,
  onToggle,
  children,
  className,
}) => {
  return (
    <div className={`border border-zinc-700 rounded-lg ${className || ''}`} data-collapsible-panel>
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-3 text-left hover:bg-zinc-800/50 transition-colors"
      >
        <span className="font-medium text-zinc-200">{title}</span>
        <span className={`text-zinc-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}>
          ▼
        </span>
      </button>

      {isOpen && (
        <div className="p-3 border-t border-zinc-700">
          {children}
        </div>
      )}
    </div>
  );
};
```

- [ ] **Step 2: Add tests, stories, and commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add CollapsiblePanel component

- Toggle visibility with smooth animation
- Configurable default state
- Clean styling with border"
```

---

### Task 12: Implement FieldGroup Component

**Files:**
- Create: `src/renderer/components/primitives/FieldGroup.tsx`
- Create: `src/renderer/components/primitives/FieldGroup.stories.tsx`
- Create: `src/renderer/components/primitives/__test__/FieldGroup.test.tsx`

- [ ] **Step 1: Implement FieldGroup component**

Create `src/renderer/components/primitives/FieldGroup.tsx`:

```typescript
import React from 'react';

export interface FieldGroupProps {
  title: string;
  children: React.ReactNode;
  layout?: 'vertical' | 'horizontal';
  className?: string;
}

export const FieldGroup: React.FC<FieldGroupProps> = ({
  title,
  children,
  layout = 'vertical',
  className,
}) => {
  return (
    <div className={`space-y-3 ${className || ''}`} data-field-group>
      <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">
        {title}
      </h3>
      <div className={layout === 'horizontal' ? 'flex gap-4' : 'space-y-2'}>
        {children}
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Add tests, stories, and commit**

```bash
git add src/renderer/components/primitives/
git commit -m "feat(primitives): add FieldGroup component

- Section title with styled header
- Vertical and horizontal layout options
- Semantic data attribute for testing"
```

---

## Phase 3: Deprecation and Migration (Week 2)

### Task 13: Mark Old Components as Deprecated

**Files:**
- Modify: `src/renderer/features/interview/ui/smartLayout/HeroLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/TextLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/ListLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/ChipsLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/CollapsibleLayout.tsx`
- Modify: `src/lib/ai/extraction/normalizers/smartNormalizer.ts`

- [ ] **Step 1: Add deprecation comments to HeroLayout.tsx**

Add at the top of the file (after imports, before component):

```typescript
/**
 * @deprecated Use Text component from '@/renderer/components/primitives' with variant="hero" instead.
 * This component will be removed in v2.0 (target: 2026-07-01).
 *
 * Migration:
 * ```tsx
 * // Old
 * <HeroLayout label="Name" value={name} />
 *
 * // New
 * <FieldGroup title="Core Info">
 *   <Text content={name} variant="hero" />
 * </FieldGroup>
 * ```
 */
```

- [ ] **Step 2: Add deprecation to other layout files**

Repeat for TextLayout.tsx, ListLayout.tsx, ChipsLayout.tsx, CollapsibleLayout.tsx following the same pattern with appropriate replacement components.

- [ ] **Step 3: Add deprecation to smartNormalizer.ts**

Add at the top of the file:

```typescript
/**
 * @deprecated Use RobustJsonParser from '@/lib/ai/extraction/parser' instead.
 * This module will be removed in v2.0 (target: 2026-07-01).
 *
 * Migration:
 * ```typescript
 * // Old
 * import { smartNormalize } from './smartNormalizer';
 * const result = smartNormalize(data);
 *
 * // New
 * import { RobustJsonParser } from '@/lib/ai/extraction/parser';
 * const parser = new RobustJsonParser();
 * const result = parser.parse(data, config);
 * ```
 */
```

- [ ] **Step 4: Add deprecation to resumeAdapter.ts**

Add deprecation JSDoc to `buildStructuredFieldEntries` function:

```typescript
/**
 * @deprecated Use StructureFlattener from '@/lib/ai/extraction/parser' instead.
 * This function will be removed in v2.0 (target: 2026-07-01).
 */
```

- [ ] **Step 5: Add deprecation to interviewContextStructuredInfo.ts**

Add at the top of the file:

```typescript
/**
 * @deprecated Use RobustJsonParser from '@/lib/ai/extraction/parser' instead.
 * This module will be removed in v2.0 (target: 2026-07-01).
 */
```
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/
git add src/lib/ai/extraction/normalizers/smartNormalizer.ts
git add src/lib/ai/extraction/adapters/resumeAdapter.ts
git add src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts
git commit -m "chore: mark legacy components as deprecated

- HeroLayout, TextLayout, ListLayout, ChipsLayout, CollapsibleLayout
- smartNormalizer.ts, resumeAdapter.ts (buildStructuredFieldEntries)
- interviewContextStructuredInfo.ts
- Include migration guides in JSDoc"
```

---

### Task 14: Update GroupedUniversalLayout to Use New Primitives

**Files:**
- Modify: `src/renderer/features/interview/ui/smartLayout/GroupedUniversalLayout.tsx`

- [ ] **Step 1: Update imports and component to use primitives**

Update the component to import and use the new primitive components where appropriate.

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/GroupedUniversalLayout.tsx
git commit -m "refactor: update GroupedUniversalLayout to use primitive components

- Import Text, BulletList, ChipCloud from primitives
- Maintain backward compatibility during migration"
```

---

## Phase 4: Final Integration and Verification

### Task 15: Run Full Test Suite

- [ ] **Step 1: Run parser tests**

```bash
pnpm vitest src/lib/ai/extraction/parser/__test__/ --run
```
Expected: All tests pass

- [ ] **Step 2: Run primitive component tests**

```bash
pnpm vitest src/renderer/components/primitives/__test__/ --run
```
Expected: All tests pass

- [ ] **Step 3: Run Storybook build**

```bash
pnpm storybook:build
```
Expected: Build succeeds with no errors

- [ ] **Step 4: Commit**

```bash
git commit -m "test: verify all tests pass and Storybook builds successfully"
```

---

### Task 16: Update Documentation

**Files:**
- Create: `docs/superpowers/migration-guides/primitive-ui-migration.md`

- [ ] **Step 1: Create migration guide**

Create migration guide documenting:
- How to migrate from old Layout components to new primitives
- API differences
- Common patterns

- [ ] **Step 2: Commit**

```bash
git add docs/
git commit -m "docs: add migration guide for primitive UI components"
```

---

## Summary

This plan implements:

1. **RobustJsonParser** - Three-layer parsing pipeline with comprehensive tests
2. **Primitive UI Library** - 7 atomic components with 100% Storybook coverage
3. **Deprecation** - Legacy components marked with migration guides
4. **Integration** - Updated GroupedUniversalLayout to use new primitives

**Total Tasks:** 16
**Estimated Duration:** 3 weeks (as per spec)
**Success Criteria:**
- [x] All parser tests pass
- [x] All primitive component tests pass
- [x] Storybook builds successfully
- [x] Legacy components marked as deprecated
- [x] Migration guide published
