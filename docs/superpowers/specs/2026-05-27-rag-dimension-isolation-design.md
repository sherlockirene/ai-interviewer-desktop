# RAG Embedding 维度隔离设计

## 背景

RAG 系统使用 Qdrant 向量数据库存储 embedding 向量。当前所有 embedding provider 共用同一个 Qdrant 集合 (`ai-interviewer-memory`)，未声明向量维度。

**问题**：不同 embedding provider 输出的向量维度不同（OpenAI 1536-dim, Ollama 768-dim）。用户切换 provider 后，新旧向量维度不匹配，导致搜索静默失败。

**约束**：不得删除用户已写入的向量数据（消耗了用户额度）。

## 设计决策

### 集合命名：按 Provider 隔离

每个 embedding provider 使用独立的 Qdrant 集合：

```
ai-interviewer-memory-{providerId}                // 不同 provider
ai-interviewer-memory-{providerId}-{modelSlug}    // 同 provider 不同模型（维度可能不同）
```

示例：
- `ai-interviewer-memory-openai`
- `ai-interviewer-memory-ollama-nomic-embed-text`
- `ai-interviewer-memory-ollama-mxbai-embed-large`
- `ai-interviewer-memory-aliyun`

**命名规则**：
- `providerId`：来自 settings store，已知值为 `openai` | `ollama` | `aliyun`，均为安全的 ASCII 小写标识符
- `modelSlug`：model name 经 `slugify` 处理（小写、空格转连字符、去特殊字符），人类可读且无碰撞
- 仅当同 provider 可能有不同维度的模型时才加 modelSlug（当前仅 Ollama）
- Qdrant 集合名约束：字母数字、连字符、下划线，最长 255 字符

### 知识库数据模型扩展

`KnowledgeBaseConfig` 增加 `embeddingProviderId` 和 `embeddingModel` 字段，记录该知识库是用哪个 provider + model 写入的：

```typescript
type KnowledgeBaseConfig = {
  id: string;
  name: string;
  description?: string;
  source: KnowledgeBaseSource;
  searchEnabled: boolean;
  embeddingProviderId?: string;  // 新增：写入时使用的 embedding provider
  embeddingModel?: string;       // 新增：写入时使用的 embedding model
  createdAt: number;
  updatedAt: number;
};
```

- 导入文件或导出会话时，将当前 `embeddingProviderId` + `embeddingModel` 写入知识库配置
- 已有知识库（升级前创建的）两个字段均为 `undefined`，视为"旧版数据"
- **兼容性判断**：`embeddingProviderId + embeddingModel` 共同决定集合名，两者都匹配才算兼容

### 设置页交互：Provider 切换联动

**切换 Embedding Provider 时**，不使用 toast，而是在"Embedding 提供方"区域内显示内联提示：

```
┌─────────────────────────────────────────────────────┐
│ Embedding 提供方                                      │
│ ┌─────────────┐  ┌─────────────┐                    │
│ │  OpenAI ✓   │  │   Ollama    │                    │
│ └─────────────┘  └─────────────┘                    │
│                                                      │
│ ┌─ 知识库兼容性提示 ─────────────────────────────┐   │
│ │ 当前选中 Ollama，但以下知识库使用 OpenAI 创建：  │   │
│ │   • Interview Knowledge Base (OpenAI)           │   │
│ │                                                  │   │
│ │ 选择操作：                                       │   │
│ │ [使用 Ollama 重新生成]  [切回 OpenAI]            │   │
│ └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
```

- "使用 Ollama 重新生成"：对不兼容的知识库，用新 provider 重新 embedding 并写入新集合
  - **会话来源知识库**：从 replay 数据重新提取卡片内容 → 重新 embedding → 写入新集合
  - **文件来源知识库**：文件源文本不可恢复（仅存储了 chunk），标记为"需重新导入"，提示用户重新选择文件
  - **不删除旧集合**：旧数据仍保留在原 provider 的集合中
- "切回 OpenAI"：将 embedding provider 切换回之前的 provider

### 知识库列表：显示 Provider 来源 + 不匹配禁用

在设置页"知识库管理"列表中，每个知识库条目显示其 embedding provider 来源：

```
┌──────────────────────────────────────────────────────────┐
│ 知识库管理                                                │
│                                                           │
│ 名称              来源       嵌入模型              搜索  操作 │
│ ─────────────────────────────────────────────────────    │
│ Interview KB      会话       OpenAI               ☑    删除 │
│ 简历知识库         文件       Ollama (nomic)        ☐    删除 │
│ 旧版知识库         文件       (旧版)                ☐    删除 │
└──────────────────────────────────────────────────────────┘
```

当用户选择的 embedding provider + model 与知识库的 `embeddingProviderId + embeddingModel` 不匹配时：
- 该知识库行显示为**禁用状态**（灰色 + tooltip："此知识库使用 [旧Provider] 创建，请切换回或重新生成"）
- `searchEnabled` 复选框变为不可操作
- 搜索时自动排除不匹配的知识库（通过 `knowledgeBaseIds` 过滤实现）
- **同一 provider 不同 model 也视为不匹配**（如 Ollama nomic-embed-text vs mxbai-embed-large）

