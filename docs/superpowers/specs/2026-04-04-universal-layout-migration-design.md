# Universal Structured Data Display - Migration Design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:writing-plans to create implementation plan after design approval.

**Goal:** Migrate smart layout components to unified UniversalLayout while preserving all edge case behaviors

**Architecture:** Consolidate ChipsLayout/ListLayout/CollapsibleLayout/TextLayout/HeroLayout into enhanced UniversalLayout with GroupedUniversalLayout as grouping layer

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest

---

## 1. Problem Statement

Current implementation has fragmented layout components:
- **5 separate layout components** (ChipsLayout, ListLayout, CollapsibleLayout, TextLayout, HeroLayout)
- **Mixed rendering paths** in ResumeInfoCard/JobInfoCard (legacy vs UniversalLayout)
- **Duplicated logic** between ResumeInfoCard and JobInfoCard
- **Code drift risk** when adding new features

## 2. Design Goals

1. **Single Source of Truth**: One UniversalLayout handles all field types
2. **Preserve Edge Cases**: All current behaviors captured in baseline tests
3. **Simplify InfoCards**: ResumeInfoCard/JobInfoCard become thin wrappers
4. **Type Safety**: Schema-driven configuration
5. **Test Coverage**: Maintain 100% baseline behavior compatibility

## 3. Architecture

### 3.1 Component Hierarchy

```
ResumeInfoCard / JobInfoCard (thin wrapper)
    ↓ data, schemaConfig
GroupedUniversalLayout (field grouping + empty state)
    ↓ groupedData, config
UniversalLayout (smart type detection + rendering)
    ↓ type, fieldConfig
Field Renderers (chips/collapsible/text/timeline/object)
```

### 3.2 Configuration Schema

```typescript
// Schema-driven configuration passed from InfoCard to layouts
interface SchemaConfig {
  groups: SchemaGroup[];           // Field groups (core, education, etc.)
  fieldDefinitions: FieldDefinition[];  // Field metadata
  groupPriority: string[];         // Group sort order
  theme: 'emerald' | 'blue';       // Color theme
}

interface FieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  displayMode?: 'chips' | 'list' | 'collapsible' | 'text' | 'hero';
  chipColor?: 'skill' | 'requirement' | 'default';  // ChipsLayout semantic colors
  collapsibleThreshold?: number;  // ListLayout: items before collapse (default: 3)
  order?: number;                 // HeroLayout: core field priority
}
```

### 3.3 Type Detection Flow

```
Input: Record<string, unknown>
    ↓
detectValueType(value)
    ↓
FieldType: 'empty' | 'text' | 'number' | 'boolean' | 'stringArray' | 'objectArray' | 'object'
    ↓
Lookup fieldDefinition by key
    ↓
Render Strategy:
  - stringArray + displayMode='chips' → SmartChips (with semantic colors)
  - stringArray + displayMode='list' → SmartList (with collapsible threshold)
  - stringArray + displayMode='collapsible' → SmartCollapsible
  - text/number/boolean → SmartText
  - objectArray + timeFields → TimelineLayout
  - objectArray - timeFields → ObjectTable
  - object → ObjectTable
```

## 4. Component Design

### 4.1 GroupedUniversalLayout (NEW)

**Purpose**: Handle field grouping, sorting, and empty states

**Props**:
```typescript
interface GroupedUniversalLayoutProps {
  data: Record<string, unknown>;
  config: SchemaConfig;
  emptyState: {
    title: string;
    message: string;
  };
}
```

**Logic**:
1. Filter empty values (null, undefined, '', [], whitespace-only)
2. Group fields by `config.groups`
3. Sort groups by `config.groupPriority`
4. Sort fields within core group by `fieldDefinition.order`
5. Render GroupSection for each non-empty group
6. Pass grouped data to UniversalLayout

**Edge Cases**:
- Unknown fields → "other" group with raw key labels
- All fields empty → render emptyState
- Mixed simple/complex data → render all (UniversalLayout handles each field)

