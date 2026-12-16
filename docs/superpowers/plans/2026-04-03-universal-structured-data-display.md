# Universal Structured Data Display Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a universal layout system that can render any AI-extracted structured data (primitives, arrays, nested objects) without schema knowledge, using table layout by default and timeline for chronological data.

**Architecture:** Runtime type detection drives layout selection. Object arrays automatically render as timeline if they contain time-related fields, otherwise as nested tables. Recursive depth limited to 2 levels. Mixed translation: known fields use Chinese labels, unknown fields use formatted English keys.

**Tech Stack:** TypeScript, React, Tailwind CSS, Vitest

---

## File Structure

**New Files:**
- `src/renderer/features/interview/ui/smartLayout/types.ts` - Type definitions
- `src/renderer/features/interview/ui/smartLayout/detectValueType.ts` - Type detection
- `src/renderer/features/interview/ui/smartLayout/UniversalLayout.tsx` - Main entry
- `src/renderer/features/interview/ui/smartLayout/TableLayout.tsx` - Table rendering
- `src/renderer/features/interview/ui/smartLayout/TimelineLayout.tsx` - Timeline for chronological data
- `src/renderer/features/interview/ui/smartLayout/ObjectTable.tsx` - Object recursive renderer
- `src/renderer/features/interview/ui/smartLayout/FieldLabel.tsx` - Translation helper

**Modified Files:**
- `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx` - Use UniversalLayout
- `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx` - Use UniversalLayout
- `src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts` - Support object arrays

**Deprecated (to be removed after migration):**
- `ChipsLayout.tsx`, `ListLayout.tsx`, `TextLayout.tsx`, `CollapsibleLayout.tsx`

---

## Task 1: Type Detection System

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/types.ts`
- Create: `src/renderer/features/interview/ui/smartLayout/detectValueType.ts`
- Create: `src/renderer/features/interview/ui/smartLayout/renderValue.ts`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/detectValueType.test.ts`

**Context:**
Runtime type detection is the foundation. Must handle all value types: null, undefined, string, number, boolean, string array, object array, single object.

**Steps:**

- [ ] **Step 1: Write type definitions**

```typescript
// types.ts
export type FieldType =
  | 'empty'
  | 'text'
  | 'number'
  | 'boolean'
  | 'stringArray'
  | 'objectArray'
  | 'object';

export interface FieldEntry {
  key: string;
  value: unknown;
  type: FieldType;
}

// Props type for UniversalLayout - uses unknown to support any structure
export type UniversalLayoutData = Record<string, unknown>;
```

- [ ] **Step 2: Write failing test**

```typescript
// __test__/detectValueType.test.ts
import { describe, expect, it } from 'vitest';
import { detectValueType } from '../detectValueType';

describe('detectValueType', () => {
  it('detects primitives', () => {
    expect(detectValueType('text')).toBe('text');
    expect(detectValueType(123)).toBe('number');
    expect(detectValueType(true)).toBe('boolean');
  });

  it('detects empty values', () => {
    expect(detectValueType(null)).toBe('empty');
    expect(detectValueType(undefined)).toBe('empty');
    expect(detectValueType([])).toBe('empty');
  });

  it('detects string array', () => {
    expect(detectValueType(['a', 'b'])).toBe('stringArray');
  });

  it('detects object array', () => {
    expect(detectValueType([{ a: 1 }, { b: 2 }])).toBe('objectArray');
  });

  it('detects single object', () => {
    expect(detectValueType({ key: 'value' })).toBe('object');
  });

  it('handles mixed arrays by first item', () => {
    // Arrays with first item string treated as stringArray
    expect(detectValueType(['string', 123])).toBe('stringArray');
  });

  it('handles arrays with null items', () => {
    expect(detectValueType([null, { a: 1 }])).toBe('objectArray');
  });
});
```

Run: `npm test -- --run src/renderer/features/interview/ui/smartLayout/__test__/detectValueType.test.ts`
Expected: FAIL - detectValueType not defined

- [ ] **Step 3: Implement detectValueType**

