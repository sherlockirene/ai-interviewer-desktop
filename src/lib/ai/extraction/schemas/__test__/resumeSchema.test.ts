// TDD Red Phase: Resume Schema Definition Tests
// Tests for Scheme C - Standardized Field Design

import { describe, expect, it } from 'vitest';
import {
  ResumeSchemaGroups,
  ResumeCoreFields,
  ResumeProfileFields,
  ResumeContactFields,
  ResumeCurrentStatusFields,
  ResumeEducationFields,
  ResumeWorkExperienceFields,
  ResumeProjectExperienceFields,
  ResumeJobIntentionFields,
  ResumeSelfEvaluationFields,
  ResumeProfessionalFields,
  getResumeFieldByKey,
  getResumeGroupByKey,
  getAllResumeFieldDefinitions,
  type ResumeSchema,
} from '../resumeSchema';

describe('Resume Schema Definition - Scheme C', () => {
  describe('Schema Groups Structure', () => {
    it('should have all 10 schema groups defined', () => {
      // Red test: Verify all schema groups exist
      expect(ResumeSchemaGroups).toHaveLength(10);

      const groupKeys = ResumeSchemaGroups.map(g => g.key);
      expect(groupKeys).toContain('core');
      expect(groupKeys).toContain('profile');
      expect(groupKeys).toContain('contact');
      expect(groupKeys).toContain('currentStatus');
      expect(groupKeys).toContain('education');
      expect(groupKeys).toContain('workExperience');
      expect(groupKeys).toContain('projectExperience');
      expect(groupKeys).toContain('jobIntention');
      expect(groupKeys).toContain('selfEvaluation');
      expect(groupKeys).toContain('professional');
    });

    it('should have correct display labels for each group', () => {
      const coreGroup = ResumeSchemaGroups.find(g => g.key === 'core');
      expect(coreGroup?.label).toBe('核心信息');

      const profileGroup = ResumeSchemaGroups.find(g => g.key === 'profile');
      expect(profileGroup?.label).toBe('个人信息');

      const contactGroup = ResumeSchemaGroups.find(g => g.key === 'contact');
      expect(contactGroup?.label).toBe('联系方式');

      const workGroup = ResumeSchemaGroups.find(g => g.key === 'workExperience');
      expect(workGroup?.label).toBe('工作经历');
    });
  });

  describe('Core Fields', () => {
    it('should define core fields with correct properties', () => {
      // Red test: Verify core fields exist
      const coreFields = ResumeCoreFields;

      const nameField = coreFields.find(f => f.key === 'name');
      expect(nameField).toBeDefined();
      expect(nameField?.label).toBe('姓名');
      expect(nameField?.type).toBe('text');
      expect(nameField?.required).toBe(true);

      const currentPositionField = coreFields.find(f => f.key === 'currentPosition');
      expect(currentPositionField?.label).toBe('当前职位');
      expect(currentPositionField?.type).toBe('text');

      const yearsOfExperienceField = coreFields.find(f => f.key === 'yearsOfExperience');
      expect(yearsOfExperienceField?.label).toBe('工作年限');
      expect(yearsOfExperienceField?.type).toBe('text');

      const coreSkillsField = coreFields.find(f => f.key === 'coreSkills');
      expect(coreSkillsField?.label).toBe('核心技能');
      expect(coreSkillsField?.type).toBe('array');
      expect(coreSkillsField?.displayMode).toBe('chips');
    });

    it('should have all core field keys defined', () => {
      const expectedKeys = ['name', 'currentPosition', 'yearsOfExperience', 'coreSkills'];
      const actualKeys = ResumeCoreFields.map(f => f.key);

      for (const key of expectedKeys) {
        expect(actualKeys).toContain(key);
      }
    });
  });

  describe('Profile Fields', () => {
    it('should define profile fields with correct types', () => {
      const profileFields = ResumeProfileFields;

      const genderField = profileFields.find(f => f.key === 'gender');
      expect(genderField?.label).toBe('性别');
      expect(genderField?.type).toBe('enum');
      expect(genderField?.options).toContain('男');
      expect(genderField?.options).toContain('女');

      const birthField = profileFields.find(f => f.key === 'dateOfBirth');
      expect(birthField?.type).toBe('date');
    });
  });

  describe('Work Experience Fields', () => {
    it('should define work experience fields', () => {
      const workFields = ResumeWorkExperienceFields;

      const companyField = workFields.find(f => f.key === 'companyName');
      expect(companyField?.label).toBe('公司名称');
      expect(companyField?.type).toBe('text');

      const durationField = workFields.find(f => f.key === 'workDuration');
      expect(durationField?.label).toBe('任职时间');
      expect(durationField?.type).toBe('text');

      const responsibilitiesField = workFields.find(f => f.key === 'responsibilities');
      expect(responsibilitiesField?.type).toBe('array');
      expect(responsibilitiesField?.displayMode).toBe('list');
    });
  });

  describe('Field Definition Properties', () => {
    it('should have all fields with required properties', () => {
      const allFields = [
        ...ResumeCoreFields,
        ...ResumeProfileFields,
        ...ResumeContactFields,
        ...ResumeCurrentStatusFields,
        ...ResumeEducationFields,
        ...ResumeWorkExperienceFields,
        ...ResumeProjectExperienceFields,
        ...ResumeJobIntentionFields,
        ...ResumeSelfEvaluationFields,
        ...ResumeProfessionalFields,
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
        ...ResumeCoreFields,
        ...ResumeProfileFields,
        ...ResumeContactFields,
        ...ResumeCurrentStatusFields,
        ...ResumeEducationFields,
        ...ResumeWorkExperienceFields,
        ...ResumeProjectExperienceFields,
        ...ResumeJobIntentionFields,
        ...ResumeSelfEvaluationFields,
        ...ResumeProfessionalFields,
      ];

      const arrayFields = allFields.filter(f => f.type === 'array');
      for (const field of arrayFields) {
        expect(field.displayMode).toBeDefined();
        expect(['chips', 'list', 'collapsible']).toContain(field.displayMode);
      }
    });
  });

  describe('Schema Type Safety', () => {
    it('should have TypeScript interface for ResumeSchema', () => {
      // Red test: Verify the schema object conforms to expected structure
      const sampleSchema: ResumeSchema = {
        groups: ResumeSchemaGroups,
        core: ResumeCoreFields,
        profile: ResumeProfileFields,
        contact: ResumeContactFields,
        currentStatus: ResumeCurrentStatusFields,
        education: ResumeEducationFields,
        workExperience: ResumeWorkExperienceFields,
        projectExperience: ResumeProjectExperienceFields,
        jobIntention: ResumeJobIntentionFields,
        selfEvaluation: ResumeSelfEvaluationFields,
        professional: ResumeProfessionalFields,
      };

      expect(sampleSchema.groups).toBeDefined();
      expect(sampleSchema.core).toBeDefined();
      expect(sampleSchema.profile).toBeDefined();
      expect(sampleSchema.workExperience).toBeDefined();
    });
  });

  describe('Field Lookup Utilities', () => {
    it('should provide function to find field by key', () => {
      // Test: field lookup utility should exist
      const field = getResumeFieldByKey('name');
      expect(field).toBeDefined();
      expect(field?.label).toBe('姓名');

      const notFound = getResumeFieldByKey('nonExistentField');
      expect(notFound).toBeUndefined();
    });

    it('should provide function to get group by key', () => {
      const group = getResumeGroupByKey('core');
      expect(group).toBeDefined();
      expect(group?.label).toBe('核心信息');

      const notFound = getResumeGroupByKey('invalidGroup');
      expect(notFound).toBeUndefined();
    });

    it('should provide function to get all field definitions', () => {
      const allFields = getAllResumeFieldDefinitions();
      expect(allFields.length).toBeGreaterThan(10); // At least 10+ fields

      // Should include fields from different groups
      const keys = allFields.map(f => f.key);
      expect(keys).toContain('name'); // core
      expect(keys).toContain('gender'); // profile
      expect(keys).toContain('email'); // contact
    });
  });
});