### 4.2 Enhanced UniversalLayout

**Purpose**: Single entry point for all field rendering

**Props**:
```typescript
interface UniversalLayoutProps {
  data: Record<string, unknown>;
  config?: SchemaConfig;  // Optional: if not provided, uses default rendering
  depth?: number;         // For recursive ObjectTable
}
```

**Internal Logic**:

```typescript
const renderField = (key: string, value: unknown): ReactNode => {
  const type = detectValueType(value);
  const fieldDef = config?.fieldDefinitions.find(f => f.key === key);

  switch (type) {
    case 'stringArray':
      return renderStringArray(key, value as string[], fieldDef);
    case 'objectArray':
      return renderObjectArray(key, value as Record<string, unknown>[], fieldDef);
    case 'object':
      return <ObjectTable data={value as Record<string, unknown>} depth={depth} />;
    default:
      return <SmartText value={value} />;
  }
};

const renderStringArray = (key: string, items: string[], fieldDef?: FieldDefinition) => {
  const mode = fieldDef?.displayMode ?? 'chips';

  switch (mode) {
    case 'chips':
      return <SmartChips items={items} colorScheme={getChipColorScheme(key, fieldDef)} />;
    case 'list':
      return <SmartList items={items} threshold={fieldDef?.collapsibleThreshold ?? 3} />;
    case 'collapsible':
      return <SmartCollapsible items={items} />;
    default:
      return <SmartText value={items.join(', ')} />;
  }
};
```

### 4.3 Smart Field Renderers (NEW)

#### SmartChips
- Preserves ChipsLayout semantic color logic
- Color schemes: 'skill' (emerald), 'requirement' (sky), 'default' (zinc)

#### SmartList
- Preserves ListLayout collapsible behavior
- Props: `threshold` (default 3), items
- State: expanded/collapsed

#### SmartCollapsible
- Preserves CollapsibleLayout behavior
- Props: items, defaultExpanded

#### SmartText
- Preserves TextLayout behavior
- Handles string | number | boolean

### 4.4 Merged HeroLayout

**Decision**: HeroLayout logic merged into GroupedUniversalLayout

**Rationale**:
- HeroLayout is just special rendering for "core" group
- Can be handled by `displayMode='hero'` on field definitions
- Avoids separate component

**Implementation**:
```typescript
// In GroupedUniversalLayout
const renderGroup = (groupKey: string, fields: FieldEntry[]) => {
  if (groupKey === 'core') {
    return <HeroGroupSection fields={fields} theme={config.theme} />;
  }
  return <GroupSection title={group.label} theme={config.theme}>...</GroupSection>;
};

// HeroGroupSection uses fieldDefinition.order to sort and hero styling
```

## 5. Migration Strategy

### Phase 1: Create Infrastructure
1. Create `SchemaConfig` types
2. Create `GroupedUniversalLayout` component
3. Create `SmartChips`, `SmartList`, `SmartCollapsible`, `SmartText` components
4. Create `HeroGroupSection` component

### Phase 2: Enhance UniversalLayout
1. Add schema-aware rendering to UniversalLayout
2. Keep backward-compatible non-schema rendering
3. Add support for all display modes

### Phase 3: Migrate ResumeInfoCard
1. Extract schema config from resumeSchema.ts
2. Replace current logic with GroupedUniversalLayout
3. Run baseline tests - must all pass

### Phase 4: Migrate JobInfoCard
1. Extract schema config from jobSchema.ts
2. Same migration pattern as ResumeInfoCard

### Phase 5: Cleanup
1. Mark old components as deprecated (keep for compatibility)
2. Update exports in index.ts
3. Run full test suite

### Phase 6: Remove Old Components (Future)
1. After validation period, remove:
   - ChipsLayout.tsx
   - ListLayout.tsx
   - CollapsibleLayout.tsx
   - TextLayout.tsx
   - HeroLayout.tsx
2. Update tests

## 6. Edge Cases Coverage

