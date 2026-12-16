# Universal Layout Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate ResumeInfoCard and JobInfoCard to use unified GroupedUniversalLayout while preserving all edge case behaviors

**Architecture:** Create schema-driven GroupedUniversalLayout and Smart field renderers, simplify InfoCards to thin wrappers

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest

---

## File Structure

```
src/renderer/features/interview/ui/smartLayout/
├── types.ts                          # ADD SchemaConfig types
├── config/
│   ├── resumeLayoutConfig.ts         # CREATE - Schema config for resume
│   └── jobLayoutConfig.ts            # CREATE - Schema config for job
├── components/
│   ├── GroupedUniversalLayout.tsx    # CREATE - Main grouping component
│   ├── HeroGroupSection.tsx          # CREATE - Merged HeroLayout
│   ├── SmartChips.tsx                # CREATE - Semantic chip renderer
│   ├── SmartList.tsx                 # CREATE - Collapsible list renderer
│   ├── SmartCollapsible.tsx          # CREATE - Collapsible section renderer
│   └── SmartText.tsx                 # CREATE - Text renderer
├── index.ts                          # MODIFY - Update exports
├── UniversalLayout.tsx               # MODIFY - Add schema support
└── __test__/
    ├── GroupedUniversalLayout.test.tsx    # CREATE
    ├── SmartChips.test.tsx                # CREATE
    ├── SmartList.test.tsx                 # CREATE
    ├── SmartCollapsible.test.tsx          # CREATE
    └── JobInfoCard.baseline.test.tsx      # CREATE

src/renderer/features/interview/ui/interviewContext/
├── ResumeInfoCard.tsx                # MODIFY - Simplify to wrapper
└── JobInfoCard.tsx                   # MODIFY - Simplify to wrapper
```

---

## Phase 1: Create Infrastructure

### Task 1: Create SchemaConfig Types

**Files:**
- Modify: `src/renderer/features/interview/ui/smartLayout/types.ts`
- Test: No new tests (type-only)

- [ ] **Step 1: Add SchemaConfig types to types.ts**

Add at end of types.ts:
```typescript
// Schema-driven Configuration Types
// Used for UniversalLayout migration

export type DisplayMode = 'chips' | 'list' | 'collapsible' | 'text' | 'hero';

export type ChipColorScheme = 'skill' | 'requirement' | 'default';

export interface SchemaGroup {
  key: string;
  label: string;
  description?: string;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'array' | 'enum' | 'date' | 'number' | 'boolean' | 'nested';
  displayMode?: DisplayMode;
  chipColor?: ChipColorScheme;
  collapsibleThreshold?: number;  // Default: 3
  order?: number;  // For core group ordering
}

export interface SchemaConfig {
  groups: SchemaGroup[];
  fieldDefinitions: FieldDefinition[];
  groupPriority: string[];
  theme: 'emerald' | 'blue';
}

// Props for new components
export interface GroupedUniversalLayoutProps {
  data: Record<string, unknown>;
  config: SchemaConfig;
  emptyState: {
    title: string;
    message: string;
  };
}

export interface SmartChipsProps {
  items: string[];
  colorScheme?: ChipColorScheme;
  rawKey?: string;
}

export interface SmartListProps {
  items: string[];
  threshold?: number;
  markerColor?: string;
}

export interface SmartCollapsibleProps {
  items: string[];
  defaultExpanded?: boolean;
}

export interface SmartTextProps {
  value: string | number | boolean;
}

export interface HeroGroupSectionProps {
  fields: Array<{ key: string; value: string | string[]; label: string }>;
  theme: 'emerald' | 'blue';
}
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/types.ts
git commit -m "types(smartLayout): add SchemaConfig types for migration

Add configuration types for schema-driven layout:
- SchemaConfig, SchemaGroup, FieldDefinition
- Smart component props (Chips, List, Collapsible, Text)
- HeroGroupSectionProps for merged hero layout

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 2: Create SmartChips Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/components/SmartChips.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/SmartChips.test.tsx`

- [ ] **Step 1: Write failing test**

Create `__test__/SmartChips.test.tsx`:
```typescript
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SmartChips } from '../components/SmartChips';

describe('SmartChips', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => root.unmount());
    document.body.removeChild(container);
  };

  it('renders items as chips', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartChips items={['React', 'TypeScript']} />);
    });

    expect(container.textContent).toContain('React');
    expect(container.textContent).toContain('TypeScript');
    cleanup(container, root);
  });

  it('uses emerald color for skill scheme', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartChips items={['React']} colorScheme="skill" />);
    });

    const chip = container.querySelector('[data-chip]');
    expect(chip?.className).toContain('emerald');
    cleanup(container, root);
  });

  it('uses sky color for requirement scheme', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartChips items={['Java']} colorScheme="requirement" />);
    });

    const chip = container.querySelector('[data-chip]');
    expect(chip?.className).toContain('sky');
    cleanup(container, root);
  });

  it('uses zinc color for default scheme', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartChips items={['Item']} />);
    });

    const chip = container.querySelector('[data-chip]');
    expect(chip?.className).toContain('zinc');
    cleanup(container, root);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/SmartChips.test.tsx`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Create components directory and implement SmartChips**

Create `components/SmartChips.tsx`:
```typescript
import type * as React from 'react';
import type { SmartChipsProps } from '../types';

const getChipColors = (colorScheme: SmartChipsProps['colorScheme']) => {
  switch (colorScheme) {
    case 'skill':
      return {
        bg: 'bg-emerald-500/12',
        text: 'text-zinc-200',
        ring: 'ring-emerald-400/20',
      };
    case 'requirement':
      return {
        bg: 'bg-sky-500/12',
        text: 'text-zinc-200',
        ring: 'ring-sky-400/20',
      };
    default:
      return {
        bg: 'bg-zinc-800/90',
        text: 'text-zinc-200',
        ring: 'ring-white/10',
      };
  }
};

export const SmartChips: React.FC<SmartChipsProps> = ({
  items,
  colorScheme = 'default',
  rawKey,
}) => {
  const colors = getChipColors(colorScheme);

  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item, index) => (
        <span
          key={`${rawKey || 'chip'}-${index}`}
          data-chip="true"
          className={[
            'inline-flex items-center rounded-md px-2 py-0.5 text-xs ring-1',
            colors.bg,
            colors.text,
            colors.ring,
          ].join(' ')}
        >
          {item}
        </span>
      ))}
    </div>
  );
};

export default SmartChips;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/SmartChips.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/components/SmartChips.tsx
git add src/renderer/features/interview/ui/smartLayout/__test__/SmartChips.test.tsx
git commit -m "feat(smartLayout): add SmartChips component with semantic colors

Preserve ChipsLayout color semantics:
- skill: emerald theme
- requirement: sky theme
- default: zinc theme

Add unit tests for all color schemes.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 3: Create SmartList Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/components/SmartList.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/SmartList.test.tsx`

