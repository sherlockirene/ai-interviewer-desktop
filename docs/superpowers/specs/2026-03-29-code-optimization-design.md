# 代码优化设计文档

**日期**: 2026-03-29
**主题**: 代码可读性、可维护性优化 - 拆分大文件、消灭重复逻辑、提高复用性
**状态**: 待评审

---

## 1. 问题概述

### 1.1 当前代码库现状

| 指标 | 数值 |
|------|------|
| TS/TSX 源文件 | 705 |
| 导出函数/常量 | 1,958 |
| 类型导出 | 811 |
| Store hook 使用 | 642 |
| Props 类型定义 | 199 |
| React hooks 使用 | 165 |
| 自定义 hooks | 53 |

### 1.2 关键问题

1. **大文件问题**: 12 个文件超过 500 行，最大 1,105 行
2. **重复逻辑**: Provider 验证、Props 类型、事件处理函数大量重复
3. **深层导入**: 存在 5+ 层相对导入 (`../../../../..`)
4. **紧耦合**: Store 直接调用 642 处，缺少 selector 封装

---

## 2. 优化目标

1. **可读性**: 单文件 < 300 行，职责单一
2. **可维护性**: 消除重复，提取通用抽象
3. **复用性**: 建立工具库和组件库
4. **可测试性**: 模块化后便于单元测试

---

## 3. 架构设计

### 3.1 分层重组

```
src/
├── lib/           # 纯工具库（零业务依赖）
│   ├── utils/     # 通用工具函数
│   ├── types/     # 共享类型定义
│   └── hooks/     # 通用 React hooks
├── shared/        # 跨层共享（renderer/main/preload）
├── main/          # Electron 主进程
├── preload/       # 预加载脚本
└── renderer/
    ├── components/    # UI 组件库（纯展示）
    │   ├── atoms/
    │   ├── molecules/
    │   └── organisms/
    ├── hooks/         # 业务 hooks（按功能分组）
    ├── stores/        # 状态管理
    ├── services/      # 业务服务（提取自 application）
    └── features/      # 功能模块（精简后）
```

### 3.2 模块边界定义

| 模块 | 职责 | 依赖方向 |
|------|------|---------|
| `lib` | 纯工具、无副作用 | 不依赖任何业务代码 |
| `shared` | 跨进程类型和常量 | 不依赖 renderer/main/preload |
| `components` | 纯展示组件 | 只依赖 `lib` 和 `shared` |
| `services` | 业务逻辑 | 可依赖 `lib`, `shared`, `stores` |
| `features` | 功能组装 | 可依赖所有下层模块 |

---

## 4. 文件拆分计划

### 4.1 P0 优先级（>500 行）

| 文件路径 | 当前行数 | 拆分策略 |
|---------|---------|---------|
| `src/renderer/application/domain/auth/authSession/providerCatalogSync.test.ts` | 1,105 | 按 domain 拆分为 4 个测试文件：<br>- `providerCatalogSync.ai.test.ts` (AI provider 相关，约 280 行)<br>- `providerCatalogSync.embedding.test.ts` (Embedding provider，约 250 行)<br>- `providerCatalogSync.stt.test.ts` (STT provider，约 300 行)<br>- `providerCatalogSync.ocr.test.ts` (OCR provider，约 275 行)<br><br>文件结构分析：原文件包含 `createSettingsMock()` 工厂函数（约 130 行）和 4 个 domain 的测试用例，每个 domain 的测试用例可按 `describe('AI provider tests')` 等区块拆分 |
| `src/renderer/store/settings/settingsStoreDefaults.migration.ts` | 732 | 按版本拆分为 `migrations/v1.ts`, `v2.ts`... |
| `src/renderer/features/settings/hooks/core/orchestrator/settingsCore.viewModelInput.ts` | 590 | 按 domain 拆分为 4 个 builder 文件：<br>- `buildProviderViewModelInput.ts`<br>- `buildSttViewModelInput.ts`<br>- `buildCapabilityViewModelInput.ts`<br>- `buildByokViewModelInput.ts` |
| `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.core.ts` | 549 | 提取 effects 和 state 到单独文件 |
| `src/renderer/features/settings/hooks/validation/useProviderValidation.ts` | 532 | 提取 provider 通用逻辑到 `services/` |

### 4.2 P1 优先级（400-500 行）

| 文件路径 | 当前行数 | 拆分策略 |
|---------|---------|---------|
| `src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts` | 446 | 按 section 拆分为多个模块：<br>- `text/providerSectionText.ts`<br>- `text/behaviorSectionText.ts`<br>- `text/commonSectionText.ts` |
| `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx` | 497 | 提取子组件和逻辑 hooks |
| `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx` | 496 | 同上 |
| `src/preload/stt/orchestration/batch/controller/batchController.ts` | 490 | 提取 controller 逻辑到 service |

---

## 5. 重复逻辑消除

### 5.1 Provider 验证通用化

**当前问题**: OpenAI/Ollama/其他 provider 各有一套验证逻辑