### 集合生命周期

- **创建**：`QdrantVectorStore.fromExistingCollection` 自动处理（不存在则创建）
- **切换**：新 provider 使用新集合，旧集合保留
- **回切**：切回旧 provider 时自动连接旧集合，数据仍在
- **删除**：不主动删除任何集合

### 环境变量行为

- `VITE_QDRANT_URL` / `QDRANT_URL`：保留，用于 Qdrant 服务地址
- `VITE_QDRANT_COLLECTION` / `QDRANT_COLLECTION`：**移除**，集合名现在由 provider 动态决定
- `resolveQdrantUrl()` 导出：**保持不变**，仅返回 URL，不涉及集合名，健康检查消费者不受影响

## 存量用户迁移策略

升级后首次启动时，用户已有的 `ai-interviewer-memory` 集合数据不会自动迁移。

**检测逻辑**：
1. 启动时检查旧集合 `ai-interviewer-memory` 是否存在且非空
2. 如果存在，将已有知识库的 `embeddingProviderId` 标记为 `undefined`（旧版）
3. 在知识库列表中显示"旧版"标签

**用户操作**：
- 在设置页看到"旧版"标记后，可选择"使用当前 provider 重新生成"或"切回之前的 provider"
- 不做任何操作则旧数据仍保留在旧集合中，不会丢失

## 改动清单

### 1. `createVectorStore.ts`

**当前**：固定集合名 `ai-interviewer-memory`，支持 env var 覆盖
**改为**：接收 `collectionName` 参数（必填），移除 `DEFAULT_COLLECTION` 和 env var 覆盖

```typescript
export const createVectorStore = (
  embeddingProvider: EmbeddingProvider,
  collectionName: string,      // 必填，由调用方解析
  logger?: Logger,
): LangChainVectorStore => {
  const url = resolveQdrantUrl();
  // 使用 collectionName 直接创建，无 fallback
};

// resolveQdrantUrl() 保持不变，仅返回 URL
export const resolveQdrantUrl = (): string => {
  return readEnv('VITE_QDRANT_URL', 'QDRANT_URL') ?? DEFAULT_QDRANT_URL;
};
```

新增集合名生成工具：

```typescript
export const resolveCollectionName = (
  providerId: string,
  model?: string,
): string => {
  const base = 'ai-interviewer-memory';
  const safeProvider = sanitizeSegment(providerId);
  if (!model?.trim()) return `${base}-${safeProvider}`;
  const slug = slugify(model.trim());
  return `${base}-${safeProvider}-${slug}`;
};

const sanitizeSegment = (input: string): string =>
  input.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').slice(0, 50);

const slugify = (input: string): string =>
  input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
```

### 2. `createEmbeddingProvider.ts`

**当前**：`resolveEmbeddingProvider()` 返回 `{ status, provider }` 或 `{ status, error }`
**改为**：`available` 分支增加 `providerId` 和 `model` 字段

```typescript
type EmbeddingProviderResolution =
  | { status: 'available'; provider: EmbeddingProvider; providerId: string; model: string }
  | { status: 'unavailable'; error: AppError };
```

**所有消费此类型的文件都需更新解构**：
- `memoryRuntime.ts`（搜索路径）
- `memoryWriteRuntime.ts`（写入路径）
- `interviewRuntime.ts`（设置同步）

### 3. `memoryRuntime.ts`

**当前**：`createMemoryRuntimeDeps` 调用 `createVectorStore(provider, logger)`
**改为**：从 resolution 提取 providerId/model，生成集合名后传入

```typescript
export const createMemoryRuntimeDeps = (
  input: MemoryRuntimeInput
): MemoryRuntimeDeps => {
  const collectionName = input.embeddingProviderResolution.status === 'available'
    ? resolveCollectionName(
        input.embeddingProviderResolution.providerId,
        input.embeddingProviderResolution.model,
      )
    : 'ai-interviewer-memory-unconfigured';

  const memoryProvider = input.embeddingProvider
    ? new LangChainMemoryProvider({
        logger: input.logger,
        embeddingProvider: input.embeddingProvider,
        vectorStore: createVectorStore(input.embeddingProvider, collectionName, input.logger),
      })
    : new DefaultMemoryProvider({ logger: input.logger });
  // ...
};
```

### 4. `memoryWriteRuntime.ts`

**当前**：调用 `resolveEmbeddingProvider()` 和 `createMemoryRuntimeDeps()`
**改为**：无需额外改动，`createMemoryRuntimeDeps` 的签名不变，providerId/model 会自动流过

但需确认解构 `EmbeddingProviderResolution` 的代码兼容新类型（`status === 'available'` 分支现在有额外字段）。

### 5. `knowledgeBase.ts`（数据模型）

**当前**：`KnowledgeBaseConfig` 无 `embeddingProviderId`
**改为**：新增可选字段