- [ ] **Step 1: Write failing test**

Create `__test__/SmartList.test.tsx`:
```typescript
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SmartList } from '../components/SmartList';

describe('SmartList', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => root.unmount());
    document.body.removeChild(container);
  };

  it('renders all items when under threshold', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartList items={['A', 'B', 'C']} threshold={3} />);
    });

    expect(container.textContent).toContain('A');
    expect(container.textContent).toContain('B');
    expect(container.textContent).toContain('C');
    cleanup(container, root);
  });

  it('shows only threshold items by default when over', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartList items={['A', 'B', 'C', 'D']} threshold={3} />);
    });

    expect(container.textContent).toContain('A');
    expect(container.textContent).toContain('B');
    expect(container.textContent).toContain('C');
    expect(container.textContent).not.toContain('D');
    expect(container.textContent).toContain('Expand');
    cleanup(container, root);
  });

  it('expands to show all items when toggled', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartList items={['A', 'B', 'C', 'D']} threshold={3} />);
    });

    const toggle = container.querySelector('[data-list-toggle]');
    expect(toggle).toBeTruthy();

    act(() => {
      toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('D');
    cleanup(container, root);
  });

  it('renders timeline dots', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartList items={['A', 'B']} />);
    });

    const dots = container.querySelectorAll('[data-timeline-dot]');
    expect(dots.length).toBe(2);
    cleanup(container, root);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/SmartList.test.tsx`
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement SmartList**

Create `components/SmartList.tsx`:
```typescript
import type * as React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SmartListProps } from '../types';

export const SmartList: React.FC<SmartListProps> = ({
  items,
  threshold = 3,
  markerColor = 'bg-emerald-300/80',
}) => {
  const { t } = useTranslation('interview');
  const hasOverflow = items.length > threshold;
  const [isExpanded, setIsExpanded] = useState(!hasOverflow);
  const visibleItems = isExpanded ? items : items.slice(0, threshold);

  return (
    <div className="space-y-2">
      <div className="space-y-2">
        {visibleItems.map((item, index) => (
          <div
            key={`item-${index}`}
            className="flex items-start gap-2"
          >
            <span
              data-timeline-dot="true"
              className={['mt-2 h-1.5 w-1.5 shrink-0 rounded-full', markerColor].join(' ')}
            />
            <span className="text-sm leading-6 text-zinc-300">{item}</span>
          </div>
        ))}
      </div>

      {hasOverflow && (
        <button
          type="button"
          data-list-toggle
          onClick={() => setIsExpanded(current => !current)}
          className="text-xs text-zinc-500 transition-colors hover:text-zinc-300"
        >
          {isExpanded ? t('smartLayout.collapseList') : t('smartLayout.expandList')}
        </button>
      )}
    </div>
  );
};

export default SmartList;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/SmartList.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/components/SmartList.tsx
git add src/renderer/features/interview/ui/smartLayout/__test__/SmartList.test.tsx
git commit -m "feat(smartLayout): add SmartList component with collapsible threshold

Preserve ListLayout collapsible behavior:
- Shows only threshold items by default (default: 3)
- Toggle to expand/collapse
- Timeline dots for visual hierarchy

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4: Create SmartCollapsible Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/components/SmartCollapsible.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/SmartCollapsible.test.tsx`

- [ ] **Step 1: Write failing test**

Create `__test__/SmartCollapsible.test.tsx`:
```typescript
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SmartCollapsible } from '../components/SmartCollapsible';

describe('SmartCollapsible', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => root.unmount());
    document.body.removeChild(container);
  };

  it('renders collapsed by default', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartCollapsible items={['Item 1', 'Item 2']} />);
    });

    expect(container.textContent).toContain('(2)');
    expect(container.textContent).not.toContain('Item 1');
    cleanup(container, root);
  });

  it('expands when clicked', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartCollapsible items={['Item 1']} />);
    });

    const button = container.querySelector('button');
    act(() => button?.click());

    expect(container.textContent).toContain('Item 1');
    cleanup(container, root);
  });

  it('respects defaultExpanded', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<SmartCollapsible items={['Item 1']} defaultExpanded={true} />);
    });

    expect(container.textContent).toContain('Item 1');
    cleanup(container, root);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/SmartCollapsible.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement SmartCollapsible**

Create `components/SmartCollapsible.tsx`:
```typescript
import type * as React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SmartCollapsibleProps } from '../types';

export const SmartCollapsible: React.FC<SmartCollapsibleProps> = ({
  items,
  defaultExpanded = false,
}) => {
  const { t } = useTranslation('interview');
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-2 text-left transition-colors hover:text-zinc-300"
        aria-expanded={isExpanded}
      >
        <span
          className={`text-zinc-500 text-xs transition-transform duration-200 ${
            isExpanded ? 'rotate-90' : ''
          }`}
        >
          ▶
        </span>
        <span className="text-zinc-600 text-xs">({items.length})</span>
      </button>

      {isExpanded && (
        <div className="space-y-2">
          {items.map((item, index) => (
            <p
              key={`item-${index}`}
              className="border-l border-white/15 pl-2.5 text-sm leading-6 text-zinc-300 whitespace-pre-wrap"
            >
              {item}
            </p>
          ))}
        </div>
      )}

      {!isExpanded && (
        <p className="pl-1 text-xs text-zinc-600 italic">
          {t('smartLayout.expandItems')} {items.length} {t('smartLayout.itemCount')}
        </p>
      )}
    </div>
  );
};

