# 可插拔 Provider 架构设计文档

**日期**: 2026-04-01
**状态**: 设计阶段
**作者**: Claude Code

---

## 1. 概述

### 1.1 目标

重构 AI Provider 系统，使其支持**代码插件**方式添加新 provider：
- 开发者只需在指定目录创建新 provider 目录
- 无需修改任何注册文件或核心代码
- 构建时自动发现并注册

### 1.2 现状问题

当前添加新 provider 需要修改多处文件：
1. `shared/providers/manifests/index.ts` - 添加 manifest
2. `preload/ai/core/providerRuntimeAdapters.ts` - 添加 runtime adapter
3. `shared/ai/types.ts` - 添加 provider ID 到联合类型

这种硬编码方式不利于扩展和维护。

### 1.3 设计原则

| 原则 | 说明 |
|------|------|
| 约定优于配置 | 通过目录结构自动推导 provider ID |
| 混合配置 | 简单配置用声明式(YAML)，复杂逻辑用编程式(TS) |
| 构建时确定 | 构建时扫描生成注册表，保证类型安全 |
| 向后兼容 | 不破坏现有 provider 的使用方式 |

### 1.4 技术约束

**Vite/Electron 环境限制**：
- 不能使用 Node.js `fs` 模块在渲染进程中读取 YAML 文件
- 解决方案：**预构建脚本**在 `npm run build` 之前运行，将 YAML 转换为 TypeScript/JSON
- 使用 `vite-plugin-yaml` 作为开发时的备选方案（可选）

**类型安全要求**：
- 动态导入的 provider 模块必须在构建时验证导出接口
- 使用 TypeScript 类型断言 + 运行时验证双重保障

---

## 2. 架构设计

### 2.1 目录结构

```
src/lib/ai/providers/
├── aliyun/
│   ├── index.ts          # 主入口：导出 provider 实现（必需）
│   ├── manifest.yaml     # 声明式配置（可选，推荐）
│   └── types.ts          # 类型定义（可选）
├── openai/
│   ├── index.ts
│   └── manifest.yaml
├── deepseek/             # 新增 provider 只需创建目录
│   ├── index.ts
│   └── manifest.yaml
├── ollama/
│   ├── index.ts
│   ├── manifest.yaml
│   └── ollamaChatRequest.ts  # 子模块（可选）
└── __registry__/         # 构建时自动生成
    └── index.ts          # 自动生成的注册表
```

### 2.2 Provider ID 推导

- **自动推导**：使用目录名作为 provider ID
- 例：`providers/deepseek/` → ID 为 `deepseek`
- **命名规范**：使用 kebab-case（短横线连接小写字母）
- **合法性检查**：构建时验证目录名是否符合标识符规范

### 2.3 配置文件 (`manifest.yaml`)

用于声明式配置，避免编写重复代码。

**Schema 验证**：使用 Zod 在构建时验证（见 2.7 节）。

```yaml
# manifest.yaml
# id: auto  # 可选，默认使用目录名

domains:
  - ai

sourceCapabilities:
  byok: true
  server: false

runtimeDefaults:
  baseUrl: https://api.deepseek.com/v1
  model: deepseek-chat
  # defaultModels:  # 可选的默认模型列表
  #   - deepseek-chat
  #   - deepseek-coder

capabilityDefaults:
  protocolFamily: openai-compatible
  reasoning:
    enabled: false

requestPolicy:
  endpoint: /chat/completions
  byokApiKeyRequired: true
  stream:
    supported: true
    param: stream
  serverBinding:
    supported: false
    snapshotField: ollamaServerBaseUrl  # 仅当 supported: true 时有效

validationAdapter:
  validate:
    type: ai  # ai | ollama_with_models | stt
  listModels:
    supported: true
    endpoint: /models
    authScheme: bearer
    modelResolver: openai

errorMapper:
  401: provider_not_configured
  429: retryable
  default: provider_fatal

fallbackPolicy:
  retryable: true
  fallbackToDefault: false

ui:
  displayName: DeepSeek
  showInKeyInputList: true
  byokAdd:
    fields: [apiKey]  # apiKey | baseUrl | secretId | secretKey
    validateType: ai
    fieldLabels:
      apiKey: API Key
    # fieldBindings:  # 可选的自定义绑定
    #   - field: apiKey
    #     bindingKey: deepseek.apiKey
    #     handlerToken: api_key
  errorMessages:
    provider_not_configured: 请先配置 DeepSeek API Key
    retryable: 请求失败，请稍后重试
    fatal: DeepSeek 服务暂时不可用
```

