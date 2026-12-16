# 可插拔 Provider 架构实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现代码插件式的 Provider 扩展机制，允许通过创建目录自动注册新 AI Provider

**架构:**
- 预构建脚本扫描 `src/lib/ai/providers/*/` 目录
- 验证 `manifest.yaml` 并生成 `__registry__/index.ts`
- Provider 实现类通过 `index.ts` 导出，`shared/providers/adapter.ts` 定义接口
- 构建时确定所有 provider，运行时直接导入

**Tech Stack:** TypeScript, Zod (验证), YAML (配置), tsx (脚本执行)

---

## 阶段 1: 基础架构搭建

### Task 1.1: 创建共享 Provider 适配器接口

**Files:**
- Create: `src/shared/providers/adapter.ts`

**Context:**
将 Provider 必须实现的接口定义在共享位置，避免 provider 实现和 registry 之间的循环依赖。

- [ ] **Step 1: 创建文件并导出 ProviderRuntimeAdapter 接口**

```typescript
// src/shared/providers/adapter.ts
import type { AiProvider } from 'lib/ai/AiProvider';
import type { AppError } from 'shared/appError';

export interface ProviderRuntimeAdapter {
  createProvider: (
    config: {
      apiKey: string;
      model: string;
      baseUrl: string;
    },
    signalProvider: () => AbortSignal | undefined
  ) => AiProvider;

  mapProviderError: (error: unknown) => AppError;

  normalizeByokApiKey?: (apiKey: string) => string;

  resolveEffectiveSource?: (input: {
    requestedSource: 'byok' | 'server';
    availableProviders: string[];
    aiLastValidatedAt?: Record<string, number | null>;
  }) => {
    effectiveSource: 'byok' | 'server';
    correctionReason?: string;
  };

  supportsServerSource?: boolean;
  supportsServerBindingEndpoint?: boolean;
}

export const validateProviderAdapter = (
  module: unknown,
  providerId: string
): void => {
  if (!module || typeof module !== 'object') {
    throw new Error(`Provider "${providerId}" must export an object`);
  }

  const mod = module as Record<string, unknown>;

  if (typeof mod.createProvider !== 'function') {
    throw new Error(
      `Provider "${providerId}" must export createProvider function. ` +
      `Example: export const createProvider = (config) => new MyProvider(config)`
    );
  }

  if (typeof mod.mapProviderError !== 'function') {
    throw new Error(
      `Provider "${providerId}" must export mapProviderError function. `
    );
  }
};
```

- [ ] **Step 2: 验证类型检查通过**

Run: `npm run typecheck`
Expected: PASS (无新错误)

- [ ] **Step 3: Commit**

```bash
git add src/shared/providers/adapter.ts
git commit -m "feat(provider): add shared ProviderRuntimeAdapter interface

Add adapter.ts to define provider interface contract.
Prevents circular imports between provider implementations and registry.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.2: 创建 Manifest Schema 定义

**Files:**
- Create: `scripts/manifestSchema.ts`

**Context:**
使用 Zod 定义 manifest.yaml 的完整 schema，用于构建时验证。

- [ ] **Step 1: 创建 Zod Schema 文件**

```typescript
// scripts/manifestSchema.ts
import { z } from 'zod';