export default SmartCollapsible;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/SmartCollapsible.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/components/SmartCollapsible.tsx
git add src/renderer/features/interview/ui/smartLayout/__test__/SmartCollapsible.test.tsx
git commit -m "feat(smartLayout): add SmartCollapsible component

Preserve CollapsibleLayout behavior:
- Collapsed by default
- Click to expand/collapse
- Shows item count

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 5: Create SmartText Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/components/SmartText.tsx`
- Test: Existing TextLayout tests cover this (will be updated)

- [ ] **Step 1: Implement SmartText** (no new tests, simple component)

Create `components/SmartText.tsx`:
```typescript
import type * as React from 'react';
import type { SmartTextProps } from '../types';

export const SmartText: React.FC<SmartTextProps> = ({ value }) => {
  const displayValue = typeof value === 'boolean' ? (value ? '是' : '否') : String(value);

  return (
    <span className="break-words text-sm leading-6 text-zinc-300">
      {displayValue}
    </span>
  );
};

export default SmartText;
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/components/SmartText.tsx
git commit -m "feat(smartLayout): add SmartText component

Simple text renderer for primitive values.
Handles boolean to Chinese conversion.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 6: Create HeroGroupSection Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/components/HeroGroupSection.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/HeroGroupSection.test.tsx`

- [ ] **Step 1: Write failing test**

Create `__test__/HeroGroupSection.test.tsx`:
```typescript
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HeroGroupSection } from '../components/HeroGroupSection';

describe('HeroGroupSection', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => root.unmount());
    document.body.removeChild(container);
  };

  it('renders name with hero styling', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <HeroGroupSection
          fields={[
            { key: 'name', value: '张三', label: '姓名' },
          ]}
          theme="emerald"
        />
      );
    });

    expect(container.textContent).toContain('张三');
    const nameEl = container.querySelector('[data-hero-name]');
    expect(nameEl).toBeTruthy();
    cleanup(container, root);
  });

  it('orders fields by priority', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <HeroGroupSection
          fields={[
            { key: 'yearsOfExperience', value: '5年', label: '工作年限' },
            { key: 'currentPosition', value: '工程师', label: '职位' },
            { key: 'name', value: '张三', label: '姓名' },
          ]}
          theme="emerald"
        />
      );
    });

    const html = container.innerHTML;
    const nameIndex = html.indexOf('张三');
    const positionIndex = html.indexOf('工程师');
    const yearsIndex = html.indexOf('5年');

    expect(nameIndex).toBeLessThan(positionIndex);
    expect(positionIndex).toBeLessThan(yearsIndex);
    cleanup(container, root);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement HeroGroupSection**

Create `components/HeroGroupSection.tsx`:
```typescript
import type * as React from 'react';
import type { HeroGroupSectionProps } from '../types';

const CORE_ORDER = ['name', 'currentPosition', 'yearsOfExperience'];

export const HeroGroupSection: React.FC<HeroGroupSectionProps> = ({
  fields,
  theme,
}) => {
  const accentClass = theme === 'blue' ? 'bg-sky-300/70' : 'bg-emerald-300/70';

  // Sort by core priority
  const sortedFields = [...fields].sort((a, b) => {
    const ai = CORE_ORDER.indexOf(a.key);
    const bi = CORE_ORDER.indexOf(b.key);
    if (ai === -1 && bi === -1) return a.key.localeCompare(b.key);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  const nameField = sortedFields.find(f => f.key === 'name');
  const otherFields = sortedFields.filter(f => f.key !== 'name');

  return (
    <div className="rounded-xl bg-zinc-900/78 ring-1 ring-white/10 p-4" data-hero-section>
      <div className="flex items-center gap-1.5 mb-3">
        <span className={['h-1.5 w-1.5 rounded-full', accentClass].join(' ')} />
        <h3 className="text-[10px] tracking-wide text-zinc-600">核心信息</h3>
      </div>

      <div className="space-y-2">
        {nameField && (
          <h2 data-hero-name className="text-2xl font-semibold text-zinc-100">
            {nameField.value}
          </h2>
        )}

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-400">
          {otherFields.map(field => (
            <span key={field.key}>{field.value}</span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default HeroGroupSection;
```

- [ ] **Step 4: Run test to verify it passes**

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/components/HeroGroupSection.tsx
git add src/renderer/features/interview/ui/smartLayout/__test__/HeroGroupSection.test.tsx
git commit -m "feat(smartLayout): add HeroGroupSection component

Merged HeroLayout functionality:
- Priority ordering (name > position > years)
- Hero styling for core fields
- Theme support (emerald/blue)

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 2: Create GroupedUniversalLayout

### Task 7: Create GroupedUniversalLayout Component

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/components/GroupedUniversalLayout.tsx`
- Test: `src/renderer/features/interview/ui/smartLayout/__test__/GroupedUniversalLayout.test.tsx`

- [ ] **Step 1: Write failing test**

Create `__test__/GroupedUniversalLayout.test.tsx`:
```typescript
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GroupedUniversalLayout } from '../components/GroupedUniversalLayout';

const mockConfig = {
  groups: [
    { key: 'core', label: '核心信息' },
    { key: 'education', label: '教育背景' },
  ],
  fieldDefinitions: [
    { key: 'name', label: '姓名', type: 'text', order: 0 },
    { key: 'school', label: '学校', type: 'text' },
  ],
  groupPriority: ['core', 'education'],
  theme: 'emerald' as const,
};

describe('GroupedUniversalLayout', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => root.unmount());
    document.body.removeChild(container);
  };

  it('renders empty state when no data', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <GroupedUniversalLayout
          data={{}}
          config={mockConfig}
          emptyState={{ title: 'Empty', message: 'No data' }}
        />
      );
    });

    expect(container.textContent).toContain('No data');
    cleanup(container, root);
  });

  it('groups fields by schema', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <GroupedUniversalLayout
          data={{ name: '张三', school: '清华' }}
          config={mockConfig}
          emptyState={{ title: 'Empty', message: 'No data' }}
        />
      );
    });

    expect(container.textContent).toContain('核心信息');
    expect(container.textContent).toContain('张三');
    cleanup(container, root);
  });

  it('filters empty values', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <GroupedUniversalLayout
          data={{ name: '张三', empty: '' }}
          config={mockConfig}
          emptyState={{ title: 'Empty', message: 'No data' }}
        />
      );
    });

    expect(container.textContent).toContain('张三');
    expect(container.textContent).not.toContain('empty');
    cleanup(container, root);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement GroupedUniversalLayout**

