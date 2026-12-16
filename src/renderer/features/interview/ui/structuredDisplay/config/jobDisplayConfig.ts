// Job structured display config derived from extraction schema metadata.

import {
  JobBusinessFields,
  JobCompanyFields,
  JobCompensationFields,
  JobCoreFields,
  type JobFieldDefinition,
  JobLocationFields,
  JobPreferenceFields,
  JobProcessFields,
  JobRequirementsFields,
  JobResponsibilitiesFields,
  JobSchemaGroups,
} from 'lib/ai/extraction/schemas/jobSchema';
import type {
  FieldDefinition,
  FieldType,
  SchemaConfig,
  SchemaGroup,
} from '../types';

const groupPriority = [
  'core',
  'location',
  'compensation',
  'requirements',
  'responsibilities',
  'business',
  'company',
  'process',
  'preference',
  'other',
];

const mapFieldType = (jobType: JobFieldDefinition['type']): FieldType => {
  switch (jobType) {
    case 'text':
    case 'enum':
    case 'date':
      return 'text';
    case 'array':
      return 'stringArray';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'text';
  }
};

const mapDisplayMode = (
  jobDisplayMode?: JobFieldDefinition['displayMode']
): FieldDefinition['displayMode'] => {
  if (!jobDisplayMode) return undefined;

  switch (jobDisplayMode) {
    case 'chips':
      return 'chips';
    case 'list':
      return 'list';
    case 'collapsible':
      return 'collapsible';
    case 'text':
      return 'text';
    default:
      return undefined;
  }
};

const coreFieldOrder: Record<string, number> = {
  position: 1,
  company: 2,
  department: 3,
  level: 4,
};

const mapFieldDefinition = (
  field: JobFieldDefinition,
  groupKey: string,
  isCoreField = false
): FieldDefinition => {
  let chipColor: FieldDefinition['chipColor'] = 'default';
  if (field.key === 'requiredSkills') {
    chipColor = 'requirement';
  }

  return {
    key: field.key,
    label: field.label,
    type: mapFieldType(field.type),
    group: groupKey,
    displayMode: mapDisplayMode(field.displayMode),
    chipColor,
    collapsibleThreshold: 3,
    order: isCoreField ? coreFieldOrder[field.key] : undefined,
  };
};

const mapAllFieldDefinitions = (): FieldDefinition[] => [
  ...JobCoreFields.map(field => mapFieldDefinition(field, 'core', true)),
  ...JobLocationFields.map(field => mapFieldDefinition(field, 'location')),
  ...JobCompensationFields.map(field =>
    mapFieldDefinition(field, 'compensation')
  ),
  ...JobRequirementsFields.map(field =>
    mapFieldDefinition(field, 'requirements')
  ),
  ...JobResponsibilitiesFields.map(field =>
    mapFieldDefinition(field, 'responsibilities')
  ),
  ...JobBusinessFields.map(field => mapFieldDefinition(field, 'business')),
  ...JobCompanyFields.map(field => mapFieldDefinition(field, 'company')),
  ...JobProcessFields.map(field => mapFieldDefinition(field, 'process')),
  ...JobPreferenceFields.map(field => mapFieldDefinition(field, 'preference')),
];

const mapSchemaGroups = (): SchemaGroup[] =>
  JobSchemaGroups.map(group => ({
    key: group.key,
    label: group.label,
    order: groupPriority.indexOf(group.key) !== -1
      ? groupPriority.indexOf(group.key)
      : 999,
  }));

export const jobDisplayConfig: SchemaConfig = {
  groups: mapSchemaGroups(),
  fieldDefinitions: mapAllFieldDefinitions(),
  groupPriority,
  theme: 'blue',
};

export const jobDisplayGroups = jobDisplayConfig.groups;
export const jobDisplayFieldDefinitions = jobDisplayConfig.fieldDefinitions;