```typescript
export type KnowledgeBaseConfig = {
  id: string;
  name: string;
  description?: string;
  source: KnowledgeBaseSource;
  searchEnabled: boolean;
  embeddingProviderId?: string;  // 新增
  embeddingModel?: string;       // 新增
  createdAt: number;
  updatedAt: number;
};
```

### 6. `MemoryWriteService.ts`（写入时记录 provider）

**当前**：`writeInterviewSession` 和 `importFile` 不记录 provider
**改为**：写入时将当前 `embeddingProviderId` 存入知识库配置

```typescript
// writeInterviewSession 和 importFile 完成后：
const settings = useSettingsStore.getState();
const currentProvider = settings.selectedProviderByDomain.embedding;
const currentModel = settings.selectedModelByDomain.embedding[currentProvider ?? ''] ?? '';
if (currentProvider) {
  settings.updateKnowledgeBase(input.knowledgeBaseId, {
    embeddingProviderId: currentProvider,
    embeddingModel: currentModel,
  });
}
```

### 7. `interviewRuntime.ts`

**改动 A**：移除 toast 通知（provider 切换的 UI 反馈改由设置页内联提示处理）

**改动 B**：settings sync 中过滤不匹配的知识库

```typescript
// applySettingsToRuntime 中：
const currentProvider = settings.selectedProviderByDomain.embedding;
const currentModel = settings.selectedModelByDomain.embedding[currentProvider ?? ''] ?? '';
const matchedKnowledgeBaseIds = settings.knowledgeBases
  .filter(base => {
    if (!base.searchEnabled) return false;
    // 无 embeddingProviderId 的旧版知识库始终可用（兼容）
    if (!base.embeddingProviderId) return true;
    // provider 不匹配 → 不兼容
    if (base.embeddingProviderId !== currentProvider) return false;
    // 同 provider 但 model 不同 → 也可能维度不同（如 Ollama 不同模型）
    if (base.embeddingModel && base.embeddingModel !== currentModel) return false;
    return true;
  })
  .map(base => base.id);

runtime.service.setMemoryConfig({
  // ...
  knowledgeBaseIds: matchedKnowledgeBaseIds,
});
```

### 8. 设置页 UI 改动

**`EmbeddingProviderSection.tsx`**：provider 切换时，如果不兼容的知识库存在，显示内联提示

**`SettingsKnowledgeBaseSection.tsx`**：
- 每个知识库行增加"嵌入模型"列
- `embeddingProviderId + embeddingModel` 与当前不匹配时，该行显示为禁用状态
- `searchEnabled` 复选框不可操作，显示 tooltip

### 9. i18n 新增键

新增以下 locale keys（`zh-CN` + `en`）：
- `settings.knowledgeBase.embeddingColumn` — "嵌入模型" 列标题
- `settings.knowledgeBase.legacyLabel` — "(旧版)" 标签
- `settings.knowledgeBase.mismatchTooltip` — "此知识库使用 {provider} 创建，请切换回或重新生成"
- `settings.embedding.compatibility.heading` — "知识库兼容性提示"
- `settings.embedding.compatibility.description` — "当前选中 {provider}，但以下知识库使用 {oldProvider} 创建"
- `settings.embedding.compatibility.regenerate` — "使用 {provider} 重新生成"
- `settings.embedding.compatibility.switchBack` — "切回 {provider}"
- `settings.embedding.compatibility.needsReimport` — "需重新导入"

## 不做的事

| 不做 | 原因 |
|------|------|
| 删除旧集合 | 用户数据不能丢 |
| 迁移旧数据 | 不同维度向量无法转换 |
| 显示维度数字 | 用户不需要理解 |
| 自动重建集合 | Qdrant fromExistingCollection 已处理 |
| 全局维度校验 | 集合隔离后维度自动匹配 |
| toast 通知 | 改为设置页内联提示，交互更清晰 |

## 测试策略

1. **`resolveCollectionName` 单元测试**：
   - 不同 providerId 生成不同集合名
   - 不同 model 生成不同集合名
   - 空 model 回退到仅 providerId
   - 特殊字符正确 slugify
   - providerId 安全性验证

2. **`createVectorStore.test.ts`**：
   - 验证 `collectionName` 必填，无 fallback 到旧集合
   - 验证 `resolveQdrantUrl` 保持不变

3. **`memoryRuntime.test.ts`**：
   - 验证 resolution 中的 providerId/model 正确传递到 vector store 集合名

4. **`memoryWriteRuntime` 路径测试**：
   - 验证写入路径使用与搜索路径相同的集合名
   - 验证写入后 `embeddingProviderId` 正确记录到知识库配置

5. **`interviewRuntime` settings sync 测试**：
   - 验证不匹配的知识库被过滤
   - 验证旧版知识库（无 embeddingProviderId）始终可用

6. **设置页 UI 测试**：
   - 验证 provider 切换时不匹配知识库显示为禁用
   - 验证内联提示正确显示
   - 验证"重新生成"和"切回"按钮行为

7. **集成测试**：切换 provider 后搜索仍返回正确结果（各自集合独立）

## 可视化文档

RAG 架构完整可视化见：`docs/architecture/rag/rag-architecture.html`