export const ManifestSchema = z.object({
  domains: z.array(z.enum(['ai', 'embedding', 'stt', 'ocr'])),

  sourceCapabilities: z.object({
    byok: z.boolean(),
    server: z.boolean(),
  }),

  runtimeDefaults: z.object({
    baseUrl: z.string().url(),
    model: z.string(),
    defaultModels: z.array(z.string()).optional(),
  }),

  capabilityDefaults: z.object({
    protocolFamily: z.enum(['openai-compatible', 'ollama', 'anthropic', 'custom']),
    reasoning: z.object({
      enabled: z.boolean(),
      deltaField: z.string().optional(),
      messageField: z.string().optional(),
    }).optional(),
    request: z.object({
      prefersJsonObjectResponse: z.boolean().optional(),
      requiresJsonKeywordHint: z.boolean().optional(),
    }).optional(),
  }).optional(),

  requestPolicy: z.object({
    endpoint: z.string(),
    byokApiKeyRequired: z.boolean(),
    stream: z.object({
      supported: z.boolean(),
      param: z.string().optional(),
    }),
    serverBinding: z.object({
      supported: z.boolean(),
      snapshotField: z.string(),
    }).optional(),
    response_format: z.object({
      supported: z.boolean(),
      param: z.string().optional(),
    }).optional(),
  }),

  validationAdapter: z.object({
    validate: z.object({
      type: z.enum(['ai', 'ollama_with_models', 'stt']),
    }),
    listModels: z.object({
      supported: z.boolean(),
      endpoint: z.string().optional(),
      authScheme: z.enum(['bearer', 'optional-bearer', 'anthropic']).optional(),
      modelResolver: z.enum(['openai', 'ollama']).optional(),
    }).optional(),
    validateModel: z.object({
      supported: z.boolean(),
      strategy: z.enum(['model_list']).optional(),
    }).optional(),
    modelListRequired: z.boolean().optional(),
  }),

  errorMapper: z.object({
    401: z.string(),
    403: z.string(),
    429: z.string(),
    default: z.union([z.string(), z.function()]),
  }),

  fallbackPolicy: z.object({
    retryable: z.boolean(),
    retryAfterHeader: z.string().optional(),
    fallbackToDefault: z.boolean(),
  }).optional(),

  ui: z.object({
    displayName: z.string(),
    showInKeyInputList: z.boolean(),
    byokAdd: z.object({
      fields: z.array(z.enum(['apiKey', 'baseUrl', 'secretId', 'secretKey'])),
      validateType: z.enum(['ai', 'ollama_with_models', 'stt']),
      bindingPrefix: z.string().optional(),
      fieldLabels: z.record(z.string()).optional(),
      fieldBindings: z.array(z.object({
        field: z.enum(['apiKey', 'baseUrl', 'secretId', 'secretKey']),
        bindingKey: z.string(),
        handlerToken: z.string(),
      })).optional(),
    }),
    errorMessages: z.record(z.string()).optional(),
  }),
});

export type ProviderManifest = z.infer<typeof ManifestSchema>;
```

- [ ] **Step 2: 验证 schema 可以加载**

Run: `npx tsx -e "import('./scripts/manifestSchema.ts').then(m => console.log('Schema loaded'))"`
Expected: "Schema loaded"

- [ ] **Step 3: Commit**

```bash
git add scripts/manifestSchema.ts
git commit -m "feat(provider): add Zod schema for manifest validation

Define ProviderManifest schema for build-time YAML validation.
Prevents runtime errors from malformed manifest files.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.3: 创建 Provider Registry 生成脚本

**Files:**
- Create: `scripts/generateProviderRegistry.ts`

**Context:**
预构建脚本，扫描 provider 目录，验证 manifest，生成注册表代码。

- [ ] **Step 1: 创建生成脚本**

```typescript
// scripts/generateProviderRegistry.ts
import { readdirSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { ManifestSchema } from './manifestSchema';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROVIDERS_DIR = join(__dirname, '../src/lib/ai/providers');
const OUTPUT_FILE = join(PROVIDERS_DIR, '__registry__/index.ts');

interface ProviderEntry {
  id: string;
  path: string;
  hasManifest: boolean;
  manifest?: unknown;
}

function validateProviderId(id: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) {
    throw new Error(
      `Invalid provider ID "${id}". Must start with lowercase letter, ` +
      `contain only lowercase letters, numbers, and hyphens.`
    );
  }
}

function scanProviders(): ProviderEntry[] {
  const entries: ProviderEntry[] = [];
  const items = readdirSync(PROVIDERS_DIR, { withFileTypes: true });
  const seenIds = new Set<string>();

  for (const item of items) {
    if (!item.isDirectory()) continue;
    if (item.name.startsWith('_')) continue;
    if (item.name.startsWith('.')) continue;

    validateProviderId(item.name);

    if (seenIds.has(item.name)) {
      throw new Error(`Duplicate provider ID: ${item.name}`);
    }
    seenIds.add(item.name);

    const providerPath = join(PROVIDERS_DIR, item.name);
    const indexPath = join(providerPath, 'index.ts');

    if (!existsSync(indexPath)) {
      console.warn(`⚠️  Skipping ${item.name}: missing index.ts`);
      continue;
    }

    const manifestPath = join(providerPath, 'manifest.yaml');
    let manifest: unknown | undefined;

    if (existsSync(manifestPath)) {
      const content = readFileSync(manifestPath, 'utf8');
      try {
        const parsed = YAML.parse(content);
        ManifestSchema.parse(parsed);
        manifest = parsed;
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        throw new Error(
          `Invalid manifest.yaml for provider "${item.name}": ${message}`
        );
      }
    }

    entries.push({
      id: item.name,
      path: `../${item.name}`,
      hasManifest: !!manifest,
      manifest,
    });
  }

  return entries;
}

function toCamelCase(str: string): string {
  return str.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function generateRegistry(entries: ProviderEntry[]): string {
  const imports = entries.map(e =>
    `import * as ${toCamelCase(e.id)}Module from '${e.path}';`
  ).join('\n');

  const manifestData = entries
    .filter(e => e.manifest)
    .map(e => `  '${e.id}': ${JSON.stringify(e.manifest)},`)
    .join('\n');

  const typeUnion = entries.map(e => `  | '${e.id}'`).join('\n');

  return `// AUTO-GENERATED FILE - DO NOT EDIT