**解决方案**: 提取 `BaseProviderValidator` 抽象类

```typescript
// lib/validation/ProviderValidator.ts
// 注意：此代码为设计示例，实际实现可能需根据项目需求调整接口细节

export interface ProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  model: string;
  // 可根据需要扩展其他 provider 特定配置
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  models?: string[];
}

export abstract class BaseProviderValidator {
  // 子类必须实现的抽象方法
  abstract getDefaultModels(): string[];
  abstract fetchModels(config: ProviderConfig): Promise<string[]>;

  // 提供默认验证流程，子类可覆写或扩展
  async validate(config: ProviderConfig): Promise<ValidationResult> {
    // 步骤 1: 基础字段验证
    if (!config.model) {
      return { valid: false, error: 'Model is required' };
    }

    // 步骤 2: API Key 验证（如果需要）
    if (!this.validateApiKey(config.apiKey)) {
      return { valid: false, error: 'Invalid API key' };
    }

    // 步骤 3: Base URL 验证（如果提供）
    if (!this.validateBaseUrl(config.baseUrl)) {
      return { valid: false, error: 'Invalid base URL' };
    }

    // 步骤 4: 子类特定的验证（通过钩子）
    const customResult = await this.customValidation(config);
    if (!customResult.valid) {
      return customResult;
    }

    // 步骤 5: 获取可用模型列表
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

  // 子类可覆写的钩子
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

// 具体实现示例
export class OpenAiValidator extends BaseProviderValidator {
  getDefaultModels(): string[] {
    return ['gpt-4', 'gpt-3.5-turbo'];
  }

  async fetchModels(config: ProviderConfig): Promise<string[]> {
    // OpenAI 特定的模型获取逻辑
    // 实际实现应替换此处
    return [];
  }
}
```

### 5.2 Props 类型复用

**当前问题**: 199 个 Props 类型，大量重复（如 CardSurfaceClassNames 被多个 Provider Card 复用）

**解决方案**: 将通用 Props 类型（包括 CardSurfaceClassNames）提取到 `shared/ui/types.ts`，原 `cardShared.ts` 改为从该文件导入并导出

```typescript
// shared/ui/types.ts

// 当前分散在各处的重复类型示例
// CardSurfaceClassNames 当前定义在 cardShared.ts，被以下类型复用：
// - AiProviderCardProps
// - EmbeddingProviderCardProps
// - SttProviderCardProps
export interface CardSurfaceClassNames {
  availableCardBase: string;
  availableCardSelected: string;
  availableCardError?: string;
}

// 提取通用基础 Props
export interface BaseComponentProps {
  className?: string;
  id?: string;
  'data-testid'?: string;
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

### 5.3 Handler 工厂化

**当前问题**: 分散的 `handleXxx` 函数，重复的模式

**解决方案**: 提取通用 handler 工厂和 hooks

```typescript
// lib/hooks/useHandlerFactory.ts
export function useStableCallback<T extends (...args: any[]) => any>(
  fn: T
): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args: Parameters<T>) => ref.current(...args), []);
}

// lib/hooks/useFormHandlers.ts
export function useFormHandlers<T extends Record<string, any>>(
  initialValues: T,
  onSubmit: (values: T) => void
) {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});

  const handleChange = useCallback((field: keyof T, value: any) => {
    setValues(prev => ({ ...prev, [field]: value }));
    // 清除该字段的错误
    setErrors(prev => ({ ...prev, [field]: undefined }));
  }, []);

  const handleSubmit = useCallback(() => {
    // 验证逻辑
    onSubmit(values);
  }, [values, onSubmit]);

  return { values, errors, handleChange, handleSubmit };
}
```

---

## 6. 依赖关系优化

### 6.1 路径别名配置

**当前问题**: 存在 5+ 层相对导入

**解决方案**: 更新 `tsconfig.json`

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

### 6.2 Store 访问规范化

**当前问题**: 642 处直接 store 调用，其中约 400 处为 "裸调用"（`useStore(s => s.field)`），约 242 处已使用内联 selector。裸调用会导致组件不必要重渲染。

**解决方案**: 提取 selector hooks，将裸调用封装为命名 selector

```typescript
// renderer/stores/selectors/useInterviewSelectors.ts
// 示例：假设 useInterviewStore 已存在，展示如何提取命名 selector

// 目标：将约 400 处裸调用减少到 < 100
// 裸调用示例（应被替换）：
//   const provider = useInterviewStore(s => s.activeProvider);
// 命名 selector 示例（推荐）：
//   const provider = useActiveProvider();

export const useActiveProvider = () =>
  useInterviewStore(s => s.activeProvider);

export const useInterviewState = () =>
  useInterviewStore(s => ({
    status: s.status,
    isRecording: s.isRecording
  }));

export const useTokenUsage = () =>
  useInterviewStore(s => s.tokenUsage);