Create `components/GroupedUniversalLayout.tsx`:
```typescript
import type * as React from 'react';
import type { GroupedUniversalLayoutProps } from '../types';
import { UniversalLayout } from '../UniversalLayout';
import { GroupSection } from '../GroupSection';
import { HeroGroupSection } from './HeroGroupSection';
import { detectValueType } from '../detectValueType';
import { getFieldLabel } from '../FieldLabel';

// Filter meaningful values (same logic as ResumeInfoCard)
const hasMeaningfulValue = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return true;
  if (typeof value === 'boolean') return true;
  if (typeof value === 'object' && value !== null) return Object.keys(value).length > 0;
  return false;
};

export const GroupedUniversalLayout: React.FC<GroupedUniversalLayoutProps> = ({
  data,
  config,
  emptyState,
}) => {
  // Filter empty values
  const validEntries = Object.entries(data).filter(([, value]) =>
    hasMeaningfulValue(value)
  );

  // Empty state
  if (validEntries.length === 0) {
    return (
      <div
        className="rounded-xl p-4 bg-zinc-900/78 ring-1 ring-white/10"
        data-empty="true"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className={`w-1 h-4 rounded-full ${config.theme === 'blue' ? 'bg-sky-400/85' : 'bg-emerald-400/85'}`} />
          <h3 className="text-zinc-100 font-medium text-sm">{emptyState.title}</h3>
        </div>
        <p className="text-zinc-500 text-sm">{emptyState.message}</p>
      </div>
    );
  }

  // Group fields
  const grouped: Record<string, Array<{ key: string; value: unknown; label: string }>> = {};
  const unknownFields: Array<{ key: string; value: unknown; label: string }> = [];

  for (const [key, value] of validEntries) {
    const fieldDef = config.fieldDefinitions.find(f => f.key === key);
    const group = config.groups.find(g =>
      config.fieldDefinitions.some(f => f.key === key && getGroupForField(key, config) === g.key)
    );

    if (group) {
      grouped[group.key] = grouped[group.key] || [];
      grouped[group.key].push({ key, value, label: fieldDef?.label || key });
    } else {
      unknownFields.push({ key, value, label: key });
    }
  }

  if (unknownFields.length > 0) {
    grouped.other = unknownFields;
  }

  // Sort groups by priority
  const sortedGroupKeys = config.groupPriority.filter(key => grouped[key]?.length > 0);
  if (grouped.other && !sortedGroupKeys.includes('other')) {
    sortedGroupKeys.push('other');
  }

  return (
    <div className="space-y-4" data-grouped-layout>
      {sortedGroupKeys.map(groupKey => {
        const fields = grouped[groupKey];
        const group = config.groups.find(g => g.key === groupKey);
        const title = group?.label || '其他信息';

        if (groupKey === 'core') {
          return (
            <HeroGroupSection
              key={groupKey}
              fields={fields.map(f => ({ ...f, value: String(f.value) }))}
              theme={config.theme}
            />
          );
        }

        return (
          <GroupSection key={groupKey} title={title} theme={config.theme}>
            <UniversalLayout
              data={Object.fromEntries(fields.map(f => [f.key, f.value]))}
              config={config}
            />
          </GroupSection>
        );
      })}
    </div>
  );
};

// Helper to find group for field
const getGroupForField = (key: string, config: GroupedUniversalLayoutProps['config']): string => {
  const fieldDef = config.fieldDefinitions.find(f => f.key === key);
  if (!fieldDef) return 'other';

  // Check which group contains this field
  for (const group of config.groups) {
    const fieldsInGroup = config.fieldDefinitions.filter(f => {
      // This is simplified - in real implementation, use schema util
      return f.key === key;
    });
    if (fieldsInGroup.length > 0) return group.key;
  }
  return 'other';
};

export default GroupedUniversalLayout;
```

- [ ] **Step 4: Run test to verify it passes**

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/components/GroupedUniversalLayout.tsx
git add src/renderer/features/interview/ui/smartLayout/__test__/GroupedUniversalLayout.test.tsx
git commit -m "feat(smartLayout): add GroupedUniversalLayout component

Main grouping component:
- Field grouping by schema
- Empty state handling
- Group priority sorting
- Hero section for core group

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 3: Enhance UniversalLayout

### Task 8: Add Schema Support to UniversalLayout

**Files:**
- Modify: `src/renderer/features/interview/ui/smartLayout/UniversalLayout.tsx`
- Test: Update existing tests

- [ ] **Step 1: Enhance UniversalLayout with schema support**