// Generated by scripts/generateProviderRegistry.ts
// This file is regenerated on every build

${imports}

// Manifest data (for build-time access)
export const PROVIDER_MANIFESTS: Record<string, unknown> = {
${manifestData}
};

// Module loaders (for runtime access)
export const PROVIDER_MODULES = {
${entries.map(e => `  '${e.id}': ${toCamelCase(e.id)}Module,`).join('\n')}
} as const;

export type ProviderId = keyof typeof PROVIDER_MODULES;

export type BuiltinAiProviderId =
${typeUnion};

export const BUILTIN_AI_PROVIDER_IDS: readonly BuiltinAiProviderId[] = [
${entries.map(e => `  '${e.id}',`).join('\n')}
] as const;

export const PROVIDER_ID_SET = new Set<string>(BUILTIN_AI_PROVIDER_IDS);

export const isBuiltinProviderId = (value: unknown): value is BuiltinAiProviderId =>
  typeof value === 'string' && PROVIDER_ID_SET.has(value);
`;
}

// 执行生成
const entries = scanProviders();
const code = generateRegistry(entries);

// 确保输出目录存在
mkdirSync(dirname(OUTPUT_FILE), { recursive: true });
writeFileSync(OUTPUT_FILE, code);

console.log(`✓ Generated registry with ${entries.length} providers:`);
entries.forEach(e => console.log(`  - ${e.id}`));
```

- [ ] **Step 2: 测试脚本执行**

Run: `npx tsx scripts/generateProviderRegistry.ts`
Expected:
```
⚠️  Skipping aliyun: missing index.ts
⚠️  Skipping openai: missing index.ts
...
✓ Generated registry with 0 providers
```

- [ ] **Step 3: 验证生成的文件**

Run: `cat src/lib/ai/providers/__registry__/index.ts`
Expected: 包含空注册表和类型定义

- [ ] **Step 4: Commit**

```bash
git add scripts/generateProviderRegistry.ts
git add src/lib/ai/providers/__registry__/index.ts
git commit -m "feat(provider): add registry generation script

Add prebuild script to scan provider directories and generate registry.
Validates manifest.yaml with Zod schema.
Generates type-safe ProviderId union type.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 1.4: 配置 package.json 构建集成

**Files:**
- Modify: `package.json`

**Context:**
将 registry 生成集成到构建流程中。

- [ ] **Step 1: 添加 scripts**

```json
{
  "scripts": {
    "generate:provider-registry": "tsx scripts/generateProviderRegistry.ts",
    "prebuild": "run-s generate:provider-registry clean:dev compile:app compile:packageJSON",
    "dev": "run-s generate:provider-registry && vite"
  }
}
```

- [ ] **Step 2: 验证脚本可用**

Run: `npm run generate:provider-registry`
Expected: 成功执行

- [ ] **Step 3: Commit**

```bash
git add package.json
git commit -m "build: integrate provider registry generation

Add generate:provider-registry script.
Hook into prebuild and dev workflows.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 2: Provider 迁移示例

### Task 2.1: 迁移 Aliyun Provider（示例）

**Files:**
- Create: `src/lib/ai/providers/aliyun/manifest.yaml`
- Create: `src/lib/ai/providers/aliyun/index.ts`
- Create: `src/lib/ai/providers/aliyun/AliyunChatProvider.ts`
- Modify: `src/lib/ai/providers/AliyunProvider.ts` (标记为废弃)

**Context:**
将现有 AliyunProvider 迁移到新目录结构，作为其他 provider 迁移的示例。

- [ ] **Step 1: 创建目录结构**

```bash
mkdir -p src/lib/ai/providers/aliyun
```

- [ ] **Step 2: 从现有 manifest 提取 YAML**