| Edge Case | Current Behavior | Migration Target |
|-----------|-----------------|------------------|
| Chip semantic colors | skills=emerald, requirements=sky | Preserved via chipColor config |
| List collapsible (>3 items) | Shows "Expand more" toggle | Preserved via SmartList threshold |
| Unknown field keys | Shows raw key, camelCase formatted | Preserved via formatUnknownLabel |
| Empty values | Filtered out | Preserved via hasMeaningfulValue |
| Mixed simple/object data | Different paths | Unified in UniversalLayout |
| Core field ordering | name > position > years | Preserved via fieldDefinition.order |
| Group priority | core > education > work... | Preserved via groupPriority config |
| Timeline detection | Time fields in object array | Preserved via canRenderAsTimeline |
| Object depth limit | Max 2 levels | Preserved via depth prop |

## 7. Test Strategy

### Baseline Tests (MUST PASS)
- `ResumeInfoCard.baseline.test.tsx` (15 tests)
- Cover all edge cases above
- Run before/after migration

### New Component Tests
- `GroupedUniversalLayout.test.tsx`
- `SmartChips.test.tsx` (color schemes)
- `SmartList.test.tsx` (collapsible threshold)
- `SmartCollapsible.test.tsx`
- `UniversalLayout.enhanced.test.tsx`

### Integration Tests
- ResumeInfoCard with real schema
- JobInfoCard with real schema
- Mixed data scenarios

## 8. File Changes

### New Files
```
src/renderer/features/interview/ui/smartLayout/
├── GroupedUniversalLayout.tsx       # NEW
├── HeroGroupSection.tsx             # NEW (merged HeroLayout)
├── SmartChips.tsx                   # NEW
├── SmartList.tsx                    # NEW
├── SmartCollapsible.tsx             # NEW
├── SmartText.tsx                    # NEW
├── __test__/
│   ├── GroupedUniversalLayout.test.tsx
│   ├── ResumeInfoCard.baseline.test.tsx (exists)
│   └── JobInfoCard.baseline.test.tsx (create)
└── config/
    ├── resumeLayoutConfig.ts        # Extract from resumeSchema
    └── jobLayoutConfig.ts           # Extract from jobSchema
```

### Modified Files
```
src/renderer/features/interview/ui/smartLayout/
├── UniversalLayout.tsx              # ENHANCE (add schema support)
├── index.ts                         # UPDATE exports
├── types.ts                         # ADD SchemaConfig types
└── __test__/
    └── SmartLayout.test.tsx         # MARK deprecated
```

### To Be Deprecated (Phase 5)
```
src/renderer/features/interview/ui/smartLayout/
├── ChipsLayout.tsx                  # DEPRECATED
├── ListLayout.tsx                   # DEPRECATED
├── CollapsibleLayout.tsx            # DEPRECATED
├── TextLayout.tsx                   # DEPRECATED
├── HeroLayout.tsx                   # DEPRECATED (merged)
```

### Modified InfoCards
```
src/renderer/features/interview/ui/interviewContext/
├── ResumeInfoCard.tsx               # SIMPLIFY
└── JobInfoCard.tsx                  # SIMPLIFY
```

## 9. Success Criteria

- [ ] All 15 ResumeInfoCard baseline tests pass
- [ ] All 15 JobInfoCard baseline tests pass (to be created)
- [ ] No visual regressions in Storybook
- [ ] No console errors/warnings
- [ ] ResumeInfoCard reduced from ~240 lines to ~80 lines
- [ ] JobInfoCard reduced from ~240 lines to ~80 lines
- [ ] Old components marked as @deprecated
- [ ] New components have 100% test coverage

## 10. Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| Visual regression | Baseline tests verify DOM structure; Storybook visual diff |
| Behavior change | Comprehensive baseline test suite |
| Performance | Memoize type detection; lazy render collapsible content |
| Breaking change | Keep old components as deprecated aliases during transition |

---

**Document Version**: 1.0
**Status**: Ready for implementation plan
