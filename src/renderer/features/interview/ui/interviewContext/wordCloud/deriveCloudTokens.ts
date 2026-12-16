import {
  getJobGroupForField,
  getJobFieldByKey,
} from 'lib/ai/extraction/schemas/jobSchema';
import {
  getResumeGroupForField,
  getResumeFieldByKey,
} from 'lib/ai/extraction/schemas/resumeSchema';
import type { CloudEntity, CloudStructuredInfo, CloudToken } from './types';

const MAX_TOKEN_TEXT_LENGTH = 22;
const MAX_TOKENS = 44;

const normalizeTokenText = (value: string): string => {
  return value.trim().replace(/\s+/g, ' ');
};

const sanitizeTokenText = (value: string): string => {
  const normalized = normalizeTokenText(value);
  if (!normalized) {
    return '';
  }
  const keepTrailingSharp = /^[A-Za-z]#$/.test(normalized);
  const withoutHashDecorators = keepTrailingSharp
    ? normalized
    : normalized.replace(/^#+/u, '').replace(/#+$/u, '');
  const withoutBoundaryDecorators = withoutHashDecorators
    .replace(/^[|｜*~`"'“”‘’【】《》「」<>（）()，。！？；：、,.!?;:]+/gu, '')
    .replace(/[|｜*~`"'“”‘’【】《》「」<>（）()，。！？；：、,.!?;:]+$/gu, '');
  return normalizeTokenText(withoutBoundaryDecorators);
};

const sliceChars = (value: string, maxChars: number): string => {
  return Array.from(value).slice(0, maxChars).join('');
};

const KEY_VALUE_PAIR_REGEXP =
  /(?:^|\s)(?:[A-Za-z][\w-]{1,20}|[\u4e00-\u9fff]{1,12})\s*[:：]\s*([^:：\n]+?)(?=(?:\s+(?:[A-Za-z][\w-]{1,20}|[\u4e00-\u9fff]{1,12})\s*[:：])|$)/gu;

const TRAILING_KEYWORD_REGEXP =
  /(?:name|role|position|duration|description|experience|responsibilities|technologies)$/i;

const splitWithKeyValueAware = (value: string): string[] => {
  const values: string[] = [];
  for (const match of value.matchAll(KEY_VALUE_PAIR_REGEXP)) {
    const extracted = normalizeTokenText(match[1] ?? '');
    if (extracted) {
      values.push(extracted);
    }
  }
  if (values.length > 0) {
    return values;
  }
  return value
    .split(/[\n,，、;；|/·]+/g)
    .map(item => normalizeTokenText(item))
    .filter(Boolean);
};

const splitText = (value: string): string[] => {
  const normalized = normalizeTokenText(value);
  if (!normalized) {
    return [];
  }

  const pieces = splitWithKeyValueAware(normalized);

  return pieces;
};

const isValidToken = (value: string): boolean => {
  const text = sanitizeTokenText(value);
  if (!text) {
    return false;
  }
  if (text.includes('@')) {
    return false;
  }
  if (/[:：]/.test(text)) {
    return false;
  }
  if (/(?:\d[\s-]?){8,}/.test(text)) {
    return false;
  }
  if (
    /^[A-Za-z][A-Za-z0-9_-]{1,24}$/.test(text) &&
    TRAILING_KEYWORD_REGEXP.test(text)
  ) {
    return false;
  }
  if (!/[\p{L}\p{N}\u4e00-\u9fff]/u.test(text)) {
    return false;
  }
  const wordCount = text.split(/\s+/).length;
  const textLength = Array.from(text).length;
  if (textLength > 14) {
    return false;
  }
  if (wordCount >= 4 && textLength > 16) {
    return false;
  }
  if (/[。！？]/.test(text)) {
    return false;
  }
  if (
    textLength > 10 &&
    /[的了和并与及在将对]/.test(text) &&
    /[\u4e00-\u9fff]/.test(text)
  ) {
    return false;
  }
  if (textLength > 10 && /[0-9]/.test(text) && /[\u4e00-\u9fff]/.test(text)) {
    return false;
  }
  return true;
};

const inferSourceFromGroup = (
  entity: CloudEntity,
  fieldKey: string
): CloudToken['source'] => {
  const sourceByField = new Map<string, CloudToken['source']>([
    ['name', 'basic'],
    ['position', 'basic'],
    ['currentPosition', 'basic'],
    ['company', 'basic'],
    ['highestDegree', 'education'],
    ['degreeRequirement', 'education'],
    ['schoolLevel', 'education'],
    ['education', 'education'],
    ['coreSkills', 'skill'],
    ['requiredSkills', 'skill'],
    ['techStack', 'skill'],
    ['workExperience', 'work'],
    ['mainResponsibilities', 'work'],
    ['projectExperience', 'project'],
    ['niceToHave', 'project'],
  ]);

  const explicit = sourceByField.get(fieldKey);
  if (explicit) {
    return explicit;
  }

  const groupKey =
    entity === 'resume'
      ? getResumeGroupForField(fieldKey)?.key
      : getJobGroupForField(fieldKey)?.key;

  switch (groupKey) {
    case 'core':
      return 'basic';
    case 'education':
      return 'education';
    case 'requirements':
      return 'skill';
    case 'workExperience':
    case 'responsibilities':
      return 'work';
    case 'projectExperience':
      return 'project';
    case 'business':
    case 'preference':
      return 'project';
    case 'professional':
      return 'skill';
    default:
      if (fieldKey.toLowerCase().includes('skill')) {
        return 'skill';
      }
      if (
        fieldKey.toLowerCase().includes('education') ||
        fieldKey.toLowerCase().includes('degree')
      ) {
        return 'education';
      }
      if (
        fieldKey.toLowerCase().includes('project') ||
        fieldKey.toLowerCase().includes('nice')
      ) {
        return 'project';
      }
      if (
        fieldKey.toLowerCase().includes('work') ||
        fieldKey.toLowerCase().includes('responsibility')
      ) {
        return 'work';
      }
      return 'basic';
  }
};

const getFieldWeight = (entity: CloudEntity, fieldKey: string): number => {
  const keyWeight = new Map<string, number>([
    ['name', 4],
    ['position', 4],
    ['currentPosition', 3],
    ['company', 3],
    ['requiredSkills', 3],
    ['coreSkills', 3],
    ['highestDegree', 2],
    ['degreeRequirement', 2],
  ]);

  const explicit = keyWeight.get(fieldKey);
  if (explicit) {
    return explicit;
  }

  const field =
    entity === 'resume'
      ? getResumeFieldByKey(fieldKey)
      : getJobFieldByKey(fieldKey);
  if (field?.displayMode === 'chips') {
    return 3;
  }
  if (field?.type === 'array') {
    return 2;
  }
  return 1;
};

const getFieldConfidence = (entity: CloudEntity, fieldKey: string): number => {
  const field =
    entity === 'resume'
      ? getResumeFieldByKey(fieldKey)
      : getJobFieldByKey(fieldKey);
  if (field?.required) {
    return 0.95;
  }
  if (field?.displayMode === 'chips') {
    return 0.9;
  }
  return 0.8;
};

const getInputValues = (
  value: string | string[] | unknown
): string[] => {
  if (Array.isArray(value)) {
    const values: string[] = [];
    for (const item of value) {
      // Skip object items (education, workExperience, projectExperience as objects)
      if (typeof item === 'string') {
        values.push(...splitText(item));
      }
      // Object items are ignored for word cloud tokenization
    }
    return values;
  }
  if (typeof value === 'string') {
    return splitText(value);
  }
  // Non-string, non-array values are ignored
  return [];
};

const tokenScore = (token: CloudToken): number => {
  return token.weight * 10 + token.confidence;
};

export const deriveCloudTokens = (
  structuredInfo: CloudStructuredInfo,
  entity: CloudEntity
): CloudToken[] => {
  const tokenMap = new Map<string, CloudToken>();

  for (const [fieldKey, rawValue] of Object.entries(structuredInfo)) {
    const values = getInputValues(rawValue);
    if (values.length === 0) {
      continue;
    }

    const source = inferSourceFromGroup(entity, fieldKey);
    const baseWeight = getFieldWeight(entity, fieldKey);
    const confidence = getFieldConfidence(entity, fieldKey);

    for (const value of values) {
      const normalized = sanitizeTokenText(value);
      if (!isValidToken(normalized)) {
        continue;
      }
      const text = sliceChars(normalized, MAX_TOKEN_TEXT_LENGTH);
      if (!text) {
        continue;
      }
      const key = text.toLowerCase();
      const candidate: CloudToken = {
        text,
        weight: baseWeight,
        source,
        confidence,
        fieldKey,
      };

      const existing = tokenMap.get(key);
      if (!existing || tokenScore(candidate) > tokenScore(existing)) {
        tokenMap.set(key, candidate);
      }
    }
  }

  return [...tokenMap.values()]
    .sort((a, b) => tokenScore(b) - tokenScore(a))
    .slice(0, MAX_TOKENS);
};