```typescript
// detectValueType.ts
import type { FieldType } from './types';

export const detectValueType = (value: unknown): FieldType => {
  if (value === null || value === undefined) return 'empty';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';

  if (Array.isArray(value)) {
    if (value.length === 0) return 'empty';
    // Check first non-null item
    const firstItem = value.find(item => item !== null && item !== undefined);
    if (firstItem === undefined) return 'empty';
    if (typeof firstItem === 'object') return 'objectArray';
    return 'stringArray';
  }

  if (typeof value === 'object') return 'object';

  return 'text';
};
```

- [ ] **Step 4: Create renderValue module**

```typescript
// renderValue.ts
import type React from 'react';
import type { FieldType } from './types';
import { detectValueType } from './detectValueType';
import { ObjectTable } from './ObjectTable';

const MAX_DEPTH = 2;

export const renderValue = (
  value: unknown,
  depth: number
): React.ReactNode => {
  const type = detectValueType(value);

  switch (type) {
    case 'text':
      return value as string;
    case 'number':
      return String(value);
    case 'boolean':
      return value ? '是' : '否';
    case 'stringArray':
      return (value as string[]).join(', ');
    case 'object':
      if (depth >= MAX_DEPTH) {
        return JSON.stringify(value);
      }
      return <ObjectTable data={value as Record<string, unknown>} depth={depth} />;
    default:
      return String(value);
  }
};
```

- [ ] **Step 5: Run tests**

Run: `npm test -- --run src/renderer/features/interview/ui/smartLayout/__test__/detectValueType.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/
git commit -m "feat: add type detection system and renderValue module"
```

---

## Task 2: Field Label Translation

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/FieldLabel.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/FieldLabel.test.tsx`

**Context:**
Mixed translation: known fields use Chinese, unknown use formatted English keys.

**Steps:**

- [ ] **Step 1: Write failing test**

```typescript
// __test__/FieldLabel.test.tsx
import { describe, expect, it } from 'vitest';
import { getFieldLabel, FIELD_LABELS } from '../FieldLabel';

describe('getFieldLabel', () => {
  it('returns Chinese for known fields', () => {
    expect(getFieldLabel('name')).toBe('姓名');
    expect(getFieldLabel('companyName')).toBe('公司');
  });

  it('formats unknown fields', () => {
    expect(getFieldLabel('customField')).toBe('Custom Field');
    expect(getFieldLabel('some_key')).toBe('Some Key');
  });
});
```

- [ ] **Step 2: Implement FieldLabel**

```typescript
// FieldLabel.tsx
export const FIELD_LABELS: Record<string, string> = {
  // Core
  name: '姓名',
  currentPosition: '当前职位',
  yearsOfExperience: '工作年限',
  coreSkills: '核心技能',

  // Contact
  phone: '电话',
  email: '邮箱',
  wechat: '微信',
  linkedin: 'LinkedIn',
  github: 'GitHub',

  // Education
  education: '教育经历',
  school: '学校',
  degree: '学历',
  major: '专业',
  graduationYear: '毕业年份',
  highestDegree: '最高学历',

  // Work
  workExperience: '工作经历',
  companyName: '公司',
  workPosition: '职位',
  workDuration: '工作时间',
  workDepartment: '部门',
  responsibilities: '职责',
  achievements: '成就',

  // Project
  projectExperience: '项目经历',
  projectName: '项目名称',
  projectRole: '项目角色',
  projectDuration: '项目时间',
  projectDescription: '项目描述',
  projectTechnologies: '技术栈',

  // Job
  position: '职位',
  company: '公司',
  department: '部门',
  location: '地点',
  salaryRange: '薪资范围',
  experienceRequirement: '经验要求',
  degreeRequirement: '学历要求',
  requiredSkills: '技能要求',
};