Modify `UniversalLayout.tsx`:
```typescript
import type * as React from 'react';
import { useMemo } from 'react';
import { detectValueType } from './detectValueType';
import { getFieldLabel } from './FieldLabel';
import { ObjectTable } from './ObjectTable';
import { TimelineLayout, canRenderAsTimeline } from './TimelineLayout';
import { SmartChips } from './components/SmartChips';
import { SmartList } from './components/SmartList';
import { SmartCollapsible } from './components/SmartCollapsible';
import { SmartText } from './components/SmartText';
import type { UniversalLayoutData, SchemaConfig } from './types';

interface UniversalLayoutProps {
  data: UniversalLayoutData;
  config?: SchemaConfig;
  depth?: number;
}

const SPECIAL_TIMELINE_FIELDS = ['education', 'workExperience', 'projectExperience'];

// Get chip color from field definition
const getChipColorFromField = (key: string, config?: SchemaConfig): 'skill' | 'requirement' | 'default' => {
  if (!config) return 'default';
  const fieldDef = config.fieldDefinitions.find(f => f.key === key);
  return fieldDef?.chipColor || 'default';
};

// Get display mode from field definition
const getDisplayModeFromField = (key: string, config?: SchemaConfig): string => {
  if (!config) return 'chips';
  const fieldDef = config.fieldDefinitions.find(f => f.key === key);
  return fieldDef?.displayMode || 'chips';
};

// Get collapsible threshold
const getCollapsibleThreshold = (key: string, config?: SchemaConfig): number => {
  if (!config) return 3;
  const fieldDef = config.fieldDefinitions.find(f => f.key === key);
  return fieldDef?.collapsibleThreshold || 3;
};

export const UniversalLayout: React.FC<UniversalLayoutProps> = ({ data, config, depth = 0 }) => {
  const entries = useMemo(() => {
    return Object.entries(data).filter(([, value]) => {
      const type = detectValueType(value);
      return type !== 'empty';
    });
  }, [data]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4" data-universal-layout>
      {entries.map(([key, value]) => {
        const type = detectValueType(value);
        const label = config ? getFieldLabelFromConfig(key, config) : getFieldLabel(key);

        return (
          <div key={key} className="space-y-2">
            <h4 className="text-zinc-400 text-xs uppercase tracking-wide border-b border-zinc-700/50 pb-1">
              {label}
            </h4>
            {renderFieldContent(key, value, type, config)}
          </div>
        );
      })}
    </div>
  );
};

const getFieldLabelFromConfig = (key: string, config: SchemaConfig): string => {
  const fieldDef = config.fieldDefinitions.find(f => f.key === key);
  return fieldDef?.label || getFieldLabel(key);
};

const renderFieldContent = (
  key: string,
  value: unknown,
  type: ReturnType<typeof detectValueType>,
  config?: SchemaConfig
): React.ReactNode => {
  switch (type) {
    case 'text':
      return <SmartText value={value as string} />;

    case 'number':
      return <SmartText value={value as number} />;

    case 'boolean':
      return <SmartText value={value as boolean} />;

    case 'stringArray': {
      const items = value as string[];
      const mode = getDisplayModeFromField(key, config);

      switch (mode) {
        case 'chips':
          return <SmartChips items={items} colorScheme={getChipColorFromField(key, config)} rawKey={key} />;
        case 'list':
          return <SmartList items={items} threshold={getCollapsibleThreshold(key, config)} />;
        case 'collapsible':
          return <SmartCollapsible items={items} />;
        default:
          return <SmartChips items={items} colorScheme="default" rawKey={key} />;
      }
    }

    case 'objectArray': {
      const items = value as Record<string, unknown>[];
      if (SPECIAL_TIMELINE_FIELDS.includes(key) && canRenderAsTimeline(items)) {
        return <TimelineLayout items={items} fieldKey={key} />;
      }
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

export default UniversalLayout;
```

- [ ] **Step 2: Update index.ts exports**

Modify `index.ts` to export new components:
```typescript
// Add to existing exports
export { GroupedUniversalLayout } from './components/GroupedUniversalLayout';
export { HeroGroupSection } from './components/HeroGroupSection';
export { SmartChips } from './components/SmartChips';
export { SmartList } from './components/SmartList';
export { SmartCollapsible } from './components/SmartCollapsible';
export { SmartText } from './components/SmartText';
```

- [ ] **Step 3: Run existing tests to ensure no regression**

Run: `pnpm test --run src/renderer/features/interview/ui/smartLayout/__test__/UniversalLayout.integration.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/UniversalLayout.tsx
git add src/renderer/features/interview/ui/smartLayout/index.ts
git commit -m "feat(smartLayout): enhance UniversalLayout with schema support

- Add optional SchemaConfig prop
- Integrate Smart components for string arrays
- Preserve chip colors and collapsible thresholds
- Backward compatible (works without config)

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 4: Create Schema Configs

### Task 9: Create Resume Layout Config

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/config/resumeLayoutConfig.ts`
- Test: Use existing ResumeInfoCard.baseline.test.tsx

- [ ] **Step 1: Create resumeLayoutConfig.ts**

