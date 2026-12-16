import { describe, expect, it } from 'vitest';
import { JobCoreFields, JobSchemaGroups } from 'lib/ai/extraction/schemas/jobSchema';
import {
  jobDisplayConfig,
  jobDisplayFieldDefinitions,
  jobDisplayGroups,
} from '../jobDisplayConfig';

describe('jobDisplayConfig', () => {
  it('includes schema groups, field definitions, priority, and theme', () => {
    expect(jobDisplayConfig).toHaveProperty('groups');
    expect(jobDisplayConfig).toHaveProperty('fieldDefinitions');
    expect(jobDisplayConfig).toHaveProperty('groupPriority');
    expect(jobDisplayConfig).toHaveProperty('theme');
    expect(jobDisplayConfig.theme).toBe('blue');
  });

  it('maps schema groups and priority order', () => {
    const groupKeys = jobDisplayConfig.groups.map(group => group.key);

    for (const schemaGroup of JobSchemaGroups) {
      expect(groupKeys).toContain(schemaGroup.key);
      expect(
        jobDisplayConfig.groups.find(group => group.key === schemaGroup.key)
      ).toMatchObject({
        label: schemaGroup.label,
      });
    }

    expect(jobDisplayConfig.groupPriority).toEqual([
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
    ]);
  });

  it('maps schema field metadata with display settings', () => {
    const coreFieldKeys = jobDisplayConfig.fieldDefinitions
      .filter(field => JobCoreFields.some(coreField => coreField.key === field.key))
      .map(field => field.key);

    for (const field of JobCoreFields) {
      expect(coreFieldKeys).toContain(field.key);
    }

    expect(
      jobDisplayConfig.fieldDefinitions.find(field => field.key === 'position')
    ).toMatchObject({
      type: 'text',
      order: 1,
    });
    expect(
      jobDisplayConfig.fieldDefinitions.find(field => field.key === 'requiredSkills')
    ).toMatchObject({
      type: 'stringArray',
      displayMode: 'chips',
      chipColor: 'requirement',
      collapsibleThreshold: 3,
    });
  });

  it('re-exports groups and field definitions', () => {
    expect(jobDisplayGroups).toEqual(jobDisplayConfig.groups);
    expect(jobDisplayFieldDefinitions).toEqual(jobDisplayConfig.fieldDefinitions);
  });
});