### 2.4 编程式入口 (`index.ts`)

用于实现复杂逻辑和自定义行为：

```typescript
// index.ts
import type { AiProvider } from '../../AiProvider';
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';

/**
 * 创建 Provider 实例
 */
export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  config,
  signalProvider
) => {
  return new DeepSeekProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    signalProvider,
  });
};

/**
 * 错误映射函数
 */
export const mapProviderError: ProviderRuntimeAdapter['mapProviderError'] = (
  error
) => {
  if (error instanceof DeepSeekApiError) {
    switch (error.code) {
      case 'invalid_api_key':
        return { code: 'provider_not_configured', message: 'API Key 无效' };
      case 'rate_limit':
        return { code: 'retryable', message: '请求过于频繁', retryAfter: 60 };
    }
  }
  return { code: 'provider_fatal', message: String(error) };
};

/**
 * 可选：自定义字段规范化
 */
export const normalizeByokApiKey: ProviderRuntimeAdapter['normalizeByokApiKey'] = (
  apiKey
) => {
  return apiKey.trim().replace(/^sk-/, '');
};

/**
 * 可选：源选择解析
 */
export const resolveEffectiveSource: ProviderRuntimeAdapter['resolveEffectiveSource'] = (
  input
) => {
  // 自定义源选择逻辑
  if (input.requestedSource === 'server' && !input.availableProviders.includes('deepseek')) {
    return {
      effectiveSource: 'byok',
      correctionReason: 'server_not_available',
    };
  }
  return { effectiveSource: input.requestedSource };
};
```

### 2.5 构建时注册表生成

**方案选择**：预构建脚本（推荐）

在 Vite 构建之前运行 Node.js 脚本，扫描 provider 目录并生成注册表代码。这样可以：
- 使用 Node.js `fs` 模块读取 YAML
- 验证 manifest 结构
- 生成类型安全的 TypeScript 代码

**构建流程**：
```
npm run build
  └── scripts/generateProviderRegistry.ts (预构建)
      ├── 扫描 src/lib/ai/providers/*/
      ├── 读取 manifest.yaml
      ├── 验证 schema
      └── 生成 src/lib/ai/providers/__registry__/index.ts
  └── vite build
      └── 使用生成的注册表
```

**预构建脚本** (`scripts/generateProviderRegistry.ts`)：

```typescript
// scripts/generateProviderRegistry.ts
import { readdirSync, readFileSync, existsSync } from 'fs';
import { join, basename } from 'path';
import { parse } from 'yaml';

const PROVIDERS_DIR = 'src/lib/ai/providers';
const OUTPUT_FILE = 'src/lib/ai/providers/__registry__/index.ts';

interface ProviderEntry {
  id: string;
  path: string;
  hasManifest: boolean;
}

function scanProviders(): ProviderEntry[] {
  const entries: ProviderEntry[] = [];
  const items = readdirSync(PROVIDERS_DIR, { withFileTypes: true });

  for (const item of items) {
    if (!item.isDirectory()) continue;
    if (item.name.startsWith('_')) continue; // 跳过 __registry__ 等

    const providerPath = join(PROVIDERS_DIR, item.name);
    const indexPath = join(providerPath, 'index.ts');

    if (!existsSync(indexPath)) {
      console.warn(`Warning: ${item.name} missing index.ts, skipping`);
      continue;
    }

    entries.push({
      id: item.name,
      path: `../${item.name}`,
      hasManifest: existsSync(join(providerPath, 'manifest.yaml')),
    });
  }

  return entries;
}

function generateRegistry(entries: ProviderEntry[]): string {
  const imports = entries.map(e =>
    `const ${toCamelCase(e.id)}Loader = () => import('${e.path}');`
  ).join('\n');

  const registry = entries.map(e =>
    `  '${e.id}': ${toCamelCase(e.id)}Loader,`
  ).join('\n');

  const typeUnion = entries.map(e => `  | '${e.id}'`).join('\n');

  return `// AUTO-GENERATED FILE - DO NOT EDIT