```yaml
# src/lib/ai/providers/aliyun/manifest.yaml
domains:
  - ai

sourceCapabilities:
  byok: true
  server: true

runtimeDefaults:
  baseUrl: https://dashscope.aliyuncs.com/compatible-mode/v1
  model: qwen-flash
  defaultModels:
    - qwen-flash
    - qwen-vl-max
    - qwen-max

capabilityDefaults:
  protocolFamily: openai-compatible

requestPolicy:
  endpoint: /chat/completions
  byokApiKeyRequired: true
  stream:
    supported: true
  serverBinding:
    supported: true
    snapshotField: aliyunServerBaseUrl

validationAdapter:
  validate:
    type: ai
  listModels:
    supported: true
    authScheme: bearer
    modelResolver: openai

errorMapper:
  401: provider_not_configured
  429: retryable
  default: provider_fatal

ui:
  displayName: 阿里云 DashScope
  showInKeyInputList: true
  byokAdd:
    fields: [apiKey]
    fieldLabels:
      apiKey: API Key
```

- [ ] **Step 3: 移动并重构 Provider 实现**

```typescript
// src/lib/ai/providers/aliyun/AliyunChatProvider.ts
// 从 src/lib/ai/providers/AliyunProvider.ts 移动代码
// (保持实现不变，仅调整导入路径)
```

- [ ] **Step 4: 创建 index.ts 入口**

```typescript
// src/lib/ai/providers/aliyun/index.ts
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { AliyunChatProvider } from './AliyunChatProvider';
import { mapAliyunError } from './errorMapper';
import { createAppLogger } from 'lib/logger';

const logger = createAppLogger('preload');

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  config,
  signalProvider
) => {
  return new AliyunChatProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    logger,
    signalProvider,
  });
};

export const mapProviderError = mapAliyunError;
export const supportsServerSource = true;
export const supportsServerBindingEndpoint = true;
```

- [ ] **Step 5: 移动 error mapper**

```typescript
// src/lib/ai/providers/aliyun/errorMapper.ts
// 从 src/preload/ai/core/aiErrorMapper.ts 提取 aliyun 相关代码
```

- [ ] **Step 6: 验证构建**

Run: `npm run generate:provider-registry`
Expected:
```
✓ Generated registry with 1 providers:
  - aliyun
```

- [ ] **Step 7: 运行类型检查**

Run: `npm run typecheck`
Expected: PASS

- [ ] **Step 8: 运行测试**

Run: `npm test -- src/lib/ai/providers/aliyun`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add src/lib/ai/providers/aliyun/
git commit -m "feat(provider): migrate aliyun to pluggable structure

Move aliyun provider to src/lib/ai/providers/aliyun/.
Add manifest.yaml with provider metadata.
Export createProvider and mapProviderError from index.ts.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 3: 集成与废弃旧系统

### Task 3.1: 更新现有 Registry 使用生成的新系统

**Files:**
- Modify: `src/preload/ai/core/providerRegistry.ts`
- Modify: `src/shared/ai/types.ts`

**Context:**
将现有硬编码的 registry 切换到生成的注册表系统。

- [ ] **Step 1: 更新类型导入**

```typescript
// src/shared/ai/types.ts
// 从生成文件中导入 BuiltinAiProviderId
import type { BuiltinAiProviderId } from 'lib/ai/providers/__registry__';

// 移除现有的 BuiltinAiProviderId 定义
// export type BuiltinAiProviderId = ... (删除)
```

- [ ] **Step 2: 更新 providerRegistry 使用生成类型**

```typescript
// src/preload/ai/core/providerRegistry.ts
import {
  PROVIDER_MODULES,
  type BuiltinAiProviderId,
} from 'lib/ai/providers/__registry__';
import { validateProviderAdapter } from 'shared/providers/adapter';

// 修改 resolveProviderRegistryItem
export const resolveProviderRegistryItem = async (
  providerId: BuiltinAiProviderId
): Promise<ProviderRegistryItem> => {
  const module = PROVIDER_MODULES[providerId];
  validateProviderAdapter(module, providerId);

  // 从模块构建 registry item
  return {
    providerId,
    createRuntimeProvider: module.createProvider,
    // ... 其他字段
  };
};
```

- [ ] **Step 3: 验证类型检查**

Run: `npm run typecheck`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/preload/ai/core/providerRegistry.ts
git add src/shared/ai/types.ts
git commit -m "refactor(provider): integrate generated registry

