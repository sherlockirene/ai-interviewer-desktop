// Resume Schema Adapter
// Converts AI response to schema-based ExtractedResumeInfo

import type { ExtractedResumeInfo } from 'shared/interview-context/types';
import {
  getAllResumeFieldDefinitions,
} from '../schemas/resumeSchema';

// Field name mappings for backward compatibility
// Maps legacy field names to schema field names
const RESUME_FIELD_MAPPINGS: Record<string, string> = {
  // Core field mappings
  candidateName: 'name',
  position: 'currentPosition',
  currentRole: 'currentPosition',
  currentJob: 'currentPosition',
  job_intention: 'targetPosition',
  targetRole: 'targetPosition',
  years: 'yearsOfExperience',
  workYears: 'yearsOfExperience',
  totalExperience: 'yearsOfExperience',
  core_skills: 'coreSkills',
  skills: 'coreSkills',
  techStack: 'coreSkills',

  // Profile field mappings
  birth: 'dateOfBirth',
  birthday: 'dateOfBirth',
  dob: 'dateOfBirth',
  age: 'age',
  sex: 'gender',
  city: 'location',
  currentCity: 'location',
  hometown: 'hometown',
  nativePlace: 'hometown',
  marriage: 'maritalStatus',

  // Contact field mappings
  phoneNumber: 'phone',
  mobile: 'phone',
  emailAddress: 'email',
  wechatId: 'wechat',
  weixin: 'wechat',

  // Current status mappings
  status: 'jobStatus',
  currentStatus: 'jobStatus',
  notice: 'noticePeriod',
  noticePeriod: 'noticePeriod',
  availability: 'availability',
  canJoinDate: 'availability',

  // Education field mappings
  edu: 'education',
  eduBackground: 'education',
  degree: 'highestDegree',
  maxDegree: 'highestDegree',
  schoolType: 'schoolLevel',
  schoolRanking: 'schoolLevel',

  // Work experience mappings
  work: 'workExperience',
  workHistory: 'workExperience',
  experience: 'workExperience',
  company: 'currentCompany',
  currentEmployer: 'currentCompany',
  employer: 'currentCompany',

  // Project experience mappings
  projects: 'projectExperience',
  projectList: 'projectExperience',
  projectHistory: 'projectExperience',

  // Job intention mappings
  expectedPosition: 'targetPosition',
  desiredPosition: 'targetPosition',
  expectedLocation: 'targetLocation',
  desiredCity: 'targetLocation',
  expectedSalary: 'expectedSalary',
  salaryExpectation: 'expectedSalary',
  desiredIndustry: 'targetIndustry',
  expectedIndustry: 'targetIndustry',
  workType: 'jobType',

  // Self evaluation mappings
  advantages: 'strengths',
  highlights: 'strengths',
  personalSummary: 'summary',
  bio: 'summary',
  introduction: 'summary',
  careerObjective: 'careerGoals',

  // Professional mappings
  certs: 'certifications',
  certificates: 'certifications',
  language: 'languages',
  languageSkills: 'languages',
};

// Fields that are arrays and should be merged
const ARRAY_MERGE_FIELDS: string[] = [
  'coreSkills',
  'strengths',
  'languages',
];

/** 适配器层需要保持历史业务行为的去重字段；公共质量清洗器不做通用去重。 */
const DEDUPLICATE_FIELDS: string[] = [
  'coreSkills',
  'strengths',
  'languages',
  'certifications',
  'projectExperience',
  'projects',
  'awards',
  'publications',
  'patents',
];

/**
 * Normalize field key to schema field name
 */
const normalizeFieldKey = (key: string): string => {
  return RESUME_FIELD_MAPPINGS[key] || key;
};

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const GROUPED_OBJECT_KEYS = new Set([
  'coreInfo',
  'personalInfo',
  'contactInfo',
  'jobIntention',
  'professionalSkills',
]);

/**
 * Check if value is a meaningful non-empty value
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
 * Merge two values, handling arrays specially
 */
const mergeValues = (existing: unknown, incoming: unknown, fieldKey: string): unknown => {
  // If no existing value, return incoming
  if (!isMeaningfulValue(existing)) return incoming;
  if (!isMeaningfulValue(incoming)) return existing;

  // For mergeable array fields, combine and deduplicate
  if (ARRAY_MERGE_FIELDS.includes(fieldKey)) {
    if (Array.isArray(existing) && Array.isArray(incoming)) {
      const merged = [...existing, ...incoming];
      return deduplicateArray(merged);
    }
  }

  // Default: prefer existing value (assumes normalized field has priority)
  return existing;
};