export const getFieldLabel = (key: string): string => {
  if (FIELD_LABELS[key]) {
    return FIELD_LABELS[key];
  }

  // Format unknown keys: camelCase/snake_case to Title Case
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, char => char.toUpperCase());
};
```

- [ ] **Step 3: Run test**

Run: `npm test -- --run src/renderer/features/interview/ui/smartLayout/__test__/FieldLabel.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/FieldLabel.tsx
git commit -m "feat: add field label translation system"
```

---

## Task 3: Object Table Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/ObjectTable.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/ObjectTable.test.tsx`

**Context:**
Recursive table renderer for objects. Depth limited to 2 levels. Uses renderValue from separate module.

**Steps:**

- [ ] **Step 1: Write failing test**

```typescript
// __test__/ObjectTable.test.tsx
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ObjectTable } from '../ObjectTable';

describe('ObjectTable', () => {
  it('renders object fields', () => {
    const obj = { name: '张三', age: 30 };
    const html = renderToString(<ObjectTable data={obj} depth={0} />);
    expect(html).toContain('张三');
    expect(html).toContain('30');
  });

  it('renders nested objects at depth 1', () => {
    const obj = { company: '字节', details: { department: '前端' } };
    const html = renderToString(<ObjectTable data={obj} depth={0} />);
    expect(html).toContain('字节');
    expect(html).toContain('department');
    expect(html).toContain('前端');
  });

  it('serializes at depth 2 instead of recursing', () => {
    const obj = { level1: { level2: { deep: 'value' } } };
    const html = renderToString(<ObjectTable data={obj} depth={1} />);
    // Should serialize to JSON string, not render nested ObjectTable
    expect(html).toContain('{');
    expect(html).toContain('}');
    expect(html).toContain('deep');
  });

  it('skips empty values', () => {
    const obj = { name: '张三', empty: null, blank: '' };
    const html = renderToString(<ObjectTable data={obj} depth={0} />);
    expect(html).toContain('张三');
    // empty and blank should be filtered out
  });
});
```

- [ ] **Step 2: Implement ObjectTable**

```typescript
// ObjectTable.tsx
import type React from 'react';
import { detectValueType } from './detectValueType';
import { getFieldLabel } from './FieldLabel';
import { renderValue } from './renderValue';

interface ObjectTableProps {
  data: Record<string, unknown>;
  depth?: number;
}

export const ObjectTable: React.FC<ObjectTableProps> = ({
  data,
  depth = 0,
}) => {
  const entries = Object.entries(data).filter(([, value]) => {
    const type = detectValueType(value);
    return type !== 'empty';
  });

  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1">
      {entries.map(([key, value]) => (
        <div key={key} className="flex gap-2 py-1">
          <span className="text-zinc-500 text-[10px] uppercase w-24 shrink-0">
            {getFieldLabel(key)}:
          </span>
          <span className="text-zinc-300 text-sm flex-1">
            {renderValue(value, depth + 1)}
          </span>
        </div>
      ))}
    </div>
  );
};
```

- [ ] **Step 3: Run test**

Run: `npm test -- --run src/renderer/features/interview/ui/smartLayout/__test__/ObjectTable.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/ObjectTable.tsx
git commit -m "feat: add ObjectTable component with depth control"
```

---

## Task 4: Timeline Layout Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/TimelineLayout.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/TimelineLayout.test.tsx`

**Context:**
Timeline layout for chronological data (education, workExperience). Auto-detects time fields.

**Steps:**

- [ ] **Step 1: Write failing test**

```typescript
// __test__/TimelineLayout.test.tsx
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { TimelineLayout, canRenderAsTimeline } from '../TimelineLayout';

describe('canRenderAsTimeline', () => {
  it('detects education with graduationYear', () => {
    const items = [{ school: '清华', graduationYear: '2020' }];
    expect(canRenderAsTimeline(items)).toBe(true);
  });

  it('detects work with duration', () => {
    const items = [{ company: '字节', duration: '2020-2022' }];
    expect(canRenderAsTimeline(items)).toBe(true);
  });

  it('returns false for non-time data', () => {
    const items = [{ name: '项目A', tech: 'React' }];
    expect(canRenderAsTimeline(items)).toBe(false);
  });
});

describe('TimelineLayout', () => {
  it('renders timeline with items', () => {
    const items = [
      { school: '清华', degree: '硕士', graduationYear: '2020' },
      { school: '北大', degree: '本科', graduationYear: '2016' },
    ];
    const html = renderToString(<TimelineLayout items={items} fieldKey="education" />);
    expect(html).toContain('清华');
    expect(html).toContain('2020');
  });
});
```