Switch from hardcoded provider registry to generated one.
Import BuiltinAiProviderId from __registry__.
Add runtime validation with validateProviderAdapter.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 3.2: 标记旧 Manifest 系统为废弃

**Files:**
- Modify: `src/shared/providers/manifests/index.ts`
- Modify: `src/preload/ai/core/providerRuntimeAdapters.ts`

**Context:**
添加废弃标记，引导开发者使用新系统。

- [ ] **Step 1: 添加 JSDoc 废弃标记**

```typescript
// src/shared/providers/manifests/index.ts
/**
 * @deprecated Use the new pluggable provider system instead.
 * New providers should be added to src/lib/ai/providers/<name>/
 * See docs/superpowers/specs/2026-04-01-pluggable-provider-design.md
 */
export const BUILTIN_AI_PROVIDER_MANIFEST_LIST = ...
```

- [ ] **Step 2: 同样标记旧 adapters**

```typescript
// src/preload/ai/core/providerRuntimeAdapters.ts
/**
 * @deprecated Provider adapters should now be defined in
 * src/lib/ai/providers/<name>/index.ts
 */
export const BUILTIN_RUNTIME_PROVIDER_ADAPTERS = ...
```

- [ ] **Step 3: Commit**

```bash
git add src/shared/providers/manifests/index.ts
git add src/preload/ai/core/providerRuntimeAdapters.ts
git commit -m "chore(provider): mark old registry as deprecated

Add @deprecated JSDoc to old manifest and adapter systems.
Direct developers to use new pluggable provider directory structure.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 阶段 4: 测试与文档

### Task 4.1: 添加 Registry 生成测试

**Files:**
- Create: `scripts/__tests__/generateProviderRegistry.test.ts`

**Context:**
测试 registry 生成脚本的正确性。

- [ ] **Step 1: 编写测试**

```typescript
// scripts/__tests__/generateProviderRegistry.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { execSync } from 'child_process';

describe('generateProviderRegistry', () => {
  const tmpDir = mkdtempSync('/tmp/provider-test-');
  const providersDir = join(tmpDir, 'src/lib/ai/providers');
  const registryFile = join(providersDir, '__registry__/index.ts');

  beforeEach(() => {
    mkdirSync(providersDir, { recursive: true });
    mkdirSync(join(providersDir, 'test-provider'), { recursive: true });
    writeFileSync(
      join(providersDir, 'test-provider/index.ts'),
      'export const createProvider = () => {};\nexport const mapProviderError = () => ({});'
    );
    writeFileSync(
      join(providersDir, 'test-provider/manifest.yaml'),
      `domains:\n  - ai\nsourceCapabilities:\n  byok: true\nruntimeDefaults:\n  baseUrl: https://test.com\n  model: test-model\nrequestPolicy:\n  endpoint: /chat\n  byokApiKeyRequired: true\n  stream:\n    supported: true\nvalidationAdapter:\n  validate:\n    type: ai\nerrorMapper:\n  401: provider_not_configured\n  default: provider_fatal\nui:\n  displayName: Test Provider\n  showInKeyInputList: true\n  byokAdd:\n    fields: [apiKey]\n    fieldLabels:\n      apiKey: API Key`
    );
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true });
  });

  it('should generate registry with discovered providers', () => {
    // Run generation script
    execSync('npx tsx scripts/generateProviderRegistry.ts', {
      cwd: tmpDir,
      env: { ...process.env, PROVIDERS_DIR: providersDir }
    });

    expect(existsSync(registryFile)).toBe(true);
    const content = readFileSync(registryFile, 'utf8');
    expect(content).toContain('test-provider');
    expect(content).toContain("export type BuiltinAiProviderId =");
  });

  it('should validate manifest.yaml schema', () => {
    // Write invalid manifest
    writeFileSync(
      join(providersDir, 'test-provider/manifest.yaml'),
      'invalid: yaml: content: ['
    );

    expect(() => {
      execSync('npx tsx scripts/generateProviderRegistry.ts', {
        cwd: tmpDir,
        env: { ...process.env, PROVIDERS_DIR: providersDir }
      });
    }).toThrow();
  });
});
```

- [ ] **Step 2: 运行测试**

Run: `npm test -- scripts/__tests__/generateProviderRegistry.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add scripts/__tests__/generateProviderRegistry.test.ts
git commit -m "test(provider): add registry generation tests

Test provider discovery from directories.
Test manifest.yaml schema validation.
Test generated TypeScript output.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4.2: 更新 Provider 开发文档