// Generated by scripts/generateProviderRegistry.ts

${imports}

export const PROVIDER_REGISTRY = {
${registry}
} as const;

export type ProviderId = keyof typeof PROVIDER_REGISTRY;

export type BuiltinAiProviderId =${typeUnion};

export const BUILTIN_AI_PROVIDER_IDS: readonly BuiltinAiProviderId[] = [
${entries.map(e => `  '${e.id}',`).join('\n')}
] as const;

export const PROVIDER_ID_SET = new Set<string>(BUILTIN_AI_PROVIDER_IDS);

export const isBuiltinProviderId = (value: unknown): value is BuiltinAiProviderId =>
  typeof value === 'string' && PROVIDER_ID_SET.has(value);
`;
}

function toCamelCase(str: string): string {
  return str.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

// 执行生成
const entries = scanProviders();
const code = generateRegistry(entries);
// writeFileSync(OUTPUT_FILE, code);
console.log(`Generated registry with ${entries.length} providers`);
```

生成的注册表文件示例：

```typescript
// src/lib/ai/providers/__registry__/index.ts (AUTO-GENERATED)
// AUTO-GENERATED FILE - DO NOT EDIT

const aliyunLoader = () => import('../aliyun');
const openaiLoader = () => import('../openai');
const deepseekLoader = () => import('../deepseek');
const ollamaLoader = () => import('../ollama');

export const PROVIDER_REGISTRY = {
  'aliyun': aliyunLoader,
  'openai': openaiLoader,
  'deepseek': deepseekLoader,
  'ollama': ollamaLoader,
} as const;

export type ProviderId = keyof typeof PROVIDER_REGISTRY;

export type BuiltinAiProviderId =
  | 'aliyun'
  | 'openai'
  | 'deepseek'
  | 'ollama';

export const BUILTIN_AI_PROVIDER_IDS: readonly BuiltinAiProviderId[] = [
  'aliyun',
  'openai',
  'deepseek',
  'ollama',
] as const;

export const PROVIDER_ID_SET = new Set<string>(BUILTIN_AI_PROVIDER_IDS);

export const isBuiltinProviderId = (value: unknown): value is BuiltinAiProviderId =>
  typeof value === 'string' && PROVIDER_ID_SET.has(value);
```

**构建集成**：

在 `package.json` 中添加 prebuild 脚本：

```json
{
  "scripts": {
    "prebuild": "run-s generate:provider-registry clean:dev compile:app",
    "generate:provider-registry": "tsx scripts/generateProviderRegistry.ts",
    "build": "pnpm electron-builder",
    "dev": "run-s generate:provider-registry && vite"
  }
}
```

**注意**：`generate:provider-registry` 必须在其他构建步骤之前运行，因为：
1. 生成的 `__registry__/index.ts` 是 TypeScript 编译的输入
2. 其他模块会导入注册表类型（`BuiltinAiProviderId`）
3. 清理步骤 (`clean:dev`) 不应删除生成的文件

**开发工作流**：

```bash
# 添加新 provider 后
npm run generate:provider-registry  # 重新生成注册表
npm run dev                         # 启动开发服务器
```

### 2.6 Manifest 合并逻辑

构建时将 `manifest.yaml` 和 `index.ts` 导出的内容合并：

