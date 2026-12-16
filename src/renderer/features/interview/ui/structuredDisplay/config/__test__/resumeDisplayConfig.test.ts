import { describe, expect, it } from 'vitest';
import { ResumeCoreFields, ResumeSchemaGroups } from 'lib/ai/extraction/schemas/resumeSchema';
import {
  resumeDisplayConfig,
  resumeDisplayFieldDefinitions,
  resumeDisplayGroups,
} from '../resumeDisplayConfig';

describe('resumeDisplayConfig', () => {
  it('includes schema groups, field definitions, priority, and theme', () => {
    expect(resumeDisplayConfig).toHaveProperty('groups');
    expect(resumeDisplayConfig).toHaveProperty('fieldDefinitions');
    expect(resumeDisplayConfig).toHaveProperty('groupPriority');
    expect(resumeDisplayConfig).toHaveProperty('theme');
    expect(resumeDisplayConfig.theme).toBe('emerald');
  });

  it('maps schema groups and priority order', () => {
    const groupKeys = resumeDisplayConfig.groups.map(group => group.key);

    for (const schemaGroup of ResumeSchemaGroups) {
      expect(groupKeys).toContain(schemaGroup.key);
      expect(
        resumeDisplayConfig.groups.find(group => group.key === schemaGroup.key)
      ).toMatchObject({
        label: schemaGroup.label,
      });
    }

    expect(resumeDisplayConfig.groupPriority).toEqual([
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
    ]);
  });

  it('maps schema field metadata with display settings', () => {
    const coreFieldKeys = resumeDisplayConfig.fieldDefinitions
      .filter(field => ResumeCoreFields.some(coreField => coreField.key === field.key))
      .map(field => field.key);

    for (const field of ResumeCoreFields) {
      expect(coreFieldKeys).toContain(field.key);
    }

    expect(
      resumeDisplayConfig.fieldDefinitions.find(field => field.key === 'name')
    ).toMatchObject({
      type: 'text',
      order: 1,
    });
    expect(
      resumeDisplayConfig.fieldDefinitions.find(field => field.key === 'coreSkills')
    ).toMatchObject({
      type: 'stringArray',
      displayMode: 'chips',
      chipColor: 'skill',
      order: 4,
      collapsibleThreshold: 3,
    });
  });

  it('re-exports groups and field definitions', () => {
    expect(resumeDisplayGroups).toEqual(resumeDisplayConfig.groups);
    expect(resumeDisplayFieldDefinitions).toEqual(
      resumeDisplayConfig.fieldDefinitions
    );
  });
});