- [ ] **Step 2: Implement TimelineLayout**

```typescript
// TimelineLayout.tsx
import type React from 'react';
import { getFieldLabel } from './FieldLabel';
import { ObjectTable } from './ObjectTable';

interface TimelineLayoutProps {
  items: Record<string, unknown>[];
  fieldKey: string;
}

const TIME_FIELDS = [
  'duration', 'startDate', 'endDate', 'graduationYear',
  'date', 'period', 'time', 'year',
];

export const canRenderAsTimeline = (items: Record<string, unknown>[]): boolean => {
  if (items.length === 0) return false;
  const firstItem = items[0];
  return Object.keys(firstItem).some(key =>
    TIME_FIELDS.some(tf => key.toLowerCase().includes(tf.toLowerCase()))
  );
};

const extractTimeValue = (item: Record<string, unknown>): string => {
  for (const key of Object.keys(item)) {
    const lowerKey = key.toLowerCase();
    if (TIME_FIELDS.some(tf => lowerKey.includes(tf.toLowerCase()))) {
      const value = item[key];
      if (typeof value === 'string') return value;
    }
  }
  return '';
};

const extractTitle = (item: Record<string, unknown>, fieldKey: string): string => {
  // Priority: companyName, school, projectName, name
  const titleKeys = ['companyName', 'school', 'projectName', 'name', 'position'];
  for (const key of titleKeys) {
    if (typeof item[key] === 'string') {
      return item[key] as string;
    }
  }
  return getFieldLabel(fieldKey);
};

export const TimelineLayout: React.FC<TimelineLayoutProps> = ({
  items,
  fieldKey,
}) => {
  // Sort by time (newest first) - simple string comparison
  const sortedItems = [...items].sort((a, b) => {
    const timeA = extractTimeValue(a);
    const timeB = extractTimeValue(b);
    // Extract year for comparison
    const yearA = timeA.match(/\d{4}/)?.[0] || '';
    const yearB = timeB.match(/\d{4}/)?.[0] || '';
    return yearB.localeCompare(yearA); // Descending
  });

  const themeColor = fieldKey === 'education' ? 'bg-blue-400' :
                    fieldKey === 'workExperience' ? 'bg-emerald-400' :
                    'bg-violet-400';

  return (
    <div className="space-y-4">
      {sortedItems.map((item, index) => {
        const title = extractTitle(item, fieldKey);
        const timeValue = extractTimeValue(item);

        // Remove title/time fields from details
        const detailItem = Object.fromEntries(
          Object.entries(item).filter(([key]) => {
            const lowerKey = key.toLowerCase();
            const isTitleKey = ['companyName', 'school', 'projectName', 'name', 'position'].includes(key);
            const isTimeKey = TIME_FIELDS.some(tf => lowerKey.includes(tf.toLowerCase()));
            return !isTitleKey && !isTimeKey;
          })
        );

        return (
          <div key={index} className="relative pl-4">
            {/* Timeline line */}
            {index < sortedItems.length - 1 && (
              <div className="absolute left-1.5 top-3 bottom-0 w-px bg-zinc-700/50" />
            )}
            {/* Node marker */}
            <div className={`absolute left-0 top-1.5 w-3 h-3 rounded-full ${themeColor}`} />

            {/* Content */}
            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-zinc-200 font-medium text-sm">{title}</span>
                {timeValue && (
                  <span className="text-zinc-500 text-xs">{timeValue}</span>
                )}
              </div>
              {Object.keys(detailItem).length > 0 && (
                <div className="pl-0">
                  <ObjectTable data={detailItem} depth={1} />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
```

- [ ] **Step 3: Run test**

