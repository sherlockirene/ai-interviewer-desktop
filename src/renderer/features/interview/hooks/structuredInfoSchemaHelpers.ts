// Structured interview-context field helpers using schema-driven definitions.
import type {
  ExtractedJobInfo,
  ExtractedResumeInfo,
} from 'shared/interview-context/types';
import { buildInterviewPromptContextFromExtractedInfo } from 'shared/interview-context/promptContext';
import {
  getAllResumeFieldDefinitions,
  type ResumeFieldDefinition,
} from 'lib/ai/extraction/schemas/resumeSchema';
import {
  getAllJobFieldDefinitions,
  type JobFieldDefinition,
} from 'lib/ai/extraction/schemas/jobSchema';

export type StructuredInfoTarget = 'resume' | 'job';
export type StructuredFieldKind = 'text' | 'list' | 'json';

export type DisplayMode = 'chips' | 'list' | 'collapsible' | 'paragraph';

export type StructuredFieldEntry = {
  key: string;
  label: string;
  kind: StructuredFieldKind;
  value: unknown;
  known: boolean;
  displayMode?: DisplayMode;
};

const mapFieldTypeToKind = (
  type: ResumeFieldDefinition['type'] | JobFieldDefinition['type']
): StructuredFieldKind => {
  return type === 'array' ? 'list' : 'text';
};

const mapDisplayMode = (
  mode?: ResumeFieldDefinition['displayMode']
): DisplayMode | undefined => {
  if (!mode) return undefined;
  return mode as DisplayMode;
};

export const FIELD_DISPLAY_RULES: Record<string, DisplayMode> = {
  skills: 'chips',
  core_skills: 'chips',
  strengths: 'chips',
  risks: 'chips',
  niceToHave: 'chips',
  tags: 'chips',
  keywords: 'chips',
  projects: 'list',
  'project-list': 'list',
  workExperience: 'list',
  education: 'list',
  responsibilities: 'collapsible',
  requirements: 'collapsible',
  constraints: 'collapsible',
  summary: 'paragraph',
  description: 'paragraph',
};

export const getDisplayMode = (
  key: string,
  value: unknown
): DisplayMode => {
  const ruleMode = FIELD_DISPLAY_RULES[key];
  if (ruleMode) {
    return ruleMode;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return 'chips';
    const stringValues = value.filter((v): v is string => typeof v === 'string');
    if (stringValues.length === 0) return 'chips';
    const avgLength =
      stringValues.reduce((sum, item) => sum + item.length, 0) / stringValues.length;

    if (avgLength <= 7) return 'chips';
    if (avgLength <= 35) return 'list';
    return 'collapsible';
  }

  return 'paragraph';
};

const formatUnknownLabel = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, char => char.toUpperCase());

interface SchemaFieldDefinition {
  key: string;
  label: string;
  kind: StructuredFieldKind;
  displayMode?: DisplayMode;
}

const getDefinitions = (target: StructuredInfoTarget): SchemaFieldDefinition[] => {
  if (target === 'resume') {
    return getAllResumeFieldDefinitions().map(field => ({
      key: field.key,
      label: field.label,
      kind: mapFieldTypeToKind(field.type),
      displayMode: mapDisplayMode(field.displayMode),
    }));
  }
  return getAllJobFieldDefinitions().map(field => ({
    key: field.key,
    label: field.label,
    kind: mapFieldTypeToKind(field.type),
    displayMode: mapDisplayMode(field.displayMode),
  }));
};

const isMeaningfulValue = (value: string | string[] | unknown): boolean => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return false;
    if (typeof value[0] === 'object' && value[0] !== null) {
      return value.some(item => item && typeof item === 'object' && Object.keys(item).length > 0);
    }
    return value.some(item => typeof item === 'string' && item.trim().length > 0);
  }
  return typeof value === 'string' && value.trim().length > 0;
};

const isObjectArray = (value: unknown): boolean => (
  Array.isArray(value) &&
  value.some(item => item && typeof item === 'object' && !Array.isArray(item))
);

const resolveEntryKind = (
  baseKind: StructuredFieldKind,
  value: unknown
): StructuredFieldKind => {
  if (value && typeof value === 'object') {
    if (!Array.isArray(value)) return 'json';
    if (isObjectArray(value)) return 'json';
  }
  return baseKind;
};

const normalizeValue = (
  kind: StructuredFieldKind,
  value: unknown
): unknown => {
  if (kind === 'json') {
    return JSON.stringify(value, null, 2);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return [];
    return (value as string[]).map(item => item.trim()).filter(Boolean);
  }
  return String(value).trim();
};

