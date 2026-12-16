// TDD Red Phase: Job Schema Definition Tests
// Tests for Scheme C - Standardized Field Design

import { describe, expect, it } from 'vitest';
import {
  JobSchemaGroups,
  JobCoreFields,
  JobLocationFields,
  JobCompensationFields,
  JobRequirementsFields,
  JobResponsibilitiesFields,
  JobBusinessFields,
  JobCompanyFields,
  JobProcessFields,
  JobPreferenceFields,
  getJobFieldByKey,
  getJobGroupByKey,
  getAllJobFieldDefinitions,
  type JobSchema,
} from '../jobSchema';

describe('Job Schema Definition - Scheme C', () => {
  describe('Schema Groups Structure', () => {
    it('should have all 9 schema groups defined', () => {
      // Red test: Verify all schema groups exist
      expect(JobSchemaGroups).toHaveLength(9);

      const groupKeys = JobSchemaGroups.map(g => g.key);
      expect(groupKeys).toContain('core');
      expect(groupKeys).toContain('location');
      expect(groupKeys).toContain('compensation');
      expect(groupKeys).toContain('requirements');
      expect(groupKeys).toContain('responsibilities');
      expect(groupKeys).toContain('business');
      expect(groupKeys).toContain('company');
      expect(groupKeys).toContain('process');
      expect(groupKeys).toContain('preference');
    });

    it('should have correct display labels for each group', () => {
      const coreGroup = JobSchemaGroups.find(g => g.key === 'core');
      expect(coreGroup?.label).toBe('核心信息');

      const requirementsGroup = JobSchemaGroups.find(g => g.key === 'requirements');
      expect(requirementsGroup?.label).toBe('任职要求');

      const responsibilitiesGroup = JobSchemaGroups.find(g => g.key === 'responsibilities');
      expect(responsibilitiesGroup?.label).toBe('岗位职责');
    });
  });

  describe('Core Fields', () => {
    it('should define core fields with correct properties', () => {
      const coreFields = JobCoreFields;

      const positionField = coreFields.find(f => f.key === 'position');
      expect(positionField).toBeDefined();
      expect(positionField?.label).toBe('职位名称');
      expect(positionField?.type).toBe('text');
      expect(positionField?.required).toBe(true);

      const companyField = coreFields.find(f => f.key === 'company');
      expect(companyField?.label).toBe('公司名称');
      expect(companyField?.type).toBe('text');
      expect(companyField?.required).toBe(true);

      const departmentField = coreFields.find(f => f.key === 'department');
      expect(departmentField?.label).toBe('所属部门');

      const levelField = coreFields.find(f => f.key === 'level');
      expect(levelField?.label).toBe('职级');
    });
  });

  describe('Requirements Fields', () => {
    it('should define requirements as array fields with collapsible display', () => {
      const requirementsFields = JobRequirementsFields;

      const hardRequirementsField = requirementsFields.find(f => f.key === 'hardRequirements');
      expect(hardRequirementsField?.label).toBe('硬性要求');
      expect(hardRequirementsField?.type).toBe('array');
      expect(hardRequirementsField?.displayMode).toBe('collapsible');

      const softRequirementsField = requirementsFields.find(f => f.key === 'softRequirements');
      expect(softRequirementsField?.label).toBe('软性要求');
      expect(softRequirementsField?.type).toBe('array');

      const skillsField = requirementsFields.find(f => f.key === 'requiredSkills');
      expect(skillsField?.label).toBe('技能要求');
      expect(skillsField?.type).toBe('array');
      expect(skillsField?.displayMode).toBe('chips');
    });
  });

  describe('Responsibilities Fields', () => {
    it('should define responsibilities with collapsible display', () => {
      const responsibilitiesFields = JobResponsibilitiesFields;

      const mainResponsibilitiesField = responsibilitiesFields.find(f => f.key === 'mainResponsibilities');
      expect(mainResponsibilitiesField?.label).toBe('主要职责');
      expect(mainResponsibilitiesField?.type).toBe('array');
      expect(mainResponsibilitiesField?.displayMode).toBe('collapsible');
    });
  });

  describe('Compensation Fields', () => {
    it('should define compensation fields', () => {
      const compensationFields = JobCompensationFields;

      const salaryField = compensationFields.find(f => f.key === 'salaryRange');
      expect(salaryField?.label).toBe('薪资范围');
      expect(salaryField?.type).toBe('text');

      const bonusField = compensationFields.find(f => f.key === 'bonus');
      expect(bonusField?.label).toBe('奖金/期权');
    });
  });

  describe('Field Definition Properties', () => {
    it('should have all fields with required properties', () => {
      const allFields = [
        ...JobCoreFields,
        ...JobLocationFields,
        ...JobCompensationFields,
        ...JobRequirementsFields,
        ...JobResponsibilitiesFields,
        ...JobBusinessFields,
        ...JobCompanyFields,
        ...JobProcessFields,
        ...JobPreferenceFields,
      ];

      for (const field of allFields) {
        expect(field.key).toBeDefined();
        expect(field.key.length).toBeGreaterThan(0);
        expect(field.label).toBeDefined();
        expect(field.label.length).toBeGreaterThan(0);
        expect(field.type).toBeDefined();
        expect(['text', 'array', 'enum', 'date', 'number', 'boolean', 'nested']).toContain(field.type);
      }
    });

    it('should have displayMode for array fields', () => {
      const allFields = [
        ...JobCoreFields,
        ...JobLocationFields,
        ...JobCompensationFields,
        ...JobRequirementsFields,
        ...JobResponsibilitiesFields,
        ...JobBusinessFields,
        ...JobCompanyFields,
        ...JobProcessFields,
        ...JobPreferenceFields,
      ];

      const arrayFields = allFields.filter(f => f.type === 'array');
      for (const field of arrayFields) {
        expect(field.displayMode).toBeDefined();
        expect(['chips', 'list', 'collapsible']).toContain(field.displayMode);
      }
    });
  });

  describe('Schema Type Safety', () => {
    it('should have TypeScript interface for JobSchema', () => {
      const sampleSchema: JobSchema = {
        groups: JobSchemaGroups,
        core: JobCoreFields,
        location: JobLocationFields,
        compensation: JobCompensationFields,
        requirements: JobRequirementsFields,
        responsibilities: JobResponsibilitiesFields,
        business: JobBusinessFields,
        company: JobCompanyFields,
        process: JobProcessFields,
        preference: JobPreferenceFields,
      };

      expect(sampleSchema.groups).toBeDefined();
      expect(sampleSchema.core).toBeDefined();
      expect(sampleSchema.requirements).toBeDefined();
      expect(sampleSchema.responsibilities).toBeDefined();
    });
  });

  describe('Field Lookup Utilities', () => {
    it('should provide function to find field by key', () => {
      const field = getJobFieldByKey('position');
      expect(field).toBeDefined();
      expect(field?.label).toBe('职位名称');

      const notFound = getJobFieldByKey('nonExistentField');
      expect(notFound).toBeUndefined();
    });

    it('should provide function to get group by key', () => {
      const group = getJobGroupByKey('core');
      expect(group).toBeDefined();
      expect(group?.label).toBe('核心信息');

      const notFound = getJobGroupByKey('invalidGroup');
      expect(notFound).toBeUndefined();
    });

    it('should provide function to get all field definitions', () => {
      const allFields = getAllJobFieldDefinitions();
      expect(allFields.length).toBeGreaterThan(10);

      const keys = allFields.map(f => f.key);
      expect(keys).toContain('position');
      expect(keys).toContain('company');
      expect(keys).toContain('requiredSkills');
    });
  });
});
