# 添加新的 AI Provider

本指南说明如何添加新的 AI Provider 到系统中，使用可插拔 Provider 架构。

## 快速开始

创建一个新的 Provider 只需三步：创建目录、添加配置文件、实现接口。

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

### 目录结构

每个 Provider 必须位于 `src/lib/ai/providers/<provider-id>/` 目录下：

```
src/lib/ai/providers/
├── my-provider/
│   ├── manifest.yaml      # Provider 元数据配置
│   ├── index.ts           # 入口文件（必须导出 createProvider 和 mapProviderError）
│   ├── MyProvider.ts      # Provider 实现类（可选，可放在 index.ts 中）
│   ├── errorMapper.ts     # 错误映射（可选，可放在 index.ts 中）
│   └── __tests__/         # 单元测试（可选）
│       └── index.test.ts
└── __registry__/          # 自动生成的注册表
    └── index.ts
```

### manifest.yaml

必需字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `domains` | `string[]` | 支持的领域，目前支持 `['ai']` |
| `sourceCapabilities` | `object` | BYOK/Server 支持配置 |
| `sourceCapabilities.byok` | `boolean` | 是否支持 BYOK 模式 |
| `sourceCapabilities.server` | `boolean` | 是否支持 Server 模式 |
| `runtimeDefaults` | `object` | 运行时默认值 |
| `runtimeDefaults.baseUrl` | `string` | API 基础 URL |
| `runtimeDefaults.model` | `string` | 默认模型 ID |
| `requestPolicy` | `object` | API 请求策略 |
| `requestPolicy.endpoint` | `string` | API 端点路径 |
| `requestPolicy.byokApiKeyRequired` | `boolean` | BYOK 是否需要 API Key |
| `requestPolicy.stream.supported` | `boolean` | 是否支持流式输出 |
| `validationAdapter` | `object` | 验证适配器配置 |
| `validationAdapter.validate.type` | `string` | 验证类型 (`ai`, `ollama_with_models`, `stt`) |
| `errorMapper` | `object` | HTTP 错误码映射 |
| `errorMapper.401` | `string` | 401 错误码映射 |
| `errorMapper.default` | `string` | 默认错误映射 |
| `ui` | `object` | UI 配置 |
| `ui.displayName` | `string` | 显示名称 |
| `ui.showInKeyInputList` | `boolean` | 是否在密钥输入列表中显示 |
| `ui.byokAdd.fields` | `string[]` | BYOK 添加表单字段 |

完整示例：

```yaml
# src/lib/ai/providers/my-provider/manifest.yaml
domains:
  - ai

sourceCapabilities:
  byok: true
  server: true

runtimeDefaults:
  baseUrl: https://api.myprovider.com/v1
  model: default-model
  defaultModels:
    - model-a
    - model-b

capabilityDefaults:
  protocolFamily: openai-compatible
  reasoning:
    enabled: true
    deltaField: reasoning_content
    messageField: reasoning_content
  request:
    prefersJsonObjectResponse: true
    requiresJsonKeywordHint: true

requestPolicy:
  endpoint: /chat/completions
  byokApiKeyRequired: true
  stream:
    supported: true
    param: stream
  serverBinding:
    supported: true
    snapshotField: myProviderServerBaseUrl
  response_format:
    supported: true
    param: response_format

validationAdapter:
  validate:
    type: ai
  listModels:
    supported: true
    endpoint: /models
    authScheme: bearer
    modelResolver: openai
  validateModel:
    supported: true
    strategy: model_list
  modelListRequired: true

errorMapper:
  401: provider_not_configured
  403: permission_denied
  429: retryable
  default: provider_fatal

fallbackPolicy:
  retryable: true
  retryAfterHeader: Retry-After
  fallbackToDefault: false

ui:
  displayName: My Provider
  showInKeyInputList: true
  byokAdd:
    fields: [apiKey, baseUrl]
    validateType: ai
    fieldLabels:
      apiKey: API Key
      baseUrl: Base URL
    fieldBindings:
      - field: apiKey
        bindingKey: myProviderApiKey
        handlerToken: my-provider
  errorMessages:
    provider_not_configured: API Key 无效
    retryable: 服务不可用，请重试
    fatal: 发生未知错误
    permission_denied: 请求被拒绝
```

### index.ts

必须导出以下接口：

```typescript
// src/lib/ai/providers/my-provider/index.ts
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import type { AiProvider } from 'lib/ai/AiProvider';
import type { AppError } from 'shared/appError';

// 必需导出
export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  config: { apiKey: string; model: string; baseUrl: string; },
  signalProvider: () => AbortSignal | undefined
): AiProvider => {
  // 返回 Provider 实例
  return new MyProvider(config, signalProvider);
};

export const mapProviderError: ProviderRuntimeAdapter['mapProviderError'] = (
  error: unknown
): AppError => {
  // 映射错误到 AppError
  return {
    code: 'provider_fatal',
    message: String(error),
  };
};

// 可选导出
export const normalizeByokApiKey: ProviderRuntimeAdapter['normalizeByokApiKey'] = (
  apiKey: string
): string => {
  // 规范化 API Key（如去除空格、添加前缀等）
  return apiKey.trim();
};

export const supportsServerSource = true;
export const supportsServerBindingEndpoint = true;
```