// Parse work experience entry string to extract structured info
// Supports formats like:
// - "公司名称 | 职位 | 2020-2023 | 部门"
// - "公司名称 - 职位 (2020-2023)"
// - "公司名称 | 职位 | 2020.01-2023.06"
const parseWorkExperienceString = (entry: string): {
  company?: string;
  position?: string;
  duration?: string;
  department?: string;
} => {
  const result: ReturnType<typeof parseWorkExperienceString> = {};

  // Try common separators
  const separators = [' | ', ' - ', ' / ', '，', ', ', '\t'];
  let parts: string[] = [];

  for (const sep of separators) {
    if (entry.includes(sep)) {
      parts = entry.split(sep).map(p => p.trim()).filter(Boolean);
      break;
    }
  }

  // If no separator found, try to extract using patterns
  if (parts.length === 0) {
    // Pattern: company - position (duration)
    const match = entry.match(/^(.+?)\s*[-–]\s*(.+?)(?:\s*\(([^)]+)\))?$/);
    if (match) {
      parts = [match[1], match[2], match[3]].filter(Boolean) as string[];
    } else {
      parts = [entry];
    }
  }

  // Assign parts based on position and content patterns
  if (parts.length >= 1) {
    result.company = parts[0];
  }
  if (parts.length >= 2) {
    result.position = parts[1];
  }

  // Find duration pattern (contains year or present/至今)
  const durationPattern = /(\d{4}[./\-]\d{1,2}|\d{4}[./\-]至今|\d{4}[./\-]present|\d{4}[./\-]\d{4}|至今|present)/i;
  for (let i = 2; i < parts.length; i++) {
    const part = parts[i];
    if (durationPattern.test(part) && !result.duration) {
      result.duration = part;
    } else if (!result.department && !durationPattern.test(part)) {
      result.department = part;
    }
  }

  return result;
};
export const adaptResumeToSchema = (
  rawResponse: Record<string, unknown>
): Partial<ExtractedResumeInfo> => {
  const result: Record<string, unknown> = {};
  const assignField = (rawKey: string, rawValue: unknown) => {
    if (!isMeaningfulValue(rawValue)) return;
    const normalizedKey = normalizeFieldKey(rawKey);
    const trimmedValue = trimValue(rawValue);

    if (result[normalizedKey] !== undefined) {
      result[normalizedKey] = mergeValues(
        result[normalizedKey],
        trimmedValue,
        normalizedKey
      );
      return;
    }
    result[normalizedKey] = trimmedValue;
  };

  // Separate fields into mapped (legacy) and unmapped (new/native)
  const entries = Object.entries(rawResponse);
  const unmappedFields = entries.filter(([key]) => !RESUME_FIELD_MAPPINGS[key]);
  const mappedFields = entries.filter(([key]) => RESUME_FIELD_MAPPINGS[key]);

  // Process unmapped fields first (new/native fields have priority)
  for (const [rawKey, rawValue] of [...unmappedFields, ...mappedFields]) {
    if (!isMeaningfulValue(rawValue)) continue;

    if (GROUPED_OBJECT_KEYS.has(rawKey) && isObjectRecord(rawValue)) {
      for (const [nestedKey, nestedValue] of Object.entries(rawValue)) {
        assignField(nestedKey, nestedValue);
      }
      continue;
    }

    if (rawKey === 'selfEvaluation') {
      if (Array.isArray(rawValue)) {
        assignField('strengths', rawValue);
        continue;
      }
      if (typeof rawValue === 'string') {
        assignField('summary', rawValue);
        continue;
      }
      if (isObjectRecord(rawValue)) {
        for (const [nestedKey, nestedValue] of Object.entries(rawValue)) {
          assignField(nestedKey, nestedValue);
        }
        continue;
      }
    }

    assignField(rawKey, rawValue);
  }

  // Post-process: deduplicate array fields
  for (const fieldKey of DEDUPLICATE_FIELDS) {
    if (Array.isArray(result[fieldKey])) {
      result[fieldKey] = deduplicateArray(result[fieldKey] as unknown[]);
    }
  }

  // Post-process: extract current work details from workExperience array
  const workExperience = result.workExperience;
  if (Array.isArray(workExperience) && workExperience.length > 0) {
    const firstEntry = workExperience[0];

    // If first entry is a string, it's likely a formatted work entry
    if (typeof firstEntry === 'string' && firstEntry.trim()) {
      const parsed = parseWorkExperienceString(firstEntry);

      if (parsed.company && !result.currentCompany) {
        result.currentCompany = parsed.company;
      }
      if (parsed.position && !result.workPosition) {
        result.workPosition = parsed.position;
      }
      if (parsed.duration && !result.workDuration) {
        result.workDuration = parsed.duration;
      }
      if (parsed.department && !result.workDepartment) {
        result.workDepartment = parsed.department;
      }
    }
    // If first entry is an object, extract fields directly
    else if (typeof firstEntry === 'object' && firstEntry !== null) {
      const entry = firstEntry as Record<string, string>;

      // Try multiple field name variants
      const company = entry.company || entry.employer || entry.organization || entry.org || entry.companyName;
      const position = entry.position || entry.role || entry.jobTitle || entry.title || entry.job;
      const duration = entry.duration || entry.time || entry.period || entry.workTime || entry.dateRange;
      const department = entry.department || entry.dept || entry.team || entry.division;

      if (company && !result.currentCompany) {
        result.currentCompany = company;
      }
      if (position && !result.workPosition) {
        result.workPosition = position;
      }
      if (duration && !result.workDuration) {
        result.workDuration = duration;
      }
      if (department && !result.workDepartment) {
        result.workDepartment = department;
      }
    }
  }

  return result as Partial<ExtractedResumeInfo>;
};

