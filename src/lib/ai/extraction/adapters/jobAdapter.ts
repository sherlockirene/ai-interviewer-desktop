// Job Schema Adapter
// Converts AI response to schema-based ExtractedJobInfo

import type { ExtractedJobInfo } from 'shared/interview-context/types';
import {
  getAllJobFieldDefinitions,
} from '../schemas/jobSchema';

// Field name mappings for backward compatibility
const JOB_FIELD_MAPPINGS: Record<string, string> = {
  // Core field mappings
  title: 'position',
  jobTitle: 'position',
  role: 'position',
  companyName: 'company',
  employer: 'company',
  dept: 'department',
  team: 'department',
  jobLevel: 'level',
  grade: 'level',
  headcount: 'headcount',
  hc: 'headcount',
  openings: 'headcount',
  reportsTo: 'reportTo',
  manager: 'reportTo',
  directManager: 'reportTo',
  teamSize: 'subordinates',
  teamMembers: 'subordinates',

  // Location field mappings
  workLocation: 'location',
  city: 'location',
  workType: 'workMode',
  employmentType: 'workMode',
  workSchedule: 'workHours',
  remotePolicy: 'remotePolicy',
  startDate: 'startDate',
  onboardDate: 'startDate',

  // Compensation field mappings
  salary: 'salaryRange',
  pay: 'salaryRange',
  compensation: 'salaryRange',
  salaryStructure: 'salaryStructure',
  payStructure: 'salaryStructure',
  annualBonus: 'bonus',
  bonusInfo: 'bonus',
  benefits: 'benefits',
  perks: 'benefits',
  stock: 'stockOption',
  equity: 'stockOption',
  stockOption: 'stockOption',

  // Requirements field mappings
  exp: 'experienceRequirement',
  experience: 'experienceRequirement',
  expRequirement: 'experienceRequirement',
  edu: 'degreeRequirement',
  education: 'degreeRequirement',
  eduRequirement: 'degreeRequirement',
  school: 'schoolLevel',
  schoolRequirement: 'schoolLevel',
  skills: 'requiredSkills',
  requiredSkills: 'requiredSkills',
  // 原生 techStack 与任职技能是两个不同的质量契约字段，不能互相覆盖。
  techStack: 'techStack',
  hardReq: 'hardRequirements',
  mustHave: 'hardRequirements',
  mandatory: 'hardRequirements',
  softReq: 'softRequirements',
  niceToHave: 'softRequirements',

  // Responsibilities field mappings
  responsibilities: 'mainResponsibilities',
  duties: 'mainResponsibilities',
  tasks: 'dailyTasks',
  dailyWork: 'dailyTasks',
  scope: 'projectScope',
  collaboration: 'teamCollaboration',

  // Business field mappings
  domain: 'businessDomain',
  industry: 'businessDomain',
  product: 'productType',
  productCategory: 'productType',
  tech: 'techStack',
  technologies: 'techStack',
  system: 'architecture',
  systemArchitecture: 'architecture',
  technicalChallenges: 'challenges',

  // Company field mappings
  size: 'companySize',
  companyScale: 'companySize',
  stage: 'companyStage',
  companyType: 'companyStage',
  sector: 'companyIndustry',
  culture: 'companyCulture',
  values: 'companyCulture',
  funding: 'fundingInfo',
  fundingRound: 'fundingInfo',
  website: 'companyWebsite',

  // Interview field mappings
  interview: 'interviewProcess',
  interviewStages: 'interviewProcess',
  rounds: 'interviewRounds',
  interviewDuration: 'interviewTime',
  feedbackTime: 'decisionTimeline',
  decisionTime: 'decisionTimeline',

  // Preference field mappings
  preferred: 'preferredBackground',
  plus: 'niceToHave',
  bonus: 'niceToHave',
  traits: 'preferredTraits',
  desiredTraits: 'preferredTraits',
  urgency: 'urgencyLevel',
  priority: 'urgencyLevel',
};

// Fields that are arrays and should be merged
const ARRAY_MERGE_FIELDS: string[] = [
  'requiredSkills',
  'niceToHave',
  'techStack',
  'benefits',
];

// Fields that need deduplication
const DEDUPLICATE_FIELDS: string[] = [
  'requiredSkills',
  'niceToHave',
  'techStack',
  'hardRequirements',
  'softRequirements',
  'benefits',
  'mainResponsibilities',
  'interviewProcess',
];

/**
 * Normalize field key to schema field name
 */
const normalizeFieldKey = (key: string): string => {
  return JOB_FIELD_MAPPINGS[key] || key;
};

/**
 * Check if value is meaningful
 */
const isMeaningfulValue = (value: unknown): boolean => {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0 && value.some(isMeaningfulValue);
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
};

/**
 * Trim string value
 */
const trimValue = (value: unknown): unknown => {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(trimValue);
  return value;
};

