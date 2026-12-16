# Universal Structured Data Display Design

## Overview

A hybrid layout system for displaying AI-extracted structured data (resume/job info) that adapts to variable field structures without predefined schemas.

## Problem Statement

AI extraction returns unpredictable data structures:
- Fields may be present or absent
- Values can be primitives, arrays, or nested objects
- Object arrays (education, workExperience) have inconsistent schemas
- Current system assumes `string | string[]` causing runtime errors

## Design Goals

1. **Universal Rendering**: Display any field without schema knowledge
2. **Hybrid Layout**: Table layout by default, timeline for chronological data
3. **Recursive Depth Control**: Prevent infinite nesting, max 2 levels
4. **Mixed Translation**: Known fields translated, unknown fields kept as-is
5. **Code Cleanup**: Remove outdated assumptions, prevent semantic drift

## Architecture

### Type Detection

```typescript
type FieldType =
  | 'empty'           // null, undefined, []
  | 'text'            // string
  | 'number'          // number
  | 'boolean'         // boolean
  | 'stringArray'     // string[]
  | 'objectArray'     // object[] - needs special handling
  | 'object';         // single object

const detectValueType = (value: unknown): FieldType => {
  if (value === null || value === undefined) return 'empty';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'empty';
    if (typeof value[0] === 'object') return 'objectArray';
    return 'stringArray';
  }
  if (typeof value === 'object') return 'object';
  return 'text';
};
```

### Layout Selection

| Type | Layout | Component |
|------|--------|-----------|
| `text` | Table row | TextRow |
| `stringArray` | Chips or List | ChipsRow / ListRow |
| `objectArray` | Timeline or Table | TimelineBlock / ObjectTable |
| `number`, `boolean` | Table row | TextRow (formatted) |
| `object` | Table | ObjectTable |
| `empty` | Skip | - |

### Timeline Detection

Object arrays render as timeline if objects contain time-related fields:

```typescript
const TIME_FIELDS = ['duration', 'startDate', 'endDate', 'graduationYear',
                     'date', 'period', 'time', 'year'];

const canRenderAsTimeline = (items: Record<string, unknown>[]): boolean => {
  if (items.length === 0) return false;
  const firstItem = items[0];
  return Object.keys(firstItem).some(key =>
    TIME_FIELDS.some(tf => key.toLowerCase().includes(tf.toLowerCase()))
  );
};
```

**Timeline fields priority** (for ordering):
1. `duration` + `startDate`/`endDate`
2. `graduationYear`
3. `date`
4. Any field containing 'time', 'date', 'year', 'period'

### Recursive Rendering

**Depth Limit**: 2 levels total
- Level 0: Root extractedInfo fields
- Level 1: Object array items
- Level 2: Nested objects within items (if any)

**Level 2+ Fallback**: Serialize to string representation

### Translation Strategy

**Mixed Mode**:
- Known field keys (from schema): translated labels
- Unknown field keys: keep original, format with heuristics

```typescript
const FIELD_LABELS: Record<string, string> = {
  name: '姓名',
  companyName: '公司',
  school: '学校',
  degree: '学历',
  // ... etc
};

const getFieldLabel = (key: string): string => {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  // Heuristic: camelCase to spaced words
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase());
};
```

## Component Structure

### New Components

```
src/renderer/features/interview/ui/smartLayout/
├── types.ts                      # FieldType, layout props
├── detectValueType.ts            # Type detection function + tests
├── UniversalLayout.tsx           # Main entry component
├── TableLayout.tsx               # Basic table rows
├── TimelineLayout.tsx            # Timeline for chronological data
├── ObjectTable.tsx               # Object renderer (recursive)
└── FieldLabel.tsx                # Translation helper
```

### Modified Components

```
src/renderer/features/interview/ui/interviewContext/
├── ResumeInfoCard.tsx            # Use UniversalLayout
├── JobInfoCard.tsx               # Use UniversalLayout
├── StructuredResumeView.tsx      # Remove stream text (moved to parent)
└── StructuredJobView.tsx         # Remove stream text (moved to parent)
```