```typescript
// 伪代码
import { validateProviderAdapter } from 'shared/providers/adapter';

async function loadProvider(entry: ProviderEntry): Promise<ProviderRegistryEntry> {
  // 1. 加载 manifest.yaml（如果存在）
  const manifestYaml = entry.hasManifest
    ? parse(readFileSync(join(entry.path, 'manifest.yaml'), 'utf8'))
    : {};

  // 2. 动态导入 index.ts
  const module = await entry.loader();

  // 3. 验证模块导出（运行时类型检查）
  validateProviderAdapter(module, entry.id);

  // 4. 合并配置（优先级：代码 > YAML > 默认值）
  const manifest: ProviderManifest = {
    id: entry.id,
    domains: manifestYaml.domains ?? ['ai'],
    sourceCapabilities: manifestYaml.sourceCapabilities ?? { byok: true, server: false },
    runtimeDefaults: {
      ...manifestYaml.runtimeDefaults,
      ...module.manifestOverrides?.runtimeDefaults,
    },
    requestPolicy: manifestYaml.requestPolicy,
    validationAdapter: manifestYaml.validationAdapter,
    errorMapper: manifestYaml.errorMapper,
    fallbackPolicy: manifestYaml.fallbackPolicy,
    ui: manifestYaml.ui,
  };

  // 4. 构建 registry entry
  return {
    providerId: entry.id,
    createRuntimeProvider: module.createProvider,
    streamFallbackPolicy: buildStreamFallbackPolicy(manifest),
    resolveRequestTarget: buildResolveRequestTarget(manifest),
    validateConfigForSource: buildValidateConfig(manifest),
    mapProviderError: module.mapProviderError ?? buildDefaultErrorMapper(manifest),
    supportsServerBindingEndpoint: manifest.requestPolicy?.serverBinding?.supported ?? false,
    // ... 其他字段
  };
}
```

---

### 2.7 Manifest Schema 验证 (Zod)

使用 Zod 在构建时验证 `manifest.yaml` 的结构。

**`scripts/manifestSchema.ts`**：

```typescript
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

**在构建脚本中使用**：

```typescript
// scripts/generateProviderRegistry.ts
import { ManifestSchema } from './manifestSchema';
import YAML from 'yaml';

function loadManifest(path: string): ProviderManifest | undefined {
  const content = readFileSync(path, 'utf8');
  const parsed = YAML.parse(content);
  return ManifestSchema.parse(parsed); // Zod 验证，失败会抛出详细错误
}
```

**验证失败示例**：

```
Error: Invalid manifest.yaml for provider "deepseek":
  - requestPolicy.endpoint: Required
  - runtimeDefaults.baseUrl: Invalid url
```

---

## 3. 使用示例

### 3.1 添加新的 Provider

**步骤 1**: 创建目录结构

```bash
mkdir -p src/lib/ai/providers/gemini
touch src/lib/ai/providers/gemini/index.ts
touch src/lib/ai/providers/gemini/manifest.yaml
```

**步骤 2**: 编写 `manifest.yaml`

```yaml
domains:
  - ai

sourceCapabilities:
  byok: true
  server: false

runtimeDefaults:
  baseUrl: https://generativelanguage.googleapis.com/v1beta
  model: gemini-pro

requestPolicy:
  endpoint: /models/{model}:generateContent
  byokApiKeyRequired: true
  stream:
    supported: true

validationAdapter:
  validate:
    type: ai

errorMapper:
  401: provider_not_configured
  429: retryable
  default: provider_fatal

ui:
  displayName: Google Gemini
  showInKeyInputList: true
  byokAdd:
    fields: [apiKey]
    fieldLabels:
      apiKey: API Key
