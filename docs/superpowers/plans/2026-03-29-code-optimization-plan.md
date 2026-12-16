# 代码优化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 通过文件拆分、重复逻辑消除、依赖优化提升代码可读性和可维护性

**Architecture:** 按 Phase 渐进式重构：先建立基础设施（路径别名、通用类型），再消除重复逻辑，最后拆分大文件并清理依赖

**Tech Stack:** TypeScript, React, Electron, Zustand, Vitest

---

## 文件结构总览

### 新增文件

```
src/
├── lib/
│   ├── validation/
│   │   ├── ProviderValidator.ts      # Provider 验证抽象基类
│   │   └── index.ts                  # 导出入口
│   └── hooks/
│       ├── useStableCallback.ts      # 稳定回调 hook
│       ├── useFormHandlers.ts        # 表单处理 hook
│       └── index.ts                  # 导出入口
├── shared/
│   └── ui/
│       └── types.ts                  # 通用 UI 类型
└── renderer/
    └── stores/
        └── selectors/                # Store selector hooks
            ├── useInterviewSelectors.ts
            └── useSettingsSelectors.ts
```

### 修改文件

```
src/
├── tsconfig.json                     # 添加 paths 配置
├── renderer/
│   ├── features/
│   │   ├── settings/
│   │   │   └── ui/SettingsPage/text/     # 拆分 settingsPageText.ts
│   │   └── interview/
│   │       └── ui/interviewContext/      # 拆分 Resume/Job ContextCard
│   └── application/
│       └── domain/
│           └── auth/authSession/         # 拆分 providerCatalogSync.test.ts
└── preload/
    └── stt/orchestration/batch/          # 拆分 batchController.ts
```

---

## Phase 1: 基础设施 (Day 1)

### Task 1.1: 配置 tsconfig paths 别名

**Files:**
- Modify: `tsconfig.json`
- Modify: `electron.vite.config.ts`（检查是否需要添加 resolve.alias）
- Test: 运行类型检查验证配置

**注意**：本项目使用 electron-vite，tsconfig paths 通常会自动被 Vite 识别，但需要验证。

- [ ] **Step 1: 备份当前 tsconfig.json**

**文件位置**：项目根目录 `tsconfig.json`

```bash
cp tsconfig.json tsconfig.json.backup
```

- [ ] **Step 2: 添加 paths 配置**

