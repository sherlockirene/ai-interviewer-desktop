// Resume structured display config derived from extraction schema metadata.

import {
  ResumeContactFields,
  ResumeCoreFields,
  ResumeCurrentStatusFields,
  ResumeEducationFields,
  type ResumeFieldDefinition,
  ResumeJobIntentionFields,
  ResumeProfessionalFields,
  ResumeProfileFields,
  ResumeProjectExperienceFields,
  ResumeSchemaGroups,
  ResumeSelfEvaluationFields,
  ResumeWorkExperienceFields,
} from 'lib/ai/extraction/schemas/resumeSchema';
import type {
  FieldDefinition,
  FieldType,
  SchemaConfig,
  SchemaGroup,
} from '../types';

const groupPriority = [
  'core',
  'profile',
  'contact',
  'currentStatus',
  'education',
  'workExperience',
  'projectExperience',
  'jobIntention',
  'selfEvaluation',
  'professional',
  'other',
];

const mapFieldType = (resumeType: ResumeFieldDefinition['type']): FieldType => {
  switch (resumeType) {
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
    case 'nested':
      return 'object';
    default:
      return 'text';
  }
};

const mapDisplayMode = (
  resumeDisplayMode?: ResumeFieldDefinition['displayMode']
): FieldDefinition['displayMode'] => {
  if (!resumeDisplayMode) return undefined;

  switch (resumeDisplayMode) {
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
  name: 1,
  currentPosition: 2,
  yearsOfExperience: 3,
  coreSkills: 4,
};

const mapFieldDefinition = (
  field: ResumeFieldDefinition,
  groupKey: string,
  isCoreField = false
): FieldDefinition => {
  let chipColor: FieldDefinition['chipColor'] = 'default';
  if (field.key === 'coreSkills') {
    chipColor = 'skill';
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
  ...ResumeCoreFields.map(field => mapFieldDefinition(field, 'core', true)),
  ...ResumeProfileFields.map(field => mapFieldDefinition(field, 'profile')),
  ...ResumeContactFields.map(field => mapFieldDefinition(field, 'contact')),
  ...ResumeCurrentStatusFields.map(field =>
    mapFieldDefinition(field, 'currentStatus')
  ),
  ...ResumeEducationFields.map(field => mapFieldDefinition(field, 'education')),
  ...ResumeWorkExperienceFields.map(field =>
    mapFieldDefinition(field, 'workExperience')
  ),
  ...ResumeProjectExperienceFields.map(field =>
    mapFieldDefinition(field, 'projectExperience')
  ),
  ...ResumeJobIntentionFields.map(field =>
    mapFieldDefinition(field, 'jobIntention')
  ),
  ...ResumeSelfEvaluationFields.map(field =>
    mapFieldDefinition(field, 'selfEvaluation')
  ),
  ...ResumeProfessionalFields.map(field =>
    mapFieldDefinition(field, 'professional')
  ),
];

const mapSchemaGroups = (): SchemaGroup[] =>
  ResumeSchemaGroups.map(group => ({
    key: group.key,
    label: group.label,
    order: groupPriority.indexOf(group.key) !== -1
      ? groupPriority.indexOf(group.key)
      : 999,
  }));

export const resumeDisplayConfig: SchemaConfig = {
  groups: mapSchemaGroups(),
  fieldDefinitions: mapAllFieldDefinitions(),
  groupPriority,
  theme: 'emerald',
};

export const resumeDisplayGroups = resumeDisplayConfig.groups;
export const resumeDisplayFieldDefinitions = resumeDisplayConfig.fieldDefinitions;