```

**步骤 3**: 编写 `index.ts`

```typescript
import type { AiProvider } from '../../AiProvider';
import type { ProviderRuntimeAdapter } from '../../../preload/ai/core/providerRegistry';

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  config,
  signalProvider
) => {
  return {
    async generateAnswer(request) {
      // 实现 Gemini API 调用
      const response = await fetch(
        `${config.baseUrl}/models/${config.model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: request.prompt }] }],
          }),
          signal: signalProvider?.(),
        }
      );

      const data = await response.json();
      return {
        answer: {
          summary: data.candidates[0].content.parts[0].text,
          keyPoints: [],
          explanation: '',
        },
        model: config.model,
      };
    },
  } satisfies AiProvider;
};

export const mapProviderError: ProviderRuntimeAdapter['mapProviderError'] = (error) => {
  // 自定义错误映射
  return { code: 'provider_fatal', message: String(error) };
};
```

**步骤 4**: 重新构建

```bash
npm run build
# 自动扫描并注册 gemini provider
```

### 3.2 在代码中使用

```typescript
import { PROVIDER_REGISTRY } from 'lib/ai/providers/__registry__';

// 动态加载 provider
const loader = PROVIDER_REGISTRY['gemini'];
const module = await loader();
const provider = module.createProvider(config, () => abortSignal);
```

---

## 4. 迁移现有 Provider

### 4.1 迁移步骤

1. **创建新目录结构**
   ```bash
   mkdir -p src/lib/ai/providers/aliyun
   mv src/lib/ai/providers/AliyunProvider.ts src/lib/ai/providers/aliyun/index.ts
   ```

2. **提取 manifest**
   从现有的 `shared/providers/manifests/aliyunManifest.ts` 提取配置到 `manifest.yaml`

3. **更新导入路径**
   更新 `index.ts` 中的相对导入路径

4. **测试验证**
   确保功能一致

### 4.2 向后兼容

- 现有代码通过 `shared/ai/types` 中的类型使用 provider
- 构建后生成的类型与现有类型兼容
- 迁移期间可以同时支持新旧两种注册方式

---

## 5. 错误处理

### 5.1 构建时检查

| 检查项 | 错误级别 | 说明 |
|--------|----------|------|
| 缺少 `index.ts` | Warning | 跳过该目录 |
| 无效的目录名 | Error | 目录名必须符合标识符规范 |
| 重复的 provider ID | Error | 目录名冲突 |
| 无效的 manifest.yaml | Error | YAML 解析失败或缺少必需字段 |
| 缺少 `createProvider` | Error | `index.ts` 必须导出该函数 |

### 5.2 运行时错误

```typescript
// 加载失败时提供友好的错误信息
try {
  const module = await PROVIDER_REGISTRY[providerId]();
} catch (error) {
  throw new Error(
    `Failed to load provider "${providerId}". ` +
    `Ensure the provider directory exists at src/lib/ai/providers/${providerId}/`
  );
}
```

---

## 6. 测试策略

### 6.1 构建时测试

```typescript
// __test__/providerRegistry.build.test.ts
describe('Provider Registry Build', () => {
  it('should generate valid registry', () => {
    const registry = require('../__registry__');
    expect(registry.BUILTIN_AI_PROVIDER_IDS).toContain('aliyun');
    expect(registry.BUILTIN_AI_PROVIDER_IDS).toContain('openai');
  });

  it('should have unique provider IDs', () => {
    const ids = registry.BUILTIN_AI_PROVIDER_IDS;
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });
});
```

### 6.2 Provider 单元测试

```typescript
// src/lib/ai/providers/deepseek/__test__/index.test.ts
import { createProvider, mapProviderError } from '../index';

describe('DeepSeek Provider', () => {
  it('should create provider instance', () => {
    const provider = createProvider(
      { apiKey: 'test', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1' },
      () => undefined
    );
    expect(provider.generateAnswer).toBeDefined();
  });

  it('should map API errors correctly', () => {
    const error = mapProviderError({ code: 'invalid_api_key' });
    expect(error.code).toBe('provider_not_configured');
  });
});
```

---

## 7. 附录

### 7.1 目录名规范

- 使用 kebab-case（短横线连接小写字母）
- 只允许字母、数字、短横线
- 不能以数字开头
- 示例：`deepseek`, `aliyun-dashscope`, `my-provider-v2`

### 7.2 Manifest Schema

完整的 manifest YAML schema 定义（TypeScript 类型）：

```typescript
interface ProviderManifestSchema {
  id?: 'auto' | string;  // 默认 'auto'（使用目录名）
  domains: ('ai' | 'embedding' | 'stt' | 'ocr')[];
  sourceCapabilities: {
    byok: boolean;
    server: boolean;
  };
  runtimeDefaults: {
    baseUrl: string;
    model: string;
    defaultModels?: string[];
  };
  capabilityDefaults?: {
    protocolFamily: 'openai-compatible' | 'ollama' | 'anthropic' | 'custom';
    reasoning?: {
      enabled: boolean;
      deltaField?: string;
      messageField?: string;
    };
    request?: {
      prefersJsonObjectResponse?: boolean;
      requiresJsonKeywordHint?: boolean;
    };
  };
  requestPolicy: {
    endpoint: string;
    byokApiKeyRequired: boolean;
    stream: {
      supported: boolean;
      param?: string;
    };
    serverBinding?: {
      supported: boolean;
      snapshotField: string;
    };
    response_format?: {
      supported: boolean;
      param?: string;
    };
  };
  validationAdapter: {
    validate: {
      type: 'ai' | 'ollama_with_models' | 'stt';
    };
    listModels?: {
      supported: boolean;
      endpoint?: string;
      authScheme?: 'bearer' | 'optional-bearer' | 'anthropic';
      modelResolver?: 'openai' | 'ollama';
    };
    validateModel?: {
      supported: boolean;
      strategy?: 'model_list';
    };
    modelListRequired?: boolean;
  };
  errorMapper: {
    401: string;
    403: string;
    429: string;
    default: string | ((statusCode: number, body: unknown) => string);
  };
  fallbackPolicy?: {
    retryable: boolean;
    retryAfterHeader?: string;
    fallbackToDefault: boolean;
  };
  ui: {
    displayName: string;
    showInKeyInputList: boolean;
    byokAdd: {
      fields: ('apiKey' | 'baseUrl' | 'secretId' | 'secretKey')[];
      validateType: 'ai' | 'ollama_with_models' | 'stt';
      bindingPrefix?: string;
      fieldLabels: Partial<Record<'apiKey' | 'baseUrl' | 'secretId' | 'secretKey', string>>;
      fieldBindings?: {
        field: 'apiKey' | 'baseUrl' | 'secretId' | 'secretKey';
        bindingKey: string;
        handlerToken: string;
      }[];
    };
    errorMessages?: Record<string, string>;
  };
}
```

### 7.3 相关文件

- `src/lib/ai/AiProvider.ts` - Provider 接口定义
- `src/preload/ai/core/providerRegistry.ts` - 运行时注册表
- `src/preload/ai/core/providerRuntimeAdapters.ts` - 现有适配器（将被替换）
- `src/shared/providers/types.ts` - Provider 类型定义
- `scripts/generateProviderRegistry.ts` - 构建脚本（新增）

### 7.4 接口定义位置（解决 Circular Import）

为了避免 provider 和 registry 之间的循环依赖，将共享接口定义在独立位置：

```
src/shared/providers/
├── adapter.ts          # Provider 适配器接口（NEW）
├── types.ts            # 现有类型定义
├── registry.ts         # 注册表辅助函数
└── manifests/          # 现有 manifests
```

**`src/shared/providers/adapter.ts`**（新建）：

```typescript
// src/shared/providers/adapter.ts
// 定义 Provider 必须实现的接口，供 provider 实现和 registry 同时使用

import type { AiProvider } from 'lib/ai/AiProvider';
import type { AppError } from 'shared/appError';

/**
 * Provider 运行时适配器接口
 * 每个 provider 目录的 index.ts 必须导出这些函数
 */
export interface ProviderRuntimeAdapter {
  /** 创建 provider 实例 */
  createProvider: (
    config: {
      apiKey: string;
      model: string;
      baseUrl: string;
    },
    signalProvider: () => AbortSignal | undefined
  ) => AiProvider;

  /** 映射 provider 错误到 AppError */
  mapProviderError: (error: unknown) => AppError;

  /** 可选：规范化 API Key */
  normalizeByokApiKey?: (apiKey: string) => string;

  /** 可选：解析有效源 */
  resolveEffectiveSource?: (input: {
    requestedSource: 'byok' | 'server';
    availableProviders: string[];
    aiLastValidatedAt?: Record<string, number | null>;
  }) => {
    effectiveSource: 'byok' | 'server';
    correctionReason?: string;
  };

  /** 可选：支持 server 源 */
  supportsServerSource?: boolean;

  /** 可选：支持 server 绑定端点 */
  supportsServerBindingEndpoint?: boolean;
}

/**
 * 验证模块是否实现 ProviderRuntimeAdapter
 */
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
      `Example: export const createProvider = (config, signalProvider) => new MyProvider(config)`
    );
  }

  if (typeof mod.mapProviderError !== 'function') {
    throw new Error(
      `Provider "${providerId}" must export mapProviderError function. ` +
      `Example: export const mapProviderError = (error) => ({ code: 'provider_fatal', message: String(error) })`
    );
  }
};
```

Provider 实现中使用：

```typescript
// src/lib/ai/providers/my-provider/index.ts
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (config, signalProvider) => {
  // 实现
};

export const mapProviderError: ProviderRuntimeAdapter['mapProviderError'] = (error) => {
  // 实现
};
```

---

## 8. 迁移策略

### 8.1 迁移方案：逐步迁移（推荐）

**阶段 1: 并行支持（第 1-2 周）**
- 新 provider 使用新目录结构
- 旧 provider 保持不动，继续工作
- Registry 同时支持新旧两种注册方式

**阶段 2: 迁移现有 Provider（第 3-4 周）**
- 逐个迁移现有 provider 到新目录
- 每次迁移后运行完整测试套件
- 保持提交历史（git mv）

**阶段 3: 废弃旧系统（第 5-6 周）**
- 移除旧的 manifest 和 adapter 系统
- 清理废弃代码
- 更新文档

### 8.2 具体迁移步骤

**以 Aliyun Provider 为例：**

1. **创建新目录结构**
   ```bash
   mkdir -p src/lib/ai/providers/aliyun
   ```

2. **移动并重构代码**
   ```bash
   # 移动主实现
   git mv src/lib/ai/providers/AliyunProvider.ts src/lib/ai/providers/aliyun/index.ts

   # 移动辅助文件
   git mv src/lib/ai/providers/dashscope/* src/lib/ai/providers/aliyun/
   ```

3. **创建 manifest.yaml**
   从 `shared/providers/manifests/aliyunManifest.ts` 提取配置：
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

4. **更新 index.ts 导出**
   ```typescript
   // src/lib/ai/providers/aliyun/index.ts
   import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
   import { AliyunChatProvider } from './AliyunChatProvider';
   import { mapAliyunError } from './errorMapper';

   export const createProvider: ProviderRuntimeAdapter['createProvider'] = (config, signalProvider) => {
     return new AliyunChatProvider({
       apiKey: config.apiKey,
       model: config.model,
       baseUrl: config.baseUrl,
       signalProvider,
     });
   };

   export const mapProviderError = mapAliyunError;
   export const supportsServerSource = true;
   export const supportsServerBindingEndpoint = true;
   ```

5. **验证构建**
   ```bash
   npm run prebuild  # 生成新注册表
   npm run typecheck # 验证类型
   npm test          # 运行测试
   ```

6. **删除旧文件**
   ```bash
   git rm src/shared/providers/manifests/aliyunManifest.ts
   # 更新 manifests/index.ts 移除 aliyun export
   ```

### 8.3 迁移检查清单

每个 provider 迁移后验证：

- [ ] 新目录结构正确
- [ ] manifest.yaml 格式有效
- [ ] index.ts 导出必需的函数
- [ ] 类型检查通过
- [ ] 单元测试通过
- [ ] 集成测试通过
- [ ] 设置页面能正确显示
- [ ] 运行时验证通过
- [ ] 删除旧文件

### 8.4 回滚策略

如果迁移出现问题：
1. 立即恢复旧文件
2. 从注册表中排除新目录（临时重命名）
3. 修复问题后重新迁移

---

## 9. 待决策事项（已决策）

| # | 问题 | 决策 |
|---|------|------|
| 1 | 是否保留现有 provider 文件位置？ | **逐步迁移**，新旧共存 |
| 2 | 是否支持子目录嵌套？ | **否**，扁平结构，目录名即 ID |
| 3 | 构建脚本触发时机？ | **npm run build 前**，prebuild 钩子 |
| 4 | 是否移除 manifestOverrides？ | **是**，配置统一在 YAML 中 |
| 5 | domains 字段如何映射？ | **运行时 domain 系统**，见 shared/providers/domain.ts |

---

**下一步**: 编写实现计划 (Implementation Plan)