Run: `npm test -- --run src/renderer/features/interview/ui/smartLayout/__test__/TimelineLayout.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/TimelineLayout.tsx
git commit -m "feat: add TimelineLayout for chronological data"
```

---

## Task 5: Universal Layout Integration

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/UniversalLayout.tsx`
- Create: `src/renderer/features/interview/ui/smartLayout/index.ts`
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx`
- Modify: `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx`

**Context:**
Main entry component that orchestrates type detection and layout selection. Uses `Record<string, unknown>` type to support any data structure.

**Steps:**

- [ ] **Step 1: Write UniversalLayout**

```typescript
// UniversalLayout.tsx
import type React from 'react';
import { detectValueType } from './detectValueType';
import { getFieldLabel } from './FieldLabel';
import { ObjectTable } from './ObjectTable';
import { TimelineLayout, canRenderAsTimeline } from './TimelineLayout';
import type { UniversalLayoutData } from './types';

interface UniversalLayoutProps {
  data: UniversalLayoutData;
}

const SPECIAL_TIMELINE_FIELDS = ['education', 'workExperience', 'projectExperience'];

export const UniversalLayout: React.FC<UniversalLayoutProps> = ({ data }) => {
  const entries = Object.entries(data).filter(([, value]) => {
    const type = detectValueType(value);
    return type !== 'empty';
  });

  return (
    <div className="space-y-4">
      {entries.map(([key, value]) => {
        const type = detectValueType(value);
        const label = getFieldLabel(key);

        return (
          <div key={key} className="space-y-2">
            <h4 className="text-zinc-400 text-xs uppercase tracking-wide border-b border-zinc-700/50 pb-1">
              {label}
            </h4>
            {renderFieldContent(key, value, type)}
          </div>
        );
      })}
    </div>
  );
};

const renderFieldContent = (
  key: string,
  value: unknown,
  type: ReturnType<typeof detectValueType>
): React.ReactNode => {
  switch (type) {
    case 'text':
      return <span className="text-zinc-300 text-sm">{value as string}</span>;

    case 'number':
      return <span className="text-zinc-300 text-sm">{String(value)}</span>;

    case 'boolean':
      return <span className="text-zinc-300 text-sm">{value ? '是' : '否'}</span>;

    case 'stringArray':
      return (
        <div className="flex flex-wrap gap-1.5">
          {(value as string[]).map((item, idx) => (
            <span
              key={idx}
              className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-zinc-800 text-zinc-300 border border-zinc-700/50"
            >
              {item}
            </span>
          ))}
        </div>
      );

    case 'objectArray': {
      const items = value as Record<string, unknown>[];
      // Check if should use timeline
      if (SPECIAL_TIMELINE_FIELDS.includes(key) && canRenderAsTimeline(items)) {
        return <TimelineLayout items={items} fieldKey={key} />;
      }
      // Fall back to table of objects
      return (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div key={idx} className="rounded-lg bg-zinc-800/50 p-3 border border-zinc-700/30">
              <ObjectTable data={item} depth={1} />
            </div>
          ))}
        </div>
      );
    }

    case 'object':
      return <ObjectTable data={value as Record<string, unknown>} depth={0} />;

    default:
      return null;
  }
};
```

- [ ] **Step 2: Create index.ts exports**

```typescript
// index.ts
export { UniversalLayout } from './UniversalLayout';
export { ObjectTable } from './ObjectTable';
export { TimelineLayout, canRenderAsTimeline } from './TimelineLayout';
export { getFieldLabel, FIELD_LABELS } from './FieldLabel';
export { detectValueType } from './detectValueType';
export { renderValue } from './renderValue';
export type { FieldType, FieldEntry, UniversalLayoutData } from './types';
```

- [ ] **Step 3: Update ResumeInfoCard**

Replace the layout logic in ResumeInfoCard to use UniversalLayout:

