// Maps extracted structured data plus schema metadata into the shared DisplayModel.
import i18next from 'i18next';
import type {
  DisplayChipField,
  DisplayColorScheme,
  DisplayField,
  DisplayModel,
  DisplaySection,
  DisplayTableField,
  DisplayTextVariant,
  DisplayTimelineFormat,
} from '../DisplayModel';
import type {
  FieldDefinition,
  SchemaConfig,
} from '../../../features/interview/ui/structuredDisplay/types';

type GroupField = {
  key: string;
  value: unknown;
  definition?: FieldDefinition;
};

type MapExtractedInfoToDisplayModelInput = {
  data: Record<string, unknown>;
  config: SchemaConfig;
};

const MAX_EXTRACTED_INFO_UNWRAP_DEPTH = 4;

const TIME_KEYS = [
  'duration',
  'startDate',
  'endDate',
  'graduationYear',
  'date',
  'period',
  'time',
  'year',
  'workDuration',
];

const isMeaningfulValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
};

const formatUnknownLabel = (key: string) => key;

const isObjectArray = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) &&
  value.every(item => item && typeof item === 'object' && !Array.isArray(item));

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string');

const canRenderAsTimeline = (items: Record<string, unknown>[]): boolean => {
  if (items.length === 0) return false;

  const sampleSize = Math.min(3, items.length);
  for (let i = 0; i < sampleSize; i++) {
    const keys = Object.keys(items[i]);
    if (
      keys.some(key =>
        TIME_KEYS.some(timeKey =>
          key.toLowerCase().includes(timeKey.toLowerCase())
        )
      )
    ) {
      return true;
    }
  }

  return false;
};

const guessTimelineFormat = (items: Record<string, unknown>[]): DisplayTimelineFormat => {
  const sample = items[0] ?? {};
  const keys = Object.keys(sample);

  const title =
    keys.find(key =>
      [
        'companyName',
        'company',
        'school',
        'projectName',
        'name',
        'position',
        'workPosition',
      ].includes(key)
    ) ??
    keys[0] ??
    'name';

  const period = keys.find(key =>
    TIME_KEYS.some(timeKey =>
      key.toLowerCase().includes(timeKey.toLowerCase())
    )
  );

  const subtitle =
    keys.find(key =>
      ['degree', 'major', 'department', 'role', 'title'].includes(key)
    ) ?? undefined;

  let description =
    keys.find(key =>
      ['responsibilities', 'description', 'achievements'].includes(key)
    ) ?? undefined;
  if (!description && subtitle === 'degree' && keys.includes('major')) {
    description = 'major';
  }
  if (!description && subtitle === 'major' && keys.includes('degree')) {
    description = 'degree';
  }

  return { title, subtitle, period, description };
};

const normalizeGroupTitle = (groupKey: string, fallback: string): string => {
  if (groupKey === 'other') {
    return i18next.t('display.otherInfo', {
      ns: 'interview',
      defaultValue: 'Other Information',
    });
  }

  return fallback;
};

const getColorScheme = (
  field: FieldDefinition | undefined,
  theme: SchemaConfig['theme']
): DisplayColorScheme => {
  if (field?.chipColor === 'skill') return 'skill';
  if (field?.chipColor === 'requirement') {
    return 'requirement';
  }

  return 'tag';
};

const toTextValue = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(item => String(item)).join(', ');
  }
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .map(([key, item]) => `${key}: ${String(item)}`)
      .join(' | ');
  }

  return '';
};

const toColumns = (value: Record<string, unknown>): DisplayTableField['columns'] =>
  Object.keys(value).map(column => ({
    key: column,
    header: formatUnknownLabel(column),
  }));

const flattenObjectToLines = (
  value: Record<string, unknown>,
  prefix = ''
): string[] => {
  const lines: string[] = [];
  for (const [key, item] of Object.entries(value)) {
    const lineKey = prefix ? `${prefix}.${key}` : key;
    if (item === null || item === undefined) {
      continue;
    }
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        lines.push(`${lineKey}: ${trimmed}`);
      }
      continue;
    }
    if (typeof item === 'number' || typeof item === 'boolean') {
      lines.push(`${lineKey}: ${String(item)}`);
      continue;
    }
    if (Array.isArray(item)) {
      if (item.length === 0) continue;
      const serialized = item.every(entry =>
        typeof entry === 'string' ||
        typeof entry === 'number' ||
        typeof entry === 'boolean'
      )
        ? item.map(entry => String(entry)).join(', ')
        : JSON.stringify(item);
      lines.push(`${lineKey}: ${serialized}`);
      continue;
    }
    if (typeof item === 'object') {
      lines.push(...flattenObjectToLines(item as Record<string, unknown>, lineKey));
    }
  }
  return lines;
};

const shouldRenderObjectAsList = (value: Record<string, unknown>): boolean => {
  const keys = Object.keys(value);
  if (keys.length === 0) return false;
  if (keys.length > 4) return true;

  return keys.some(key => {
    const item = value[key];
    if (item === null || item === undefined) return false;
    if (Array.isArray(item)) return true;
    return typeof item === 'object';
  });
};

