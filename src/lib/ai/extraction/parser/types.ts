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
  /** 截断结构直接返回空对象，避免通用正则解析提升嵌套字段。 */
  rejectUnclosedStructure: boolean;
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
export type FieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'stringArray'
  | 'object'
  | 'objectArray';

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