**Files:**
- Create: `docs/guides/adding-a-new-provider.md`

**Context:**
为开发者提供清晰的添加 provider 指南。

- [ ] **Step 1: 编写文档**

```markdown
# 添加新的 AI Provider

本指南说明如何添加新的 AI Provider 到系统中。

## 快速开始

```bash
# 1. 创建 provider 目录
mkdir -p src/lib/ai/providers/my-provider

# 2. 创建 manifest.yaml
cat > src/lib/ai/providers/my-provider/manifest.yaml << 'EOF'
domains:
  - ai

sourceCapabilities:
  byok: true
  server: false

runtimeDefaults:
  baseUrl: https://api.myprovider.com/v1
  model: default-model

requestPolicy:
  endpoint: /chat/completions
  byokApiKeyRequired: true
  stream:
    supported: true

validationAdapter:
  validate:
    type: ai

errorMapper:
  401: provider_not_configured
  default: provider_fatal

ui:
  displayName: My Provider
  showInKeyInputList: true
  byokAdd:
    fields: [apiKey]
    fieldLabels:
      apiKey: API Key
EOF

# 3. 创建 index.ts
cat > src/lib/ai/providers/my-provider/index.ts << 'EOF'
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import type { AiProvider } from '../../AiProvider';

class MyProvider implements AiProvider {
  constructor(private config: { apiKey: string; model: string; baseUrl: string }) {}

  async generateAnswer(request) {
    // 实现 API 调用
    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [{ role: 'user', content: request.prompt }],
      }),
    });

    const data = await response.json();
    return {
      answer: {
        summary: data.choices[0].message.content,
        keyPoints: [],
        explanation: '',
      },
      model: this.config.model,
    };
  }
}

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (config) => {
  return new MyProvider(config);
};

export const mapProviderError: ProviderRuntimeAdapter['mapProviderError'] = (error) => {
  return { code: 'provider_fatal', message: String(error) };
};
EOF

# 4. 重新生成注册表
npm run generate:provider-registry

# 5. 验证类型检查
npm run typecheck
```

## 详细说明

### manifest.yaml

必需字段：
- `domains`: 支持的领域 (`['ai']`)
- `sourceCapabilities`: BYOK/Server 支持
- `runtimeDefaults`: 默认 baseUrl 和 model
- `requestPolicy`: API 端点和流式支持
- `validationAdapter`: 验证类型
- `errorMapper`: 错误码映射
- `ui`: 显示名称和表单配置

### index.ts

必须导出：
- `createProvider`: 创建 provider 实例的工厂函数
- `mapProviderError`: 错误映射函数

可选导出：
- `normalizeByokApiKey`: API Key 规范化
- `supportsServerSource`: 是否支持 server 源
- `supportsServerBindingEndpoint`: 是否支持 server 绑定

### 测试

添加单元测试：

```typescript
// src/lib/ai/providers/my-provider/__test__/index.test.ts
import { createProvider, mapProviderError } from '../index';

describe('MyProvider', () => {
  it('should create provider', () => {
    const provider = createProvider(
      { apiKey: 'test', model: 'model', baseUrl: 'https://test.com' },
      () => undefined
    );
    expect(provider.generateAnswer).toBeDefined();
  });

  it('should map errors', () => {
    const error = mapProviderError(new Error('test'));
    expect(error.code).toBe('provider_fatal');
  });
});
```

## 故障排除

### 注册表未更新

确保运行了：
```bash
npm run generate:provider-registry
```

### 类型错误

检查 `index.ts` 是否导出了必需的函数：
- `createProvider`
- `mapProviderError`

### Manifest 验证失败

运行生成脚本时会显示详细错误：
```
Error: Invalid manifest.yaml for provider "my-provider":
  - requestPolicy.endpoint: Required
```
```

- [ ] **Step 2: Commit**

```bash
git add docs/guides/adding-a-new-provider.md
git commit -m "docs: add provider development guide

Step-by-step guide for adding new AI providers.
Includes quick start, detailed config reference, and troubleshooting.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## 完成清单

- [ ] 所有任务完成
- [ ] 类型检查通过 (`npm run typecheck`)
- [ ] 测试通过 (`npm test`)
- [ ] Lint 通过 (`npm run lint`)
- [ ] 文档更新完成

---

**执行方式选择：**

1. **Subagent-Driven (推荐)** - 每个任务派生子代理，快速迭代
2. **Inline Execution** - 在当前会话顺序执行

请确认后开始执行。