/**
 * Build context prompt from schema-based extracted info
 */
export const buildResumeContextPromptFromSchema = (
  info?: Partial<ExtractedResumeInfo>
): string => {
  if (!info || Object.keys(info).length === 0) {
    return '';
  }

  const lines: string[] = ['候选人上下文'];

  // Get all field definitions for labels
  const fieldDefs = getAllResumeFieldDefinitions();
  const fieldDefMap = new Map(fieldDefs.map(f => [f.key, f]));

  // Priority order for fields in prompt
  const priorityFields = [
    'name',
    'currentPosition',
    'yearsOfExperience',
    'coreSkills',
    'targetPosition',
    'education',
    'workExperience',
  ];

  // Add priority fields first
  for (const key of priorityFields) {
    const value = info[key as keyof ExtractedResumeInfo];
    if (!isMeaningfulValue(value)) continue;

    const fieldDef = fieldDefMap.get(key);
    const label = fieldDef?.label || key;
    const displayValue = Array.isArray(value) ? value.join(' / ') : String(value);
    lines.push(`- ${label}: ${displayValue}`);
  }

  // Add remaining fields
  for (const [key, value] of Object.entries(info)) {
    if (!isMeaningfulValue(value)) continue;
    if (priorityFields.includes(key)) continue; // Skip already added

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
export const buildResumeCompactSummaryFromSchema = (
  info?: Partial<ExtractedResumeInfo>
): string => {
  if (!info) return '';

  const parts: string[] = [];

  // Name
  if (info.name) {
    parts.push(String(info.name));
  }

  // Position info
  if (info.currentPosition) {
    parts.push(String(info.currentPosition));
  } else if (info.targetPosition) {
    parts.push(String(info.targetPosition));
  }

  // Experience
  if (info.yearsOfExperience) {
    parts.push(String(info.yearsOfExperience));
  }

  // Key skills (limit to 3)
  if (info.coreSkills && Array.isArray(info.coreSkills) && info.coreSkills.length > 0) {
    parts.push(info.coreSkills.slice(0, 3).join('/'));
  }

  return parts.join(' · ');
};

/**
 * Generate title from schema-based info
 */
export const buildResumeTitleFromSchema = (
  info?: Partial<ExtractedResumeInfo>,
  fallback?: string
): string | undefined => {
  if (!info) return fallback;

  const name = String(info.name || '');
  const position = String(info.currentPosition || info.targetPosition || '');

  if (name && position) {
    return `${name} · ${position}`;
  }
  if (name) {
    return `${name}简历`;
  }
  if (position) {
    return `${position}候选人`;
  }
  return fallback;
};

/**
 * Validate schema-based extracted info
 */
export const validateResumeExtractedInfo = (
  info: Partial<ExtractedResumeInfo>
): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];

  // Required fields check
  if (!info.name || String(info.name).trim().length === 0) {
    errors.push('name is required');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};