### Removed/Deprecated

```
ChipsLayout.tsx    -> Inline in TableLayout
ListLayout.tsx     -> Inline in TableLayout
TextLayout.tsx     -> Inline in TableLayout
CollapsibleLayout  -> Not needed with depth control
```

## Visual Design

### Timeline Layout

```
┌─ Group Title ──────────────────┐
│  ● Company Name                │  <- Node marker
│  ║ 2016 - 2020                 │  <- Timeline line
│  ║ ├ Position: Senior Eng      │
│  ║ └ Responsibilities:         │
│  ║    • Item 1                 │
│  ║    • Item 2                 │
│  ● Prev Company                │
│  ║ 2012 - 2016                 │
│  ║ └ ...                       │
└────────────────────────────────┘
```

**Styling**:
- Timeline line: 2px solid zinc-700/50
- Node marker: 8px circle, theme color (emerald for resume, blue for job)
- Nested fields: indented 16px, no border

### Table Layout

```
┌─ Group Title ──────────────────┐
│ Field Name    Value content    │
│ Another Field [tag1] [tag2]    │
│ Nested Object ┌──────────────┐ │
│               │ Field: Value │ │
│               └──────────────┘ │
└────────────────────────────────┘
```

## Data Flow

```
ExtractedInfo (Record<string, unknown>)
    ↓
Group by Schema Groups (core, education, work, etc.)
    ↓
For each field:
  detectValueType(value)
    ↓
  objectArray? → canRenderAsTimeline?
    ├─ Yes → TimelineLayout
    └─ No  → ObjectTable
  other types → TableLayout
    ↓
Render with depth tracking
```

## Cleanup Tasks

### Remove Redundant Code

1. **Remove serialization in extractionInterpreterShared.ts**
   - Objects should remain objects, not serialized to strings
   - Update normalizeExtractedInfo to keep object arrays

2. **Update interviewContextStructuredInfo.ts**
   - Remove assumption that arrays are string[]
   - Handle object arrays in isMeaningfulValue, normalizeValue

3. **Remove or deprecate old layout components**
   - ChipsLayout, ListLayout, TextLayout, CollapsibleLayout
   - Keep for backward compatibility if used elsewhere

4. **Update deriveCloudTokens.ts**
   - Skip object arrays instead of crashing
   - Already done, keep as-is

## Testing Strategy

### Unit Tests

1. `detectValueType.test.ts` - All type detection cases
2. `TimelineLayout.test.ts` - Timeline rendering, ordering
3. `ObjectTable.test.ts` - Recursive rendering, depth limit
4. `UniversalLayout.test.ts` - Integration, mixed data

### Test Data

```typescript
const mixedData = {
  name: '张三',
  skills: ['React', 'Node.js'],
  experience: 5,
  available: true,
  education: [
    { school: '清华', degree: '硕士', graduationYear: '2020' },
    { school: '北大', degree: '本科', graduationYear: '2017' }
  ],
  workExperience: [
    { company: '字节', position: 'P7', duration: '2020-至今',
      responsibilities: ['架构', '带团队'] }
  ],
  metadata: { source: 'pdf', parsedAt: '2024-01-01' },
  emptyField: null,
};
```

## Performance Considerations

1. **Memoization**: Memoize type detection results
2. **Lazy recursion**: Only recurse when objectArray detected
3. **Virtual scrolling**: For large object arrays (>10 items)
4. **Depth guard**: Hard limit at 2, configurable

## Migration Plan

1. Create new layout components with tests
2. Update ResumeInfoCard/JobInfoCard to use UniversalLayout
3. Update parent components (StructuredResumeView, etc.)
4. Remove deprecated components
5. Integration testing

## Success Criteria

- [ ] All extracted fields render without error
- [ ] Object arrays render as timeline when applicable
- [ ] Nested objects render within depth limit
- [ ] Unknown fields display with formatted keys
- [ ] No console warnings about invalid React children
- [ ] Tests cover edge cases (empty, null, deeply nested)
- [ ] Old layout components removed or marked deprecated
