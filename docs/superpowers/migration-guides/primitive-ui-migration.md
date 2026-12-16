# Primitive UI Migration Guide

**Target Version**: v2.0 (Removal Date: 2026-07-01)

This guide helps you migrate from legacy Layout components to the new Primitive UI library.

---

## Overview

The new Primitive UI library provides 7 atomic, presentation-only components:

- `Text` - Typography with variants (hero, title, subtitle, body, caption)
- `BulletList` - Generic list with optional truncation
- `ChipCloud` - Tag/skill chips with color schemes
- `Timeline` - Education/work experience timeline
- `DataTable` - Tabular data with custom renderers
- `CollapsiblePanel` - Toggle panel (controlled)
- `FieldGroup` - Field grouping with vertical/horizontal layout

---

## Component Migration Matrix

| Old Component | New Primitive | Difficulty |
|--------------|---------------|------------|
| `HeroLayout` | `Text` + `FieldGroup` | Easy |
| `TextLayout` | `Text` + `FieldGroup` | Easy |
| `ListLayout` | `BulletList` + `FieldGroup` | Medium |
| `ChipsLayout` | `ChipCloud` + `FieldGroup` | Easy |
| `CollapsibleLayout` | `CollapsiblePanel` | Medium |

---

## Detailed Migrations

### 1. HeroLayout → Text + FieldGroup

**Before:**
```tsx
import { HeroLayout } from '@/renderer/features/interview/ui/smartLayout';

<HeroLayout
  name="张三"
  position="高级工程师"
  years="5年经验"
  theme="emerald"
/>
```

**After:**
```tsx
import { Text, FieldGroup } from '@/renderer/shared/ui/primitives';

<FieldGroup title="Core Info" layout="horizontal">
  <Text content="张三" variant="hero" />
  <Text content="高级工程师" variant="title" />
  <Text content="5年经验" variant="subtitle" />
</FieldGroup>
```

**Key Differences:**
- No built-in theme styling (apply custom CSS if needed)
- `FieldGroup` provides the container structure
- More flexible layout options (horizontal/vertical)

---

### 2. TextLayout → Text + FieldGroup

**Before:**
```tsx
import { TextLayout } from '@/renderer/features/interview/ui/smartLayout';

<TextLayout label="Name" value="张三" rawKey="name" />
```

**After:**
```tsx
import { Text, FieldGroup } from '@/renderer/shared/ui/primitives';

<FieldGroup title="Name">
  <Text content="张三" variant="body" />
</FieldGroup>
```

**Key Differences:**
- `FieldGroup` handles the label/title
- `Text` is presentation-only
- No automatic array joining (do it manually: `value.join(', ')`)

---

### 3. ListLayout → BulletList + FieldGroup

**Before:**
```tsx
import { ListLayout } from '@/renderer/features/interview/ui/smartLayout';

<ListLayout
  label="Requirements"
  value={["React", "TypeScript", "Node.js"]}
  rawKey="requirements"
/>
```

**After:**
```tsx
import { BulletList, FieldGroup } from '@/renderer/shared/ui/primitives';
import { useState } from 'react';

function RequirementsList({ items }: { items: string[] }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <FieldGroup title="Requirements">
      <BulletList
        items={items}
        maxVisible={3}
        expanded={expanded}
        onExpandChange={setExpanded}
      />
    </FieldGroup>
  );
}
```

**Key Differences:**
- `BulletList` is fully controlled (no internal state)
- You must manage `expanded` state externally
- `maxVisible` replaces the implicit threshold behavior

---

### 4. ChipsLayout → ChipCloud + FieldGroup

**Before:**
```tsx
import { ChipsLayout } from '@/renderer/features/interview/ui/smartLayout';

<ChipsLayout
  label="Skills"
  value={["React", "TypeScript", "Node.js"]}
  rawKey="coreSkills"
/>
```

**After:**
```tsx
import { ChipCloud, FieldGroup } from '@/renderer/shared/ui/primitives';

<FieldGroup title="Skills">
  <ChipCloud
    items={["React", "TypeScript", "Node.js"]}
    colorScheme="skill"
  />
</FieldGroup>
```