```typescript
// In ResumeInfoCard.tsx
import { UniversalLayout } from '../smartLayout/UniversalLayout';

// Replace renderView function content:
const renderView = () => {
  const extractedInfo = resume?.extractedInfo;
  const hasExtractedData = extractedInfo && Object.keys(extractedInfo).length > 0;

  if (isLoading) {
    return (
      <div className="space-y-3">
        {/* ... loading content ... */}
      </div>
    );
  }

  if (hasExtractedData) {
    return (
      <div data-entries-container>
        <UniversalLayout data={extractedInfo as Record<string, unknown>} />
        {/* ... token usage display ... */}
      </div>
    );
  }

  return <div className="text-sm text-zinc-500">{INTERVIEW_CONTEXT_TEXT.resume.empty}</div>;
};
```

- [ ] **Step 4: Update JobInfoCard**

Same pattern as ResumeInfoCard - replace layout logic with UniversalLayout.

- [ ] **Step 5: Run tests**

Run: `npm test -- --run src/renderer/features/interview/ui/interviewContext`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/UniversalLayout.tsx
git add src/renderer/features/interview/ui/smartLayout/index.ts
git add src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx
git add src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx
git commit -m "feat: integrate UniversalLayout for resume and job cards"
```

---

## Task 6: Update Shared Types

**Files:**
- Modify: `src/shared/interview-context/types.ts`

**Context:**
The shared types currently define `ExtractedResumeInfo` and `ExtractedJobInfo` as `Record<string, string | string[]>`. We need to update these to support `unknown` values to allow object arrays.

**Steps:**

- [ ] **Step 1: Update type definitions**

```typescript
// types.ts - Update these type definitions
/**
 * Extracted information from resume with dynamic fields
 * Fields are determined by AI extraction, not predefined
 * Supports primitives, arrays, and nested objects
 */
export type ExtractedResumeInfo = Record<string, unknown>;

/**
 * Extracted information from job description with dynamic fields
 * Fields are determined by AI extraction, not predefined
 * Supports primitives, arrays, and nested objects
 */
export type ExtractedJobInfo = Record<string, unknown>;
```

- [ ] **Step 2: Run type check**

```bash
npm run typecheck
```

Expected: May show errors in components that need type updates

- [ ] **Step 3: Commit**

```bash
git add src/shared/interview-context/types.ts
git commit -m "feat: update extracted info types to support object arrays"
```

---

## Task 7: Support Object Arrays in Structured Info Helpers

**Files:**
- Modify: `src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts`

**Context:**
Update the structured info helpers to handle object arrays in isMeaningfulValue and normalizeValue functions.

**Steps:**

- [ ] **Step 1: Review isMeaningfulValue**

Verify it handles object arrays (already partially implemented):

```typescript
const isMeaningfulValue = (value: unknown): boolean => {
  if (Array.isArray(value)) {
    if (value.length === 0) return false;
    // Handle object arrays (education, workExperience, projectExperience)
    if (typeof value[0] === 'object' && value[0] !== null) {
      return value.some(item => item && typeof item === 'object' && Object.keys(item).length > 0);
    }
    // Handle string arrays
    return value.some(item => typeof item === 'string' && item.trim().length > 0);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.keys(value).length > 0;
  }
  return typeof value === 'string' && value.trim().length > 0;
};
```

- [ ] **Step 2: Update normalizeValue for object arrays**

```typescript
const normalizeValue = (value: unknown): string | string[] => {
  if (Array.isArray(value)) {
    if (value.length === 0) return [];
    // For object arrays, serialize each object to key: value format
    if (typeof value[0] === 'object') {
      return value.map(obj => {
        if (typeof obj !== 'object' || obj === null) return String(obj);
        return Object.entries(obj as Record<string, unknown>)
          .map(([k, v]) => {
            if (Array.isArray(v)) return `${k}: ${v.join(', ')}`;
            return `${k}: ${String(v)}`;
          })
          .join(' | ');
      });
    }
    return (value as string[]).map(item => item.trim()).filter(Boolean);
  }
  if (typeof value === 'object' && value !== null) {
    // Single object - serialize to string
    return Object.entries(value)
      .map(([k, v]) => {
        if (Array.isArray(v)) return `${k}: ${v.join(', ')}`;
        return `${k}: ${String(v)}`;
      })
      .join(' | ');
  }
  return (value as string).trim();
};
```

- [ ] **Step 3: Run tests**

Run: `npm test -- --run src/renderer/features/interview/hooks/__test__`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts
git commit -m "fix: support object arrays in structured info helpers"
```