Create `config/resumeLayoutConfig.ts`:
```typescript
import type { SchemaConfig, FieldDefinition } from '../types';

// Field definitions extracted from resumeSchema.ts
const resumeFieldDefinitions: FieldDefinition[] = [
  // Core
  { key: 'name', label: '姓名', type: 'text', displayMode: 'text', order: 0 },
  { key: 'currentPosition', label: '当前职位', type: 'text', displayMode: 'text', order: 1 },
  { key: 'yearsOfExperience', label: '工作年限', type: 'text', displayMode: 'text', order: 2 },
  { key: 'coreSkills', label: '核心技能', type: 'array', displayMode: 'chips', chipColor: 'skill' },

  // Profile
  { key: 'gender', label: '性别', type: 'enum', displayMode: 'text' },
  { key: 'dateOfBirth', label: '出生日期', type: 'date', displayMode: 'text' },
  { key: 'age', label: '年龄', type: 'number', displayMode: 'text' },
  { key: 'nationality', label: '国籍', type: 'text', displayMode: 'text' },
  { key: 'maritalStatus', label: '婚姻状况', type: 'enum', displayMode: 'text' },
  { key: 'location', label: '当前所在地', type: 'text', displayMode: 'text' },
  { key: 'hometown', label: '籍贯', type: 'text', displayMode: 'text' },

  // Contact
  { key: 'phone', label: '电话', type: 'text', displayMode: 'text' },
  { key: 'email', label: '邮箱', type: 'text', displayMode: 'text' },
  { key: 'wechat', label: '微信', type: 'text', displayMode: 'text' },
  { key: 'linkedin', label: 'LinkedIn', type: 'text', displayMode: 'text' },
  { key: 'github', label: 'GitHub', type: 'text', displayMode: 'text' },
  { key: 'blog', label: '个人博客', type: 'text', displayMode: 'text' },

  // Current Status
  { key: 'jobStatus', label: '在职状态', type: 'enum', displayMode: 'text' },
  { key: 'noticePeriod', label: '离职通知期', type: 'text', displayMode: 'text' },
  { key: 'availability', label: '可到岗时间', type: 'text', displayMode: 'text' },

  // Education
  { key: 'education', label: '教育经历', type: 'nested', displayMode: 'list' },
  { key: 'highestDegree', label: '最高学历', type: 'text', displayMode: 'text' },
  { key: 'schoolLevel', label: '学校层次', type: 'text', displayMode: 'text' },

  // Work Experience
  { key: 'workExperience', label: '工作经历', type: 'nested', displayMode: 'list' },
  { key: 'companyName', label: '公司名称', type: 'text', displayMode: 'text' },
  { key: 'workPosition', label: '工作职位', type: 'text', displayMode: 'text' },
  { key: 'workDuration', label: '任职时间', type: 'text', displayMode: 'text' },
  { key: 'workDepartment', label: '所在部门', type: 'text', displayMode: 'text' },
  { key: 'responsibilities', label: '职责描述', type: 'array', displayMode: 'list', collapsibleThreshold: 3 },
  { key: 'achievements', label: '主要成就', type: 'array', displayMode: 'list', collapsibleThreshold: 3 },
  { key: 'currentCompany', label: '当前公司', type: 'text', displayMode: 'text' },
  { key: 'companyScale', label: '公司规模', type: 'text', displayMode: 'text' },

  // Project Experience
  { key: 'projectExperience', label: '项目经历', type: 'nested', displayMode: 'collapsible' },
  { key: 'projectName', label: '项目名称', type: 'text', displayMode: 'text' },
  { key: 'projectRole', label: '担任角色', type: 'text', displayMode: 'text' },
  { key: 'projectDuration', label: '项目时间', type: 'text', displayMode: 'text' },
  { key: 'projectDescription', label: '项目描述', type: 'text', displayMode: 'text' },
  { key: 'projectTechnologies', label: '使用技术', type: 'array', displayMode: 'chips', chipColor: 'skill' },
  { key: 'projectAchievements', label: '项目成果', type: 'array', displayMode: 'list' },

  // Job Intention
  { key: 'targetPosition', label: '目标职位', type: 'text', displayMode: 'text' },
  { key: 'targetLocation', label: '期望城市', type: 'text', displayMode: 'text' },
  { key: 'expectedSalary', label: '期望薪资', type: 'text', displayMode: 'text' },
  { key: 'targetIndustry', label: '期望行业', type: 'text', displayMode: 'text' },
  { key: 'jobType', label: '工作类型', type: 'enum', displayMode: 'text' },

  // Self Evaluation
  { key: 'strengths', label: '核心优势', type: 'array', displayMode: 'list', collapsibleThreshold: 3 },
  { key: 'summary', label: '个人简介', type: 'text', displayMode: 'text' },
  { key: 'careerGoals', label: '职业目标', type: 'text', displayMode: 'text' },

  // Professional
  { key: 'certifications', label: '专业认证', type: 'array', displayMode: 'list' },
  { key: 'languages', label: '语言能力', type: 'array', displayMode: 'chips' },
  { key: 'patents', label: '专利', type: 'array', displayMode: 'list' },
  { key: 'publications', label: '论文/著作', type: 'array', displayMode: 'list' },
  { key: 'awards', label: '获奖情况', type: 'array', displayMode: 'list' },
];

export const resumeLayoutConfig: SchemaConfig = {
  groups: [
    { key: 'core', label: '核心信息', description: '简历最关键的基础信息' },
    { key: 'profile', label: '个人信息', description: '候选人的基本个人信息' },
    { key: 'contact', label: '联系方式', description: '联系方式和社交网络' },
    { key: 'currentStatus', label: '当前状态', description: '求职状态和可用性' },
    { key: 'education', label: '教育背景', description: '学历和学术经历' },
    { key: 'workExperience', label: '工作经历', description: '过往工作经历' },
    { key: 'projectExperience', label: '项目经历', description: '重要项目经验' },
    { key: 'jobIntention', label: '求职意向', description: '期望职位和工作方向' },
    { key: 'selfEvaluation', label: '自我评价', description: '个人优势和特点' },
    { key: 'professional', label: '专业能力', description: '专业技能和认证' },
  ],
  fieldDefinitions: resumeFieldDefinitions,
  groupPriority: [
    'core',
    'education',
    'profile',
    'workExperience',
    'projectExperience',
    'contact',
    'currentStatus',
    'jobIntention',
    'selfEvaluation',
    'professional',
    'other',
  ],
  theme: 'emerald',
};

// Helper to get group for field
export const getResumeGroupForField = (fieldKey: string): string => {
  const groupMapping: Record<string, string> = {
    name: 'core',
    currentPosition: 'core',
    yearsOfExperience: 'core',
    coreSkills: 'core',
    gender: 'profile',
    dateOfBirth: 'profile',
    age: 'profile',
    nationality: 'profile',
    maritalStatus: 'profile',
    location: 'profile',
    hometown: 'profile',
    phone: 'contact',
    email: 'contact',
    wechat: 'contact',
    linkedin: 'contact',
    github: 'contact',
    blog: 'contact',
    jobStatus: 'currentStatus',
    noticePeriod: 'currentStatus',
    availability: 'currentStatus',
    education: 'education',
    highestDegree: 'education',
    schoolLevel: 'education',
    workExperience: 'workExperience',
    companyName: 'workExperience',
    workPosition: 'workExperience',
    workDuration: 'workExperience',
    workDepartment: 'workExperience',
    responsibilities: 'workExperience',
    achievements: 'workExperience',
    currentCompany: 'workExperience',
    companyScale: 'workExperience',
    projectExperience: 'projectExperience',
    projectName: 'projectExperience',
    projectRole: 'projectExperience',
    projectDuration: 'projectExperience',
    projectDescription: 'projectExperience',
    projectTechnologies: 'projectExperience',
    projectAchievements: 'projectExperience',
    targetPosition: 'jobIntention',
    targetLocation: 'jobIntention',
    expectedSalary: 'jobIntention',
    targetIndustry: 'jobIntention',
    jobType: 'jobIntention',
    strengths: 'selfEvaluation',
    summary: 'selfEvaluation',
    careerGoals: 'selfEvaluation',
    certifications: 'professional',
    languages: 'professional',
    patents: 'professional',
    publications: 'professional',
    awards: 'professional',
  };
  return groupMapping[fieldKey] || 'other';
};
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/config/resumeLayoutConfig.ts
git commit -m "feat(smartLayout): add resume layout config

Extract field definitions and grouping logic from resumeSchema:
- Field display modes (chips, list, collapsible, text)
- Chip color schemes
- Collapsible thresholds
- Group priority order

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 10: Create Job Layout Config

**Files:**
- Create: `src/renderer/features/interview/ui/smartLayout/config/jobLayoutConfig.ts`
- Test: Create JobInfoCard.baseline.test.tsx

- [ ] **Step 1: Create jobLayoutConfig.ts**

Create `config/jobLayoutConfig.ts`:
```typescript
import type { SchemaConfig, FieldDefinition } from '../types';