```

**定义**：
- **裸调用**：`useStore(s => s.xxx)` 直接访问字段，每个使用处都是新函数引用
- **命名 selector**：封装在单独 hook 中，可复用且引用稳定

### 6.3 导入规范

**分层导入规则**:

| 场景 | 规则 | 示例 |
|------|------|------|
| 同层模块内 | 允许相对导入 | `import { X } from './utils'` |
| 跨层导入 | 必须使用路径别名 | `import { X } from '@lib/utils'` |
| 深层相对导入 | 禁止（超过 2 层 `../`） | ❌ `../../../module` |
| 从内部文件导入 | 禁止（应通过 index.ts） | ❌ `module/internal/file` |

**示例说明**:
- Section 5.1 中 `ProviderValidator.ts` 位于 `lib/validation/` 目录，其导出的类可以由该目录的 `index.ts` 统一导出
- 消费者应通过 `import { BaseProviderValidator } from '@lib/validation'` 导入，而非直接引用具体文件

---

## 7. 实施计划

### Phase 1: 基础设施（1-2 天）

- [ ] 配置 tsconfig paths 别名
- [ ] 创建 `shared/ui/types.ts` 通用类型
- [ ] 建立 `lib/validation/` 基础框架
- [ ] 更新构建配置支持新路径

### Phase 2: 高频重复逻辑（2-3 天）

- [ ] 提取 `BaseProviderValidator` 抽象类
- [ ] 重构 OpenAI/Ollama 验证逻辑
- [ ] 合并 Card Props 类型到 `shared/ui/types.ts`
- [ ] 创建 `useFormHandlers` 等通用 hooks

### Phase 3: 大文件拆分（3-4 天）

- [ ] 拆分 `settingsPageText.ts` 到各 section
- [ ] 拆分 `settingsCore.viewModelInput.ts`
- [ ] 拆分 `useProviderValidation.ts` 提取 service
- [ ] 拆分 migration 文件按版本

### Phase 4: 依赖清理（2-3 天）

**依赖关系**：
1. **路径别名替换**：可在 Phase 1 完成后开始，但建议等 Phase 3 主要文件拆分稳定后进行批量替换，避免重复修改
2. **Store selector 规范化**：依赖 Phase 3 完成（确保所有 store 访问场景稳定）

**任务清单**：
- [ ] 替换深层相对导入为路径别名
- [ ] Store selector 规范化（封装约 400 处裸调用）
- [ ] 移除未使用导出
- [ ] 运行全量测试验证

---

## 8. 验证标准

### 8.1 量化指标

| 指标 | 当前值 | 目标值 |
|------|-------|-------|
| 超过 500 行的文件 | 12 | 0 |
| 超过 300 行的文件 | 25 | < 10 |
| Props 类型定义 | 199 | < 120 |
| 深层相对导入 (3+ 层) | 77 | 0 |
| Store 裸调用 | ~400 | < 100 (使用命名 selector) |

### 8.2 代码质量检查

```bash
# 运行类型检查
pnpm typecheck

# 运行 lint
pnpm lint

# 运行测试
pnpm test

# 检查循环依赖
pnpm madge --circular src/
```

---

## 9. 风险与回滚

### 9.1 风险

1. **重构引入 bug**: 大量文件移动可能导致引用错误
2. **测试覆盖不足**: 重构后测试失败
3. **开发分支冲突**: 多人协作时合并冲突

### 9.2 缓解措施

1. 每个 Phase 单独 PR，小步快跑
2. 重构前确保**被重构模块**的测试覆盖率 > 80%
3. 优先重构已有测试覆盖的模块
4. 保持 git commit 粒度小，便于回滚
5. 每次重构后运行全量测试确保无回归

---

## 10. 附录

### 10.1 文件拆分详细清单

详见 Section 4 文件拆分计划表格。每个拆分任务应在实施前分析目标文件结构，确定具体拆分边界。

### 10.2 基线指标统计命令

以下命令用于收集当前代码基线指标：

```bash
# 统计超过 500 行的文件
find src -type f \( -name "*.ts" -o -name "*.tsx" \) \
  -not -path "*/node_modules/*" \
  -not -path "*/__test__/*" \
  -not -path "*/__storybooks__/*" \
  -exec wc -l {} + | sort -rn | awk '$1 > 500'

# 统计 Props 类型定义
grep -r "interface.*Props\|type.*Props" src --include="*.ts" --include="*.tsx" | wc -l

# 统计深层相对导入（3+ 层）
grep -rn "import.*from.*\.\./\.\./\.\./" src --include="*.ts" --include="*.tsx" | wc -l

# 统计 Store hook 使用
grep -rn "useSettingsStore\|useInterviewStore" src --include="*.ts" --include="*.tsx" | wc -l
```

### 10.3 命名规范

- 文件: `kebab-case.ts`
- 函数: `camelCase`
- 组件: `PascalCase`
- 类型: `PascalCase` + `Type` 后缀
- 常量: `UPPER_SNAKE_CASE`

### 10.4 参考资料

- AGENTS.md - 项目代码规范
- docs/refactor/structure-guidelines.md - 结构规范