const unwrapExtractedInfoPayload = (data: Record<string, unknown>) => {
  let current: Record<string, unknown> = data;
  let depth = 0;
  while (depth < MAX_EXTRACTED_INFO_UNWRAP_DEPTH) {
    const keys = Object.keys(current);
    if (keys.length !== 1 || keys[0] !== 'extractedInfo') {
      break;
    }
    const nested = current.extractedInfo;
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) {
      break;
    }
    current = nested as Record<string, unknown>;
    depth += 1;
  }
  return current;
};

const toDisplayField = (
  field: GroupField,
  groupKey: string,
  theme: SchemaConfig['theme']
): DisplayField => {
  const label = field.definition?.label ?? formatUnknownLabel(field.key);
  const threshold = field.definition?.collapsibleThreshold ?? 3;

  if (isStringArray(field.value)) {
    if (field.definition?.displayMode === 'collapsible') {
      return {
        key: field.key,
        label,
        kind: 'collapsible',
        value: field.value,
        collapsibleThreshold: threshold,
      };
    }

    if (
      field.definition?.displayMode === 'list' ||
      field.definition?.displayMode === 'text'
    ) {
      return {
        key: field.key,
        label,
        kind: 'list',
        value: field.value,
        collapsibleThreshold: threshold,
      };
    }

    const chipField: DisplayChipField = {
      key: field.key,
      label,
      kind: 'chips',
      value: field.value,
      colorScheme: getColorScheme(field.definition, theme),
    };
    return chipField;
  }

  if (isObjectArray(field.value)) {
    if (canRenderAsTimeline(field.value)) {
      return {
        key: field.key,
        label,
        kind: 'timeline',
        value: field.value,
        format: guessTimelineFormat(field.value),
      };
    }

    return {
      key: field.key,
      label,
      kind: 'table',
      value: field.value,
      columns: toColumns(field.value[0] ?? {}),
    };
  }

  if (field.value && typeof field.value === 'object' && !Array.isArray(field.value)) {
    const objectValue = field.value as Record<string, unknown>;
    if (shouldRenderObjectAsList(objectValue)) {
      return {
        key: field.key,
        label,
        kind: 'list',
        value: flattenObjectToLines(objectValue),
        collapsibleThreshold: threshold,
      };
    }
    return {
      key: field.key,
      label,
      kind: 'table',
      value: [objectValue],
      columns: toColumns(objectValue),
    };
  }

  const textVariant: DisplayTextVariant =
    groupKey === 'core' ? 'subtitle' : 'body';

  return {
    key: field.key,
    label,
    kind: 'text',
    value: toTextValue(field.value),
    textVariant,
  };
};

/**
 * Converts extraction output plus schema metadata into the shared DisplayModel.
 */
export const mapExtractedInfoToDisplayModel = ({
  data,
  config,
}: MapExtractedInfoToDisplayModelInput): DisplayModel => {
  const normalizedData = unwrapExtractedInfoPayload(data);
  const meaningfulEntries = Object.entries(normalizedData).filter(([, value]) =>
    isMeaningfulValue(value)
  );

  const fieldDefMap = new Map(
    config.fieldDefinitions.map(definition => [definition.key, definition])
  );
  const groupLabelMap = new Map(
    config.groups.map(group => [group.key, group.label])
  );

  const groupedFields = new Map<string, GroupField[]>();
  for (const group of config.groups) {
    groupedFields.set(group.key, []);
  }
  groupedFields.set('other', []);

  for (const [key, value] of meaningfulEntries) {
    const definition = fieldDefMap.get(key);
    const groupKey = definition?.group ?? 'other';
    const group = groupedFields.get(groupKey) ?? groupedFields.get('other');
    group?.push({ key, value, definition });
  }

  const sortedGroupKeys = Array.from(groupedFields.keys()).sort((left, right) => {
    const leftIndex = config.groupPriority.indexOf(left);
    const rightIndex = config.groupPriority.indexOf(right);
    if (leftIndex === -1 && rightIndex === -1) return 0;
    if (leftIndex === -1) return 1;
    if (rightIndex === -1) return -1;
    return leftIndex - rightIndex;
  });

  const sections: DisplaySection[] = [];

  for (const groupKey of sortedGroupKeys) {
    const fields = groupedFields.get(groupKey) ?? [];
    if (fields.length === 0) continue;

    const sortedFields = [...fields].sort((left, right) => {
      const leftOrder = left.definition?.order ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = right.definition?.order ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    });

    sections.push({
      key: groupKey,
      title: normalizeGroupTitle(
        groupKey,
        groupLabelMap.get(groupKey) ?? groupKey
      ),
      fields: sortedFields.map(field =>
        toDisplayField(field, groupKey, config.theme)
      ),
    });
  }

  return {
    theme: config.theme,
    sections,
  };
};