---

## Task 8: Integration Testing

**Files:**
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/UniversalLayout.integration.test.tsx`

**Context:**
Test the complete system with real-world data structures.

**Steps:**

- [ ] **Step 1: Write integration test**

```typescript
// __test__/UniversalLayout.integration.test.tsx
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { UniversalLayout } from '../UniversalLayout';

const mockResumeData = {
  name: '林星遥',
  coreSkills: ['C++', 'React', 'Qt'],
  education: [
    { school: '四川大学', degree: '电子商务', graduationYear: '2016' },
  ],
  workExperience: [
    {
      companyName: '飞天诚信',
      workPosition: '软件工程师',
      workDuration: '2016-2020',
      responsibilities: ['网银开发', '证书管理'],
    },
  ],
};

describe('UniversalLayout Integration', () => {
  it('renders complete resume without errors', () => {
    const html = renderToString(<UniversalLayout data={mockResumeData} />);
    expect(html).toContain('林星遥');
    expect(html).toContain('C++');
    expect(html).toContain('四川大学');
    expect(html).toContain('飞天诚信');
  });

  it('renders education as timeline', () => {
    const html = renderToString(<UniversalLayout data={mockResumeData} />);
    // Timeline has rounded-full marker
    expect(html).toContain('rounded-full');
    expect(html).toContain('2016');
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- --run src/renderer/features/interview/ui/smartLayout/__test__/UniversalLayout.integration.test.tsx`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/__test__/UniversalLayout.integration.test.tsx
git commit -m "test: add UniversalLayout integration tests"
```

---

## Task 8: Cleanup Deprecated Code

**Files:**
- Modify: `src/renderer/features/interview/ui/smartLayout/index.ts` (if exists)

**Context:**
Mark old layout components as deprecated or remove if not used elsewhere.

**Steps:**

- [ ] **Step 1: Check for external usage**

```bash
grep -r "ChipsLayout\|ListLayout\|TextLayout\|CollapsibleLayout" src/ --include="*.tsx" --include="*.ts" | grep -v "node_modules" | grep -v "\.test\."
```

- [ ] **Step 2: If safe to remove, delete old components**

```bash
git rm src/renderer/features/interview/ui/smartLayout/ChipsLayout.tsx
git rm src/renderer/features/interview/ui/smartLayout/ListLayout.tsx
git rm src/renderer/features/interview/ui/smartLayout/TextLayout.tsx
git rm src/renderer/features/interview/ui/smartLayout/CollapsibleLayout.tsx
```

- [ ] **Step 3: Update exports**

Update `src/renderer/features/interview/ui/smartLayout/index.ts` to export new components.

- [ ] **Step 4: Commit**

```bash
git commit -m "refactor: remove deprecated layout components"
```

---

## Task 9: Full Test Suite

**Context:**
Run all interview context tests to ensure no regressions.

**Steps:**

- [ ] **Step 1: Run full test suite**

```bash
npm test -- --run src/renderer/features/interview
```

- [ ] **Step 2: Fix any failures**

Address any test failures that arise from the changes.

- [ ] **Step 3: Commit fixes**

```bash
git commit -m "fix: address test regressions"
```

---

## Summary

This implementation plan creates a universal layout system that:

1. **Detects value types at runtime** - No schema required
2. **Renders object arrays as timeline** - For chronological data
3. **Falls back to tables** - For other object arrays
4. **Controls recursion depth** - Max 2 levels
5. **Translates field names** - Mixed mode (known Chinese, unknown English)
6. **Cleans up old code** - Prevents semantic drift

All tasks follow TDD with failing tests first, then implementation.
