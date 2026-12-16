# 分辨率自适应缩放 — 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不同分辨率显示器上保持 UI 物理尺寸一致，通过动态调整 `<html>` 的 `font-size` 让所有 rem 单位等比缩放。

**Architecture:** 新增一个 React hook `useResolutionScale`，读取 `window.screen.height` × `window.devicePixelRatio` 计算物理像素高度，与 1440p 基准比较得出缩放系数，写入 CSS 变量 `--scale-factor`。globals.css 中 `html { font-size: calc(16px * var(--scale-factor, 1)) }` 让所有 rem 值自动缩放。

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, Vitest

---

## 文件结构

```
src/renderer/
├── globals.css                          # 修改: html font-size 缩放规则
├── shared/hooks/
│   ├── index.ts                         # 修改: 导出 useResolutionScale
│   ├── useResolutionScale.ts            # 新增: hook 实现
│   └── __test__/
│       └── useResolutionScale.test.ts   # 新增: 单元测试
└── app/
    ├── AppRoot.tsx                      # 修改: 调用 hook
    └── __test__/
        └── AppRoot.test.tsx             # 修改: 添加 hook 调用断言
```

---

### Task 1: 编写 useResolutionScale hook 单元测试

**Files:**
- Create: `src/renderer/shared/hooks/__test__/useResolutionScale.test.ts`

- [ ] **Step 1: 编写 calcScale 函数的单元测试**

测试覆盖:
- 4K 100% DPI: screen.height=2160, dpr=1 → scale=1.5
- 1440p: screen.height=1440, dpr=1 → scale=1.0
- 1080p: screen.height=1080, dpr=1 → scale=0.75
- 4K Retina (200%): screen.height=1080, dpr=2 → scale=1.5
- jsdom 环境 (screen.height=0): → scale=1 (兜底)
- screen.height 为负数: → scale=1 (兜底)

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

// calcScale 需要从模块中导出用于单独测试
import { calcScale } from '../useResolutionScale';

describe('calcScale', () => {
  const originalScreen = { ...window.screen };
  const originalDPR = window.devicePixelRatio;

  afterEach(() => {
    Object.defineProperty(window, 'screen', {
      value: originalScreen,
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', {
      value: originalDPR,
      configurable: true,
    });
  });

  it('returns 1.5 for 4K at 100% DPI', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 2160 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(calcScale()).toBeCloseTo(1.5);
  });

  it('returns 1.0 for 1440p', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 1440 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(calcScale()).toBeCloseTo(1.0);
  });

  it('returns 0.75 for 1080p', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 1080 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(calcScale()).toBeCloseTo(0.75);
  });

  it('returns 1.5 for 4K Retina (200% DPI)', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 1080 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
    expect(calcScale()).toBeCloseTo(1.5);
  });

  it('returns 1 when screen.height is 0 (jsdom fallback)', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 0 },
      configurable: true,
    });
    expect(calcScale()).toBe(1);
  });

  it('returns 1 when screen.height is negative', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: -1 },
      configurable: true,
    });
    expect(calcScale()).toBe(1);
  });
});
```

- [ ] **Step 2: 运行测试，确认全部 FAIL**

```bash
pnpm vitest --run src/renderer/shared/hooks/__test__/useResolutionScale.test.ts
```

Expected: 全部 6 个测试 FAIL（模块不存在）。

---

### Task 2: 实现 useResolutionScale hook

**Files:**
- Create: `src/renderer/shared/hooks/useResolutionScale.ts`
- Modify: `src/renderer/shared/hooks/index.ts`

- [ ] **Step 1: 实现 hook 和 calcScale**

```ts
import { useEffect } from 'react';

const BASELINE_HEIGHT = 1440;

export function calcScale(): number {
  const cssHeight = window.screen.height;
  if (!Number.isFinite(cssHeight) || cssHeight <= 0) return 1;
  const dpr = window.devicePixelRatio || 1;
  return (cssHeight * dpr) / BASELINE_HEIGHT;
}