export const buildStructuredFieldEntries = (
  target: StructuredInfoTarget,
  info?: Record<string, unknown>
): StructuredFieldEntry[] => {
  const definitions = getDefinitions(target);
  const definitionMap = new Map(
    definitions.map(definition => [definition.key, definition])
  );
  const entries: StructuredFieldEntry[] = [];

  for (const definition of definitions) {
    const rawValue = info?.[definition.key];
    if (rawValue === undefined || !isMeaningfulValue(rawValue)) {
      continue;
    }
    const entryKind = resolveEntryKind(definition.kind, rawValue);
    entries.push({
      key: definition.key,
      label: definition.label,
      kind: entryKind,
      value: normalizeValue(entryKind, rawValue),
      known: true,
      displayMode: definition.displayMode ?? getDisplayMode(definition.key, rawValue),
    });
  }

  for (const [key, rawValue] of Object.entries(info ?? {})) {
    if (definitionMap.has(key) || !isMeaningfulValue(rawValue)) {
      continue;
    }
    entries.push({
      key,
      label: formatUnknownLabel(key),
      kind: resolveEntryKind(Array.isArray(rawValue) ? 'list' : 'text', rawValue),
      value: normalizeValue(
        resolveEntryKind(Array.isArray(rawValue) ? 'list' : 'text', rawValue),
        rawValue
      ),
      known: false,
      displayMode: getDisplayMode(key, rawValue),
    });
  }

  return entries;
};

export const serializeStructuredFieldValue = (
  value: unknown
) => (Array.isArray(value) ? value.join('\n') : String(value ?? ''));

export const parseStructuredFieldValue = (
  kind: StructuredFieldKind,
  value: string
) => {
  if (kind === 'json') {
    const trimmed = value.trim();
    if (!trimmed) return {};
    return JSON.parse(trimmed) as unknown;
  }
  if (kind === 'list') {
    return value
      .split('\n')
      .map(item => item.trim())
      .filter(Boolean);
  }
  return value.trim();
};

export const buildStructuredInfoFromEntries = (
  entries: StructuredFieldEntry[]
): Record<string, unknown> => {
  const nextInfo: Record<string, unknown> = {};

  for (const entry of entries) {
    const normalizedValue =
      entry.kind === 'json'
        ? entry.value
        : normalizeValue(entry.kind, entry.value);
    if (!isMeaningfulValue(normalizedValue)) {
      continue;
    }
    nextInfo[entry.key] = normalizedValue;
  }

  return nextInfo;
};

const formatPromptValue = (value: unknown) => {
  if (Array.isArray(value)) return value.join(' / ');
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value ?? '');
};

/** 委托共享入口生成上下文，避免持久化和运行时出现两套格式。 */
export const buildStructuredContextPrompt = (
  /** 当前需要生成上下文的简历或岗位目标。 */
  target: StructuredInfoTarget,
  /** 已完成清洗、准备注入后续请求的结构字段。 */
  info?: Record<string, unknown>
): string => buildInterviewPromptContextFromExtractedInfo(target, info);

export const buildStructuredCompactSummary = (
  target: StructuredInfoTarget,
  info?: Record<string, unknown>
): string => {
  const entries = buildStructuredFieldEntries(target, info);
  if (entries.length === 0) {
    return '';
  }

  return entries
    .slice(0, target === 'resume' ? 3 : 2)
    .map(entry => formatPromptValue(entry.value))
    .join(' · ');
};

export const buildStructuredGeneratedTitle = (input: {
  target: StructuredInfoTarget;
  info?: Record<string, unknown>;
  fallback?: string;
}): string | undefined => {
  const { target, info, fallback } = input;
  if (!info) {
    return fallback;
  }

  if (target === 'resume') {
    const name =
      typeof info.name === 'string'
        ? info.name.trim()
        : typeof info.candidateName === 'string'
          ? info.candidateName.trim()
          : '';
    const position =
      typeof info.targetPosition === 'string'
        ? info.targetPosition.trim()
        : typeof info.position === 'string'
          ? info.position.trim()
          : '';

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
  }

  const title =
    typeof info.title === 'string' ? info.title.trim() : '';
  const company =
    typeof info.company === 'string' ? info.company.trim() : '';

  if (title && company) {
    return `${title}@${company}`;
  }
  if (title) {
    return title;
  }
  return fallback;
};

export const buildResumeContextPromptFromInfo = (
  info?: ExtractedResumeInfo
) => buildStructuredContextPrompt('resume', info);

export const buildJobContextPromptFromInfo = (
  info?: ExtractedJobInfo
) => buildStructuredContextPrompt('job', info);