Provider 实现示例：

```typescript
// src/lib/ai/providers/my-provider/MyProvider.ts
import type { AiProvider, GenerateAnswerRequest, GenerateAnswerResult } from 'lib/ai/AiProvider';

export class MyProvider implements AiProvider {
  constructor(
    private config: {
      apiKey: string;
      model: string;
      baseUrl: string;
    },
    private signalProvider: () => AbortSignal | undefined
  ) {}

  async generateAnswer(request: GenerateAnswerRequest): Promise<GenerateAnswerResult> {
    const signal = this.signalProvider();

    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [{ role: 'user', content: request.prompt }],
        stream: false,
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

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
```

### 错误映射

错误映射函数将 Provider 特定的错误转换为标准的 `AppError`：

```typescript
// src/lib/ai/providers/my-provider/errorMapper.ts
import type { AppError } from 'shared/appError';

export function mapMyProviderError(error: unknown): AppError {
  if (error instanceof Response) {
    switch (error.status) {
      case 401:
        return { code: 'provider_not_configured', message: 'API Key 无效' };
      case 429:
        return { code: 'retryable', message: '请求过于频繁，请稍后重试' };
      case 500:
        return { code: 'retryable', message: '服务暂时不可用' };
      default:
        return { code: 'provider_fatal', message: `未知错误: ${error.status}` };
    }
  }

  if (error instanceof Error) {
    if (error.message.includes('network')) {
      return { code: 'retryable', message: '网络错误，请检查连接' };
    }
    return { code: 'provider_fatal', message: error.message };
  }

  return { code: 'provider_fatal', message: '发生未知错误' };
}
```

## 测试

添加单元测试：

```typescript
// src/lib/ai/providers/my-provider/__tests__/index.test.ts
import { describe, it, expect } from 'vitest';
import { createProvider, mapProviderError } from '../index';

describe('MyProvider', () => {
  it('should create provider with valid config', () => {
    const provider = createProvider(
      {
        apiKey: 'test-key',
        model: 'test-model',
        baseUrl: 'https://test.com',
      },
      () => undefined
    );

    expect(provider).toBeDefined();
    expect(provider.generateAnswer).toBeDefined();
  });

  it('should map errors correctly', () => {
    const error = new Error('test error');
    const mapped = mapProviderError(error);

    expect(mapped.code).toBe('provider_fatal');
    expect(mapped.message).toBe('test error');
  });
});
```

运行测试：

```bash
npm test -- src/lib/ai/providers/my-provider
```

## 验证

### 1. 生成注册表

```bash
npm run generate:provider-registry
```

预期输出：
```
✓ Generated registry with N providers:
  - my-provider
  - ...
```

### 2. 类型检查

```bash
npm run typecheck
```

### 3. 运行测试

```bash
npm test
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

### Provider 未出现在列表中

检查：
1. 目录名是否全小写，使用连字符（如 `my-provider`）
2. 是否包含 `index.ts` 文件
3. `index.ts` 是否正确导出必需函数

### 构建失败

检查生成的注册表文件：
```bash
cat src/lib/ai/providers/__registry__/index.ts
```

确保包含你的 provider：
```typescript
import * as myProviderModule from '../my-provider';
// ...
export const PROVIDER_MODULES = {
  'my-provider': myProviderModule,
  // ...
};
```

## 参考实现

查看现有 Provider 作为参考：

- `src/lib/ai/providers/aliyun/` - 阿里云 DashScope
- `src/lib/ai/providers/ollama/` - Ollama 本地模型
- `src/lib/ai/providers/openai-compatible/` - OpenAI 兼容接口

## 架构说明

### 构建时注册

Provider 在构建时被扫描并注册：

1. `scripts/generateProviderRegistry.ts` 扫描 `src/lib/ai/providers/*/`
2. 验证每个 `manifest.yaml`
3. 生成 `src/lib/ai/providers/__registry__/index.ts`
4. 运行时直接导入生成的注册表

### Provider ID

Provider ID 由目录名自动派生：
- 必须全小写
- 只能包含字母、数字、连字符
- 必须以字母开头
- 示例：`my-provider`, `openai-compatible`

### 接口契约

Provider 必须实现 `ProviderRuntimeAdapter` 接口：

```typescript
interface ProviderRuntimeAdapter {
  createProvider: (config, signalProvider) => AiProvider;
  mapProviderError: (error) => AppError;
  normalizeByokApiKey?: (apiKey) => string;
  supportsServerBindingEndpoint?: boolean;
}
```

Provider 的 BYOK/Server 来源能力由 `manifest.yaml` 的
`sourceCapabilities` 声明，设置/账户选择边界负责选出最终来源；请求执行阶段只校验并消费已冻结的来源，不能通过 Adapter 静默切换来源。

运行时通过 `validateProviderAdapter()` 验证导出。
