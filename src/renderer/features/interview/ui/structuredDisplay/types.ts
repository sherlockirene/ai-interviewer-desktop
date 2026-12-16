// Shared schema-driven display types used by structured interview info cards.

export type DisplayMode = 'hero' | 'chips' | 'list' | 'collapsible' | 'text';

export type FieldType =
  | 'empty'
  | 'text'
  | 'number'
  | 'boolean'
  | 'stringArray'
  | 'objectArray'
  | 'object';

export interface SchemaConfig {
  groups: SchemaGroup[];
  fieldDefinitions: FieldDefinition[];
  groupPriority: string[];
  theme: 'emerald' | 'blue';
}

export interface SchemaGroup {
  key: string;
  label: string;
  order: number;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  group?: string;
  displayMode?: DisplayMode;
  chipColor?: 'skill' | 'requirement' | 'default';
  collapsibleThreshold?: number;
  order?: number;
}