export function useResolutionScale(): void {
  useEffect(() => {
    const apply = () => {
      const scale = calcScale();
      document.documentElement.style.setProperty(
        '--scale-factor',
        String(scale),
      );
    };
    apply();

    const mql = window.matchMedia('screen and (min-resolution: 1dppx)');
    mql.addEventListener('change', apply);
    window.addEventListener('resize', apply);

    return () => {
      mql.removeEventListener('change', apply);
      window.removeEventListener('resize', apply);
    };
  }, []);
}
```

- [ ] **Step 2: 从 hooks/index.ts 导出**

```ts
export { useResolutionScale } from './useResolutionScale';
```

- [ ] **Step 3: 运行测试，确认全部 PASS**

```bash
pnpm vitest --run src/renderer/shared/hooks/__test__/useResolutionScale.test.ts
```

Expected: 全部 6 个测试 PASS。

- [ ] **Step 4: 提交**

```bash
git add src/renderer/shared/hooks/useResolutionScale.ts \
        src/renderer/shared/hooks/__test__/useResolutionScale.test.ts \
        src/renderer/shared/hooks/index.ts
git commit -m "feat: 新增 useResolutionScale hook，基于屏幕物理像素计算缩放系数"
```

---

### Task 3: 修改 globals.css 添加根字体缩放

**Files:**
- Modify: `src/renderer/globals.css`

- [ ] **Step 1: 在 `@layer base` 之前添加 html font-size 规则**

在 `src/renderer/globals.css` 的 `@layer base {` 块之前，添加:

```css
/*
 * 分辨率自适应缩放基础规则。
 * --scale-factor 由 useResolutionScale hook 在运行时写入。
 * 默认值 1 确保 CSS 变量未就绪时不影响正常渲染。
 */
html {
  font-size: calc(16px * var(--scale-factor, 1));
}
```

- [ ] **Step 2: 验证 CSS 语法**

```bash
pnpm tailwind:build
```

Expected: 成功构建，无错误。

- [ ] **Step 3: 提交**

```bash
git add src/renderer/globals.css
git commit -m "feat: globals.css 添加 html font-size 缩放规则"
```

---

### Task 4: 在 AppRoot 中调用 hook

**Files:**
- Modify: `src/renderer/app/AppRoot.tsx`
- Modify: `src/renderer/app/__test__/AppRoot.test.tsx`

- [ ] **Step 1: 在 AppRoot 中调用 useResolutionScale**

在 `AppRoot.tsx` 的 imports 中添加:

```ts
import { useResolutionScale } from 'renderer/shared/hooks/useResolutionScale';
```

在组件函数体第一行调用:

```tsx
export function AppRoot() {
  useResolutionScale();

  useEffect(() => {
    // ... existing code
```

- [ ] **Step 2: 更新 AppRoot 测试，mock useResolutionScale**

在 `AppRoot.test.tsx` 中添加 mock:

```ts
vi.mock('renderer/shared/hooks/useResolutionScale', () => ({
  useResolutionScale: vi.fn(),
}));
```

并在测试中断言 hook 被调用:

```ts
import { useResolutionScale } from 'renderer/shared/hooks/useResolutionScale';

// 在测试中添加:
expect(useResolutionScale).toHaveBeenCalled();
```

- [ ] **Step 3: 运行 AppRoot 测试**

```bash
pnpm vitest --run src/renderer/app/__test__/AppRoot.test.tsx
```

Expected: 所有测试 PASS。

- [ ] **Step 4: 提交**

```bash
git add src/renderer/app/AppRoot.tsx \
        src/renderer/app/__test__/AppRoot.test.tsx
git commit -m "feat: AppRoot 调用 useResolutionScale 启用分辨率自适应缩放"
```

---

### Task 5: 全量验证

- [ ] **Step 1: TypeCheck**

```bash
pnpm typecheck
```

Expected: 无错误。

- [ ] **Step 2: Lint**

```bash
pnpm lint
```

Expected: 无错误。

- [ ] **Step 3: 全部测试**

```bash
pnpm test
```

Expected: 全部通过。

---

## 边界处理说明

1. **jsdom/测试环境**: `window.screen.height` 为 0 时 `calcScale()` 返回 1，避免 `font-size: 0px`
2. **多显示器同规格**: `resize` 事件作为 `matchMedia` 的兜底，覆盖同分辨率显示器间移动
3. **--scale-factor 默认值**: CSS 中 `var(--scale-factor, 1)` 确保 hook 未执行时不影响渲染
4. **无 IPC 依赖**: 两个 API (`window.screen.height`, `window.devicePixelRatio`) 均为浏览器原生，渲染进程独立计算