**Key Differences:**
- `colorScheme` values changed: `'skill' | 'requirement' | 'default'` → `'skill' | 'tag' | 'status' | 'default'`
- `ChipCloud` handles color inference internally based on scheme
- No label inside component (use `FieldGroup`)

---

### 5. CollapsibleLayout → CollapsiblePanel

**Before:**
```tsx
import { CollapsibleLayout } from '@/renderer/features/interview/ui/smartLayout';

<CollapsibleLayout
  label="Projects"
  value={["Project A", "Project B", "Project C"]}
  rawKey="projects"
  defaultExpanded={false}
/>
```

**After:**
```tsx
import { CollapsiblePanel, Text, BulletList } from '@/renderer/shared/ui/primitives';
import { useState } from 'react';

function ProjectsPanel({ projects }: { projects: string[] }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <CollapsiblePanel
      title={`Projects (${projects.length})`}
      isOpen={isOpen}
      onToggle={() => setIsOpen(!isOpen)}
    >
      <BulletList
        items={projects}
        renderItem={(item) => <Text content={item} variant="body" />}
      />
    </CollapsiblePanel>
  );
}
```

**Key Differences:**
- `CollapsiblePanel` is fully controlled
- Must provide external state management
- `title` is required (not derived from label + count)
- Content goes in `children` (use `BulletList` or custom content)

---

## API Comparison

### Color Schemes

| Old (Layout) | New (Primitives) |
|-------------|------------------|
| `'skill'` | `'skill'` (unchanged) |
| `'requirement'` | `'tag'` (renamed) |
| `'default'` | `'default'` (unchanged) |

### State Management

| Component | Old (Layout) | New (Primitives) |
|-----------|-------------|------------------|
| `ListLayout` | Internal state for expand/collapse | External state via props |
| `CollapsibleLayout` | Internal state for expand/collapse | External state via props |
| All others | Stateless | Stateless |

### Styling

| Component | Old (Layout) | New (Primitives) |
|-----------|-------------|------------------|
| Built-in styles | Yes (zinc palette) | Minimal (zinc palette) |
| Customization | Limited | Full control via className |
| Tailwind | Used internally | Used for all styling |

---

## Common Patterns

### Pattern 1: Grouped Fields

Use `FieldGroup` to organize related fields:

```tsx
import { FieldGroup, Text, ChipCloud } from '@/renderer/shared/ui/primitives';

<FieldGroup title="Core Information" layout="horizontal">
  <Text content={name} variant="hero" />
  <Text content={position} variant="title" />
</FieldGroup>

<FieldGroup title="Skills">
  <ChipCloud items={skills} colorScheme="skill" />
</FieldGroup>
```

### Pattern 2: Conditional Rendering

Primitives return `null` for empty data:

```tsx
// ChipCloud returns null if items.length === 0
{skills.length > 0 && (
  <FieldGroup title="Skills">
    <ChipCloud items={skills} />
  </FieldGroup>
)}
```

### Pattern 3: Controlled Lists

Manage expand/collapse state at parent level:

```tsx
function ExpandableList({ items, title }: { items: string[]; title: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <FieldGroup title={title}>
      <BulletList
        items={items}
        maxVisible={3}
        expanded={expanded}
        onExpandChange={setExpanded}
      />
    </FieldGroup>
  );
}
```

---

## TypeScript Types

Import types from the primitives index:

```tsx
import type {
  TextProps,
  BulletListProps,
  ChipCloudProps,
  TimelineProps,
  DataTableProps,
  CollapsiblePanelProps,
  FieldGroupProps,
} from '@/renderer/shared/ui/primitives';
```

---

## Testing

Primitives are tested with React Testing Library:

```tsx
import { render, screen } from '@testing-library/react';
import { Text, ChipCloud } from '@/renderer/shared/ui/primitives';

describe('MyComponent', () => {
  it('renders text', () => {
    render(<Text content="Hello" variant="body" />);
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('renders chips', () => {
    render(<ChipCloud items={['A', 'B']} />);
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });
});
```

---

## Removal Timeline

- **Now**: Legacy components marked as `@deprecated`
- **2026-07-01**: Legacy components removed in v2.0

Plan your migration accordingly.

---

## Questions?

Refer to the component source code in `src/renderer/components/primitives/` for implementation details and additional examples.