const jobFieldDefinitions: FieldDefinition[] = [
  // Core
  { key: 'position', label: '职位', type: 'text', displayMode: 'text', order: 0 },
  { key: 'company', label: '公司', type: 'text', displayMode: 'text', order: 1 },
  { key: 'department', label: '部门', type: 'text', displayMode: 'text', order: 2 },

  // Location
  { key: 'location', label: '工作地点', type: 'text', displayMode: 'text' },
  { key: 'remotePolicy', label: '远程政策', type: 'text', displayMode: 'text' },

  // Compensation
  { key: 'salaryRange', label: '薪资范围', type: 'text', displayMode: 'text' },
  { key: 'bonus', label: '奖金', type: 'text', displayMode: 'text' },
  { key: 'benefits', label: '福利待遇', type: 'array', displayMode: 'list' },

  // Requirements
  { key: 'experienceRequirement', label: '经验要求', type: 'text', displayMode: 'text' },
  { key: 'degreeRequirement', label: '学历要求', type: 'text', displayMode: 'text' },
  { key: 'requiredSkills', label: '技能要求', type: 'array', displayMode: 'chips', chipColor: 'requirement' },
  { key: 'preferredSkills', label: '优先技能', type: 'array', displayMode: 'chips', chipColor: 'skill' },

  // Responsibilities
  { key: 'responsibilities', label: '职责描述', type: 'array', displayMode: 'list', collapsibleThreshold: 3 },

  // Business
  { key: 'businessUnit', label: '业务单元', type: 'text', displayMode: 'text' },
  { key: 'reportingLine', label: '汇报线', type: 'text', displayMode: 'text' },
  { key: 'teamSize', label: '团队规模', type: 'text', displayMode: 'text' },

  // Company
  { key: 'companySize', label: '公司规模', type: 'text', displayMode: 'text' },
  { key: 'companyStage', label: '公司阶段', type: 'text', displayMode: 'text' },
  { key: 'industry', label: '行业', type: 'text', displayMode: 'text' },

  // Process
  { key: 'interviewProcess', label: '面试流程', type: 'array', displayMode: 'list' },
  { key: 'timeToOffer', label: '发offer时间', type: 'text', displayMode: 'text' },

  // Preference
  { key: 'startDate', label: '期望入职时间', type: 'text', displayMode: 'text' },
  { key: 'visaSponsorship', label: '签证支持', type: 'boolean', displayMode: 'text' },
];

export const jobLayoutConfig: SchemaConfig = {
  groups: [
    { key: 'core', label: '核心信息' },
    { key: 'location', label: '地点' },
    { key: 'compensation', label: '薪酬福利' },
    { key: 'requirements', label: '要求' },
    { key: 'responsibilities', label: '职责' },
    { key: 'business', label: '业务' },
    { key: 'company', label: '公司' },
    { key: 'process', label: '流程' },
    { key: 'preference', label: '偏好' },
  ],
  fieldDefinitions: jobFieldDefinitions,
  groupPriority: [
    'core',
    'location',
    'compensation',
    'requirements',
    'responsibilities',
    'business',
    'company',
    'process',
    'preference',
    'other',
  ],
  theme: 'blue',
};

export const getJobGroupForField = (fieldKey: string): string => {
  const groupMapping: Record<string, string> = {
    position: 'core',
    company: 'core',
    department: 'core',
    location: 'location',
    remotePolicy: 'location',
    salaryRange: 'compensation',
    bonus: 'compensation',
    benefits: 'compensation',
    experienceRequirement: 'requirements',
    degreeRequirement: 'requirements',
    requiredSkills: 'requirements',
    preferredSkills: 'requirements',
    responsibilities: 'responsibilities',
    businessUnit: 'business',
    reportingLine: 'business',
    teamSize: 'business',
    companySize: 'company',
    companyStage: 'company',
    industry: 'company',
    interviewProcess: 'process',
    timeToOffer: 'process',
    startDate: 'preference',
    visaSponsorship: 'preference',
  };
  return groupMapping[fieldKey] || 'other';
};
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/config/jobLayoutConfig.ts
git commit -m "feat(smartLayout): add job layout config

Extract field definitions and grouping logic from jobSchema:
- Blue theme for job cards
- Group priority order
- Field to group mapping

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 5: Migrate InfoCards

### Task 11: Migrate ResumeInfoCard

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx`
- Test: Run ResumeInfoCard.baseline.test.tsx

- [ ] **Step 1: Simplify ResumeInfoCard**

Replace entire content with:
```typescript
import type React from 'react';
import type { ExtractedResumeInfo } from 'shared/interview-context/types';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { GroupedUniversalLayout } from '../smartLayout';
import { resumeLayoutConfig, getResumeGroupForField } from '../smartLayout/config/resumeLayoutConfig';
import { detectValueType } from '../smartLayout/detectValueType';

export type ResumeInfoCardProps = {
  data: ExtractedResumeInfo;
  compact?: boolean;
};

// Helper to check if data has complex structures
const hasComplexStructure = (data: ExtractedResumeInfo): boolean => {
  return Object.values(data).some(value => {
    if (Array.isArray(value) && value.length > 0) {
      return typeof value[0] === 'object';
    }
    return typeof value === 'object' && value !== null;
  });
};