/**
 * Deduplicate array values
 */
const deduplicateArray = (arr: unknown[]): unknown[] => {
  const seen = new Set<string>();
  return arr.filter(item => {
    const key = typeof item === 'string' ? item : JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/**
 * Merge two values
 */
const mergeValues = (existing: unknown, incoming: unknown, fieldKey: string): unknown => {
  if (!isMeaningfulValue(existing)) return incoming;
  if (!isMeaningfulValue(incoming)) return existing;

  if (ARRAY_MERGE_FIELDS.includes(fieldKey)) {
    if (Array.isArray(existing) && Array.isArray(incoming)) {
      const merged = [...existing, ...incoming];
      return deduplicateArray(merged);
    }
  }

  return existing;
};

/**
 * Transform raw AI response to schema-based structure
 */
export const adaptJobToSchema = (
  rawResponse: Record<string, unknown>
): Partial<ExtractedJobInfo> => {
  const result: Record<string, unknown> = {};

  for (const [rawKey, rawValue] of Object.entries(rawResponse)) {
    if (!isMeaningfulValue(rawValue)) continue;

    const normalizedKey = normalizeFieldKey(rawKey);
    const trimmedValue = trimValue(rawValue);

    if (result[normalizedKey] !== undefined) {
      result[normalizedKey] = mergeValues(result[normalizedKey], trimmedValue, normalizedKey);
    } else {
      result[normalizedKey] = trimmedValue;
    }
  }

  // Post-process: deduplicate array fields
  for (const fieldKey of DEDUPLICATE_FIELDS) {
    if (Array.isArray(result[fieldKey])) {
      result[fieldKey] = deduplicateArray(result[fieldKey] as unknown[]);
    }
  }

  return result as Partial<ExtractedJobInfo>;
};

/**
 * Build context prompt from schema-based extracted info
 */
export const buildJobContextPromptFromSchema = (
  info?: Partial<ExtractedJobInfo>
): string => {
  if (!info || Object.keys(info).length === 0) {
    return '';
  }

  const lines: string[] = ['岗位上下文'];

  // Get all field definitions for labels
  const fieldDefs = getAllJobFieldDefinitions();
  const fieldDefMap = new Map(fieldDefs.map(f => [f.key, f]));

  // Priority order for fields in prompt
  const priorityFields = [
    'position',
    'company',
    'department',
    'level',
    'location',
    'experienceRequirement',
    'requiredSkills',
    'hardRequirements',
    'mainResponsibilities',
  ];

  // Add priority fields first
  for (const key of priorityFields) {
    const value = info[key as keyof ExtractedJobInfo];
    if (!isMeaningfulValue(value)) continue;

    const fieldDef = fieldDefMap.get(key);
    const label = fieldDef?.label || key;
    const displayValue = Array.isArray(value) ? value.join(' / ') : String(value);
    lines.push(`- ${label}: ${displayValue}`);
  }

  // Add remaining fields
  for (const [key, value] of Object.entries(info)) {
    if (!isMeaningfulValue(value)) continue;
    if (priorityFields.includes(key)) continue;

    const fieldDef = fieldDefMap.get(key);
    const label = fieldDef?.label || key;
    const displayValue = Array.isArray(value) ? value.join(' / ') : String(value);
    lines.push(`- ${label}: ${displayValue}`);
  }

  return lines.join('\n');
};

/**
 * Build compact summary from schema-based info
 */
export const buildJobCompactSummaryFromSchema = (
  info?: Partial<ExtractedJobInfo>
): string => {
  if (!info) return '';

  const parts: string[] = [];

  // Position
  if (info.position) {
    parts.push(String(info.position));
  }

  // Company
  if (info.company) {
    parts.push(String(info.company));
  }

  // Location
  if (info.location) {
    parts.push(String(info.location));
  }

  // Key requirements
  if (info.experienceRequirement) {
    parts.push(String(info.experienceRequirement));
  }

  // Key skills
  if (info.requiredSkills && Array.isArray(info.requiredSkills) && info.requiredSkills.length > 0) {
    parts.push(info.requiredSkills.slice(0, 3).join('/'));
  }

  return parts.join(' · ');
};

/**
 * Generate title from schema-based info
 */
export const buildJobTitleFromSchema = (
  info?: Partial<ExtractedJobInfo>,
  fallback?: string
): string | undefined => {
  if (!info) return fallback;

  const position = String(info.position || '');
  const company = String(info.company || '');

  if (position && company) {
    return `${position}@${company}`;
  }
  if (position) {
    return position;
  }
  return fallback;
};

/**
 * Validate schema-based extracted info
 */
export const validateJobExtractedInfo = (
  info: Partial<ExtractedJobInfo>
): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];

  if (!info.position || String(info.position).trim().length === 0) {
    errors.push('position is required');
  }
  if (!info.company || String(info.company).trim().length === 0) {
    errors.push('company is required');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};