编辑 `tsconfig.json`，在 `compilerOptions` 中添加：

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@lib/*": ["src/lib/*"],
      "@shared/*": ["src/shared/*"],
      "@renderer-components/*": ["src/renderer/components/*"],
      "@renderer-hooks/*": ["src/renderer/hooks/*"],
      "@stores/*": ["src/renderer/stores/*"],
      "@services/*": ["src/renderer/services/*"],
      "@features/*": ["src/renderer/features/*"]
    }
  }
}
```

- [ ] **Step 3: 验证配置**

```bash
pnpm typecheck
```

Expected: 无新增错误（可能会有现有错误）

- [ ] **Step 4: 提交**

```bash
git add tsconfig.json
git commit -m "chore: 添加 tsconfig paths 别名配置

添加 @lib, @shared, @renderer-components 等路径别名
为后续依赖清理做准备

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.2: 创建通用 UI 类型文件

**Files:**
- Create: `src/shared/ui/types.ts`
- Create: `src/shared/ui/index.ts`
- Test: 运行类型检查

- [ ] **Step 1: 创建目录结构**

```bash
mkdir -p src/shared/ui
```

- [ ] **Step 2: 创建通用类型文件**

Create `src/shared/ui/types.ts`:

```typescript
// shared/ui/types.ts
// 通用 UI 组件类型定义

export interface BaseComponentProps {
  className?: string;
  id?: string;
  'data-testid'?: string;
}

export interface CardSurfaceClassNames {
  availableCardBase: string;
  availableCardSelected: string;
  availableCardError?: string;
}

export interface CardProps extends BaseComponentProps {
  children: React.ReactNode;
  variant?: 'default' | 'outlined' | 'elevated';
}

export interface FormFieldProps extends BaseComponentProps {
  label: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}

export interface SelectFieldProps extends FormFieldProps {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}

export interface ButtonProps extends BaseComponentProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
}
```

- [ ] **Step 3: 创建导出入口**

Create `src/shared/ui/index.ts`:

```typescript
// shared/ui/index.ts
export * from './types';
```

- [ ] **Step 4: 验证类型检查**

```bash
pnpm typecheck
```

Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/shared/ui/
git commit -m "feat: 添加通用 UI 类型定义

创建 shared/ui/types.ts，包含：
- BaseComponentProps
- CardSurfaceClassNames
- CardProps, FormFieldProps, SelectFieldProps, ButtonProps

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.3: 创建 lib/validation 基础框架

**Files:**
- Create: `src/lib/validation/ProviderValidator.ts`
- Create: `src/lib/validation/index.ts`
- Test: 创建基础测试文件

- [ ] **Step 1: 创建目录**

```bash
mkdir -p src/lib/validation
```

- [ ] **Step 2: 创建 ProviderValidator 抽象类**

Create `src/lib/validation/ProviderValidator.ts`:

```typescript
// lib/validation/ProviderValidator.ts

export interface ProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  model: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  models?: string[];
}

export abstract class BaseProviderValidator {
  abstract getDefaultModels(): string[];
  abstract fetchModels(config: ProviderConfig): Promise<string[]>;

  async validate(config: ProviderConfig): Promise<ValidationResult> {
    if (!config.model) {
      return { valid: false, error: 'Model is required' };
    }

    if (!this.validateApiKey(config.apiKey)) {
      return { valid: false, error: 'Invalid API key' };
    }

    if (!this.validateBaseUrl(config.baseUrl)) {
      return { valid: false, error: 'Invalid base URL' };
    }

    const customResult = await this.customValidation(config);
    if (!customResult.valid) {
      return customResult;
    }

    try {
      const models = await this.fetchModels(config);
      return { valid: true, models };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'Validation failed'
      };
    }
  }

  protected async customValidation(
    _config: ProviderConfig
  ): Promise<ValidationResult> {
    return { valid: true };
  }

  protected validateApiKey(key?: string): boolean {
    return !!key && key.length > 0;
  }

  protected validateBaseUrl(url?: string): boolean {
    if (!url) return true;
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }
}
```

- [ ] **Step 3: 创建导出入口**

Create `src/lib/validation/index.ts`:

```typescript
// lib/validation/index.ts
export * from './ProviderValidator';
```

- [ ] **Step 4: 创建基础测试**

Create `src/lib/validation/__test__/ProviderValidator.test.ts`:

```typescript
// lib/validation/__test__/ProviderValidator.test.ts
import { describe, it, expect } from 'vitest';
import { BaseProviderValidator, ProviderConfig } from '../ProviderValidator';

class TestValidator extends BaseProviderValidator {
  getDefaultModels(): string[] {
    return ['model-1', 'model-2'];
  }

  async fetchModels(_config: ProviderConfig): Promise<string[]> {
    return ['model-1', 'model-2'];
  }
}

describe('BaseProviderValidator', () => {
  const validator = new TestValidator();

  it('returns error when model is empty', async () => {
    const result = await validator.validate({
      model: '',
      apiKey: 'test-key'
    });

    expect(result.valid).toBe(false);
    expect(result.error).toBe('Model is required');
  });

  it('returns error when apiKey is empty', async () => {
    const result = await validator.validate({
      model: 'model-1',
      apiKey: ''
    });

    expect(result.valid).toBe(false);
    expect(result.error).toBe('Invalid API key');
  });

  it('returns valid when config is correct', async () => {
    const result = await validator.validate({
      model: 'model-1',
      apiKey: 'test-key'
    });

    expect(result.valid).toBe(true);
    expect(result.models).toEqual(['model-1', 'model-2']);
  });
});
```

- [ ] **Step 5: 运行测试**

```bash
pnpm test src/lib/validation/__test__/ProviderValidator.test.ts
```

Expected: 3 passed

- [ ] **Step 6: 提交**

```bash
git add src/lib/validation/
git commit -m "feat: 添加 ProviderValidator 抽象基类

创建 lib/validation/ProviderValidator.ts：
- BaseProviderValidator 抽象类
- 默认验证流程（model, apiKey, baseUrl）
- 子类可覆写的 customValidation 钩子
- 包含基础单元测试

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 2: 重复逻辑消除 (Day 2-3)

### Task 2.1: 创建通用 hooks

**Files:**
- Create: `src/lib/hooks/useStableCallback.ts`
- Create: `src/lib/hooks/useFormHandlers.ts`
- Create: `src/lib/hooks/index.ts`
- Test: 创建测试文件

- [ ] **Step 1: 创建目录**

```bash
mkdir -p src/lib/hooks
```

- [ ] **Step 2: 创建 useStableCallback**

Create `src/lib/hooks/useStableCallback.ts`:

```typescript
// lib/hooks/useStableCallback.ts
import { useCallback, useRef } from 'react';

export function useStableCallback<T extends (...args: any[]) => any>(
  fn: T
): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args: Parameters<T>) => ref.current(...args), []) as T;
}
```

- [ ] **Step 3: 创建 useFormHandlers**

Create `src/lib/hooks/useFormHandlers.ts`:

```typescript
// lib/hooks/useFormHandlers.ts
import { useCallback, useState } from 'react';

export interface FormHandlers<T> {
  values: T;
  errors: Partial<Record<keyof T, string>>;
  handleChange: <K extends keyof T>(field: K, value: T[K]) => void;
  handleSubmit: () => void;
  setValues: React.Dispatch<React.SetStateAction<T>>;
  setErrors: React.Dispatch<React.SetStateAction<Partial<Record<keyof T, string>>>>;
}

export function useFormHandlers<T extends Record<string, any>>(
  initialValues: T,
  onSubmit: (values: T) => void | Promise<void>,
  validate?: (values: T) => Partial<Record<keyof T, string>>
): FormHandlers<T> {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});

  const handleChange = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    setValues(prev => ({ ...prev, [field]: value }));
    setErrors(prev => ({ ...prev, [field]: undefined }));
  }, []);

  const handleSubmit = useCallback(() => {
    if (validate) {
      const validationErrors = validate(values);
      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        return;
      }
    }
    onSubmit(values);
  }, [values, onSubmit, validate]);

  return {
    values,
    errors,
    handleChange,
    handleSubmit,
    setValues,
    setErrors
  };
}
```

- [ ] **Step 4: 创建导出入口**

Create `src/lib/hooks/index.ts`:

```typescript
// lib/hooks/index.ts
export * from './useStableCallback';
export * from './useFormHandlers';
```

- [ ] **Step 5: 创建测试**

Create `src/lib/hooks/__test__/useFormHandlers.test.ts`:

```typescript
// lib/hooks/__test__/useFormHandlers.test.ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFormHandlers } from '../useFormHandlers';

describe('useFormHandlers', () => {
  it('initializes with initial values', () => {
    const { result } = renderHook(() =>
      useFormHandlers({ name: '', email: '' }, vi.fn())
    );

    expect(result.current.values).toEqual({ name: '', email: '' });
    expect(result.current.errors).toEqual({});
  });

  it('updates value on handleChange', () => {
    const { result } = renderHook(() =>
      useFormHandlers({ name: '', email: '' }, vi.fn())
    );

    act(() => {
      result.current.handleChange('name', 'John');
    });

    expect(result.current.values.name).toBe('John');
  });

  it('clears error on handleChange', () => {
    const validate = () => ({ name: 'Required' });
    const { result } = renderHook(() =>
      useFormHandlers({ name: '', email: '' }, vi.fn(), validate)
    );

    act(() => {
      result.current.handleSubmit();
    });

    expect(result.current.errors.name).toBe('Required');

    act(() => {
      result.current.handleChange('name', 'John');
    });

    expect(result.current.errors.name).toBeUndefined();
  });

  it('calls onSubmit when validation passes', () => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() =>
      useFormHandlers({ name: 'John' }, onSubmit)
    );

    act(() => {
      result.current.handleSubmit();
    });

    expect(onSubmit).toHaveBeenCalledWith({ name: 'John' });
  });

  it('does not call onSubmit when validation fails', () => {
    const onSubmit = vi.fn();
    const validate = () => ({ name: 'Required' });
    const { result } = renderHook(() =>
      useFormHandlers({ name: '' }, onSubmit, validate)
    );

    act(() => {
      result.current.handleSubmit();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.errors.name).toBe('Required');
  });
});
```

- [ ] **Step 6: 运行测试**

```bash
pnpm test src/lib/hooks/__test__/useFormHandlers.test.ts
```

Expected: 5 passed

- [ ] **Step 7: 提交**

```bash
git add src/lib/hooks/
git commit -m "feat: 添加通用 React hooks

创建 lib/hooks/：
- useStableCallback: 返回引用稳定的回调函数
- useFormHandlers: 表单状态管理 hook
- 包含完整单元测试

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 2.2: 迁移 CardSurfaceClassNames 类型

**Files:**
- Modify: `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/cardShared.ts`
- Reference: `src/shared/ui/types.ts`

- [ ] **Step 1: 更新 cardShared.ts 导入**

编辑 `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/cardShared.ts`:

在文件顶部添加：

```typescript
import type { CardSurfaceClassNames } from '@shared/ui/types';
```

删除文件中原来的 `CardSurfaceClassNames` 定义（约 19-23 行）。

- [ ] **Step 2: 验证导入正确**

```bash
pnpm typecheck
```

Expected: 无新增错误

- [ ] **Step 3: 提交**

```bash
git add src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/cardShared.ts
git commit -m "refactor: 迁移 CardSurfaceClassNames 到 shared/ui/types

从 cardShared.ts 移除类型定义，改为从 @shared/ui/types 导入
消除重复类型定义

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Phase 3: 大文件拆分 (Day 4-6)

### Task 3.1: 拆分 settingsPageText.ts

**Files:**
- Create: `src/renderer/features/settings/ui/SettingsPage/text/providerSectionText.ts`
- Create: `src/renderer/features/settings/ui/SettingsPage/text/behaviorSectionText.ts`
- Create: `src/renderer/features/settings/ui/SettingsPage/text/commonSectionText.ts`
- Modify: `src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts`
- Modify: `src/renderer/features/settings/ui/SettingsPage/text/index.ts`

- [ ] **Step 1: 分析原文件结构**

```bash
head -100 src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
```

识别各 section 的文本块边界。

- [ ] **Step 2: 创建 providerSectionText.ts**

**前置步骤**：查看原文件，识别 provider section 的文本范围

```bash
# 查看文件结构，识别 section 边界
grep -n "providerSettings:" src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
grep -n "behaviorSettings:" src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
grep -n "^[a-zA-Z].*{" src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts | head -10
```

**提取策略**：
1. 找到 `providerSettings:` 起始行（通常在文件前部）
2. 找到 `behaviorSettings:` 或下一个同层级属性起始行（这是 provider section 的结束边界）
3. 中间的内容即为 provider section（约 150 行）
4. 将这段内容提取到新文件，保持相同的对象结构

Create `src/renderer/features/settings/ui/SettingsPage/text/providerSectionText.ts`:

```typescript
// text/providerSectionText.ts
// 从 settingsPageText.ts providerSettings section 提取
export const providerSectionText = {
  // 从原文件复制 providerSettings: { ... } 内的所有内容
};
```

**注意**：由于原文件内容可能变化，需要查看实际文件后手动提取。

- [ ] **Step 3: 创建 behaviorSectionText.ts**

**前置步骤**：查看原文件，识别 behavior section 的文本范围

```bash
grep -n "behaviorSettings:" src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
grep -n "export const SETTINGS" src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
```

**提取策略**：
1. 找到 `behaviorSettings:` 起始行
2. 找到下一个同层级 section 或文件结尾
3. 中间的内容即为 behavior section（约 150 行）
4. 将这段内容提取到新文件

Create `src/renderer/features/settings/ui/SettingsPage/text/behaviorSectionText.ts`:

```typescript
// text/behaviorSectionText.ts
// 从 settingsPageText.ts 提取 behaviorSettings section
export const behaviorSectionText = {
  // 从原文件复制 behaviorSettings: { ... } 内的所有内容
};
```

- [ ] **Step 4: 创建 commonSectionText.ts**

**前置步骤**：查看原文件，提取非 provider/behavior 的通用文本

```bash
head -30 src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
```

**提取策略**：
1. 提取文件开头的导入语句之后、providerSettings 之前的通用文本
2. 包括 `title`, `description` 等顶层属性（约 100 行）

Create `src/renderer/features/settings/ui/SettingsPage/text/commonSectionText.ts`:

```typescript
// text/commonSectionText.ts
// 从 settingsPageText.ts 提取通用文本（title, description 等）
export const commonSectionText = {
  // 从原文件复制 providerSettings/behaviorSettings 之外的通用内容
};
```

- [ ] **Step 5: 重构 settingsPageText.ts**

将 `settingsPageText.ts` 改为聚合导出：

```typescript
// text/settingsPageText.ts
import { providerSectionText } from './providerSectionText';
import { behaviorSectionText } from './behaviorSectionText';
import { commonSectionText } from './commonSectionText';

export const settingsPageText = {
  ...commonSectionText,
  providerSettings: providerSectionText,
  behaviorSettings: behaviorSectionText,
};

export default settingsPageText;
```

- [ ] **Step 6: 更新 index.ts**

编辑 `src/renderer/features/settings/ui/SettingsPage/text/index.ts`:

```typescript
export * from './settingsPageText';
export * from './providerSectionText';
export * from './behaviorSectionText';
export * from './commonSectionText';
```

- [ ] **Step 7: 验证**

```bash
pnpm typecheck
pnpm test --run src/renderer/features/settings
```

Expected: 无新增错误，测试通过

- [ ] **Step 8: 提交**

```bash
git add src/renderer/features/settings/ui/SettingsPage/text/
git commit -m "refactor: 拆分 settingsPageText.ts

将 446 行的 settingsPageText.ts 拆分为：
- providerSectionText.ts (~150 行)
- behaviorSectionText.ts (~150 行)
- commonSectionText.ts (~100 行)
- settingsPageText.ts 改为聚合导出 (~50 行)

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 3.2: 拆分 providerCatalogSync.test.ts

**Files:**
- Create: `src/renderer/application/domain/auth/authSession/__test__/providerCatalogSync.ai.test.ts`
- Create: `src/renderer/application/domain/auth/authSession/__test__/providerCatalogSync.embedding.test.ts`
- Create: `src/renderer/application/domain/auth/authSession/__test__/providerCatalogSync.stt.test.ts`
- Create: `src/renderer/application/domain/auth/authSession/__test__/providerCatalogSync.ocr.test.ts`
- Create: `src/renderer/application/domain/auth/authSession/__test__/helpers.ts`
- Delete: `src/renderer/application/domain/auth/authSession/providerCatalogSync.test.ts`

- [ ] **Step 1: 提取共享 helpers**

Create `src/renderer/application/domain/auth/authSession/__test__/helpers.ts`:

```typescript
// __test__/helpers.ts
export const createSettingsMock = (): any => {
  // 从原文件复制 createSettingsMock 函数
  return {
    // ... 完整 mock 实现
  };
};
```

- [ ] **Step 2: 创建 AI provider 测试文件**

**前置步骤**：分析原文件，识别 AI provider 相关测试

```bash
# 查看原文件结构
grep -n "it('" src/renderer/application/domain/auth/authSession/providerCatalogSync.test.ts | head -30
grep -n "describe" src/renderer/application/domain/auth/authSession/providerCatalogSync.test.ts
```

**分类标准**：将涉及以下内容的测试归入 AI provider 文件
- `aiProviders`, `aiProviderConfigs` 相关的测试
- `ai` domain 的设置和验证
- `aliyun`, `openai`, `ollama`, `claude` 等 AI provider 的处理

从原文件提取符合上述标准的测试用例。

Create `src/renderer/application/domain/auth/authSession/__test__/providerCatalogSync.ai.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { syncProviderCatalogOnAuthenticated } from '../providerCatalogSync';
import { createSettingsMock } from './helpers';

describe('syncProviderCatalogOnAuthenticated - AI Provider', () => {
  // 从原文件提取 AI provider 相关测试用例
  // 标准：涉及 aiProviders, aiProviderConfigs, AI domain 设置
});
```

- [ ] **Step 3: 创建其他 domain 测试文件**

**分类标准**：

| Domain | 关键词/标识 | 输出文件 |
|--------|------------|---------|
| Embedding | `embeddingProviders`, `embeddingProviderConfigs`, `text-embedding` | `providerCatalogSync.embedding.test.ts` |
| STT | `sttProviders`, `tencent-asr`, `macos`, `openai-whisper` | `providerCatalogSync.stt.test.ts` |
| OCR | `ocrProviders`, OCR 相关配置 | `providerCatalogSync.ocr.test.ts` |

按照上述标准，将剩余测试用例分类到对应文件：

1. Embedding: 提取 embedding provider 相关测试
2. STT: 提取 STT provider 相关测试
3. OCR: 提取 OCR provider 相关测试

每个文件结构参照 Step 2 的模板。

- [ ] **Step 4: 删除原文件**

```bash
git rm src/renderer/application/domain/auth/authSession/providerCatalogSync.test.ts
```

- [ ] **Step 5: 验证**

```bash
pnpm test --run src/renderer/application/domain/auth/authSession/__test__/
```

Expected: 所有测试通过

- [ ] **Step 6: 提交**

```bash
git add src/renderer/application/domain/auth/authSession/__test__/
git commit -m "refactor: 拆分 providerCatalogSync.test.ts

将 1105 行的测试文件按 domain 拆分为 4 个文件：
- providerCatalogSync.ai.test.ts (~280 行)
- providerCatalogSync.embedding.test.ts (~250 行)
- providerCatalogSync.stt.test.ts (~300 行)
- providerCatalogSync.ocr.test.ts (~275 行)

提取共享 helpers.ts 避免重复

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### 其他大文件拆分（附录 - 后续迭代）

以下 P0/P1 优先级的大文件拆分未在本计划中完全覆盖，可在后续迭代中处理：

| 文件路径 | 行数 | 建议拆分策略 |
|---------|------|-------------|
| `src/renderer/store/settings/settingsStoreDefaults.migration.ts` | 732 | 按版本拆分到 `migrations/` 目录 |
| `src/renderer/features/settings/hooks/core/orchestrator/settingsCore.viewModelInput.ts` | 590 | 按 domain 拆分为 4 个 builder 文件 |
| `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.core.ts` | 549 | 提取 effects 和 state 到单独文件 |
| `src/renderer/features/settings/hooks/validation/useProviderValidation.ts` | 532 | 提取 provider 通用逻辑到 services |
| `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx` | 497 | 提取子组件 |
| `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx` | 496 | 提取子组件 |
| `src/preload/stt/orchestration/batch/controller/batchController.ts` | 490 | 提取 controller 逻辑 |

**原则**：优先拆分当前阻塞开发或有测试覆盖的文件。

---

### Task 4.1: 创建 Store Selectors

**Files:**
- Create: `src/renderer/stores/selectors/useInterviewSelectors.ts`
- Create: `src/renderer/stores/selectors/useSettingsSelectors.ts`
- Create: `src/renderer/stores/selectors/index.ts`

- [ ] **Step 1: 分析现有 Store 使用**

```bash
grep -rn "useInterviewStore\|useSettingsStore" src/renderer --include="*.ts" --include="*.tsx" | head -20
```

- [ ] **Step 2: 创建 Interview Selectors**

Create `src/renderer/stores/selectors/useInterviewSelectors.ts`:

```typescript
// stores/selectors/useInterviewSelectors.ts
import { useInterviewStore } from '../useInterviewStore';

export const useActiveProvider = () =>
  useInterviewStore(s => s.activeProvider);

export const useInterviewStatus = () =>
  useInterviewStore(s => s.status);

export const useIsRecording = () =>
  useInterviewStore(s => s.isRecording);

export const useInterviewState = () =>
  useInterviewStore(s => ({
    status: s.status,
    isRecording: s.isRecording,
    activeProvider: s.activeProvider
  }));
```

- [ ] **Step 3: 创建 Settings Selectors**

Create `src/renderer/stores/selectors/useSettingsSelectors.ts`:

```typescript
// stores/selectors/useSettingsSelectors.ts
import { useSettingsStore } from '../useSettingsStore';

export const useActiveAiProvider = () =>
  useSettingsStore(s => s.activeAiProvider);

export const useAvailableProviders = () =>
  useSettingsStore(s => s.availableProviders);
```

- [ ] **Step 4: 创建导出入口**

Create `src/renderer/stores/selectors/index.ts`:

```typescript
export * from './useInterviewSelectors';
export * from './useSettingsSelectors';
```

- [ ] **Step 5: 提交**

```bash
git add src/renderer/stores/selectors/
git commit -m "feat: 添加 Store selector hooks

创建 stores/selectors/：
- useInterviewSelectors.ts: 面试状态 selector
- useSettingsSelectors.ts: 设置状态 selector

减少裸 store 调用，优化重渲染

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4.2: 批量替换深层导入

**Files:**
- Modify: 多个文件中的深层相对导入

- [ ] **Step 1: 查找所有深层导入**

```bash
grep -rn "from.*\.\./\.\./\.\./\.\." src --include="*.ts" --include="*.tsx" | head -20
```

- [ ] **Step 2: 逐批替换**

**批次选择策略**（按以下优先级分批）：

1. **Batch 1 - lib/ 模块**：纯工具模块，依赖最少，优先替换
2. **Batch 2 - shared/ 模块**：跨层共享，替换后可被其他模块使用
3. **Batch 3 - features/settings/**：按功能模块分批，便于测试验证
4. **Batch 4 - features/interview/**：按功能模块分批
5. **Batch 5 - application/**：业务逻辑层，可能涉及较多依赖
6. **Batch 6 - 剩余文件**：其他零散的深层导入

选择一批文件，将深层导入替换为路径别名：

```bash
# 查看 Batch 1 的文件列表
grep -rn "from.*\.\./\.\./\.\./\.\." src/lib --include="*.ts" --include="*.tsx"
```

替换示例：

Before:
```typescript
import { something } from '../../../../../../../shared/types';
```

After:
```typescript
import { something } from '@shared/types';
```

- [ ] **Step 3: 验证每批修改**

```bash
pnpm typecheck
```

- [ ] **Step 4: 提交每批修改**

```bash
git add -p
git commit -m "refactor: 替换深层相对导入为路径别名 (Batch X)

使用 @shared, @lib, @features 等路径别名
消除 ../../../../.. 深层导入

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

重复 Step 2-4 直到所有深层导入被替换。

---

## 验证清单

完成所有任务后，运行最终验证：

```bash
# 类型检查
pnpm typecheck

# 运行所有测试
pnpm test

# Lint 检查
pnpm lint

# 验证指标
echo "=== 文件行数检查 ==="
find src -type f \( -name "*.ts" -o -name "*.tsx" \) \
  -not -path "*/node_modules/*" \
  -not -path "*/__test__/*" \
  -not -path "*/__storybooks__/*" \
  -exec wc -l {} + | sort -rn | head -20

echo "=== 深层导入检查 ==="
grep -rn "from.*\.\./\.\./\.\./\.\." src --include="*.ts" --include="*.tsx" | wc -l
```

---

## 计划评审检查项

- [ ] 所有文件路径准确
- [ ] 代码示例完整可运行
- [ ] 每个任务有明确的验证步骤
- [ ] 提交信息格式正确
- [ ] 任务粒度合适（2-5 分钟/步）