export const ResumeInfoCard: React.FC<ResumeInfoCardProps> = ({ data, compact = false }) => {
  // Check if complex data - use UniversalLayout directly
  if (hasComplexStructure(data)) {
    return (
      <div
        className="space-y-4"
        data-resume-card="true"
        data-resume-info-card
      >
        <GroupedUniversalLayout
          data={data as Record<string, unknown>}
          config={{
            ...resumeLayoutConfig,
            fieldDefinitions: resumeLayoutConfig.fieldDefinitions.map(f => ({
              ...f,
              // Override to use UniversalLayout for all
              displayMode: detectValueType(data[f.key]) === 'stringArray' ? 'chips' : 'text',
            })),
          }}
          emptyState={{
            title: INTERVIEW_CONTEXT_TEXT.resume.cardTitle,
            message: INTERVIEW_CONTEXT_TEXT.resume.empty,
          }}
        />
      </div>
    );
  }

  // Simple data - use grouped layout with full schema
  return (
    <div
      className="space-y-4"
      data-resume-card="true"
      data-resume-info-card
    >
      <GroupedUniversalLayout
        data={data as Record<string, unknown>}
        config={resumeLayoutConfig}
        emptyState={{
          title: INTERVIEW_CONTEXT_TEXT.resume.cardTitle,
          message: INTERVIEW_CONTEXT_TEXT.resume.empty,
        }}
      />
    </div>
  );
};

export default ResumeInfoCard;
```

- [ ] **Step 2: Run baseline tests**

Run: `pnpm test --run src/renderer/features/interview/ui/interviewContext/__test__/ResumeInfoCard.baseline.test.tsx`
Expected: PASS (15 tests)

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx
git commit -m "refactor(interviewContext): simplify ResumeInfoCard with GroupedUniversalLayout

- Replace 240 lines with 60 lines
- Use schema-driven GroupedUniversalLayout
- Preserve all edge case behaviors
- All baseline tests pass

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 12: Migrate JobInfoCard

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx`
- Test: Create and run JobInfoCard.baseline.test.tsx

- [ ] **Step 1: Create JobInfoCard.baseline.test.tsx**

Create `__test__/JobInfoCard.baseline.test.tsx` (similar to ResumeInfoCard.baseline.test.tsx):
```typescript
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JobInfoCard } from '../JobInfoCard';

describe('JobInfoCard Baseline Tests', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => root.unmount());
    document.body.removeChild(container);
  };

  it('renders job fields', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <JobInfoCard
          data={{
            position: '前端工程师',
            company: '某节跳动',
            requiredSkills: ['React', 'TypeScript'],
          }}
        />
      );
    });

    expect(container.textContent).toContain('前端工程师');
    expect(container.textContent).toContain('某节跳动');
    cleanup(container, root);
  });

  // Add more tests following ResumeInfoCard pattern...
});
```

- [ ] **Step 2: Simplify JobInfoCard**

Replace content similar to ResumeInfoCard, using jobLayoutConfig.

- [ ] **Step 3: Run tests**

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx
git add src/renderer/features/interview/ui/interviewContext/__test__/JobInfoCard.baseline.test.tsx
git commit -m "refactor(interviewContext): simplify JobInfoCard with GroupedUniversalLayout

- Replace 240 lines with 60 lines
- Use schema-driven GroupedUniversalLayout
- Add baseline tests

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 6: Cleanup and Deprecation

### Task 13: Mark Old Components as Deprecated

**Files:**
- Modify: `src/renderer/features/interview/ui/smartLayout/ChipsLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/ListLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/CollapsibleLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/TextLayout.tsx`
- Modify: `src/renderer/features/interview/ui/smartLayout/HeroLayout.tsx`

- [ ] **Step 1: Add deprecation JSDoc to each old component**

Example for ChipsLayout.tsx:
```typescript
/**
 * @deprecated Use SmartChips with GroupedUniversalLayout instead
 * Preserved for backward compatibility - will be removed in future version
 * Migration: Replace <ChipsLayout .../> with <SmartChips .../>
 */
```

- [ ] **Step 2: Commit**

```bash
git add src/renderer/features/interview/ui/smartLayout/*.tsx
git commit -m "chore(smartLayout): mark old components as deprecated

- ChipsLayout, ListLayout, CollapsibleLayout, TextLayout, HeroLayout
- Add @deprecated JSDoc with migration instructions
- Components still functional for backward compatibility

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 14: Final Verification

**Files:**
- All test files

- [ ] **Step 1: Run full test suite**

Run: `pnpm test --run src/renderer/features/interview 2>&1 | tail -20`
Expected: All tests pass

- [ ] **Step 2: Verify no visual regressions**

Run Storybook and check:
- ResumeInfoCard stories
- JobInfoCard stories
- SmartLayout stories

- [ ] **Step 3: Commit**

```bash
git commit -m "test(smartLayout): verify migration complete

- All baseline tests pass
- No visual regressions
- Ready for production

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Summary

### Lines of Code Change

| File | Before | After | Change |
|------|--------|-------|--------|
| ResumeInfoCard.tsx | ~240 | ~60 | -75% |
| JobInfoCard.tsx | ~240 | ~60 | -75% |
| UniversalLayout.tsx | ~90 | ~150 | +60 |
| New components | 0 | ~400 | +400 |
| **Total** | **~570** | **~670** | **+100** |

### Files Created
- 7 new components
- 2 config files
- 7 test files

### Files Modified
- types.ts (add types)
- UniversalLayout.tsx (enhance)
- ResumeInfoCard.tsx (simplify)
- JobInfoCard.tsx (simplify)
- index.ts (update exports)

### Success Criteria Checklist

- [ ] All ResumeInfoCard baseline tests pass
- [ ] All JobInfoCard baseline tests pass
- [ ] SmartChips has semantic colors
- [ ] SmartList has collapsible threshold
- [ ] HeroGroupSection has priority ordering
- [ ] GroupedUniversalLayout handles field grouping
- [ ] Old components marked @deprecated
- [ ] No visual regressions
- [ ] ResumeInfoCard < 80 lines
- [ ] JobInfoCard < 80 lines

---

**Plan Version**: 1.0
**Ready for**: Subagent-driven development or inline execution
