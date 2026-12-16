// scripts/manifestSchema.ts
import { z } from 'zod';

/** 中文：TTS 设置声明只接受可序列化的服务/模型/音色元数据。 */
const TtsServiceManifestSchema = z.object({
  /** 中文：Provider 下具体可执行的 TTS Service 标识。 */
  serviceId: z.string().min(1),
  /** 中文：设置卡片展示名称。 */
  displayName: z.string().min(1),
  /** 中文：该 Service 明确支持的请求来源。 */
  sources: z.array(z.enum(['byok', 'server', 'local'])).min(1),
  /** 中文：可跨进程传递的模型 ID 正则表达式文本。 */
  modelIdPattern: z
    .string()
    .min(1)
    .refine(value => {
      try {
        new RegExp(value);
        return true;
      } catch {
        return false;
      }
    }, 'must be a valid regular expression'),
  /** 中文：Service 只有一个可执行模型时固定其 ID。 */
  fixedModel: z.string().min(1).optional(),
  /** 中文：设置页默认音色 ID。 */
  defaultVoiceId: z.string().min(1),
  /** 中文：可选音色的稳定 ID、展示名称和试听语言提示。 */
  voices: z
    .array(
      z.object({
        /** 中文：传给 Service Adapter 的稳定音色 ID。 */
        id: z.string().min(1),
        /** 中文：设置页显示的可读音色名称。 */
        label: z.string().min(1),
        /** 中文：试听样本使用的语言提示。 */
        previewLanguage: z.enum(['zh', 'en']).optional(),
        /** 中文：官方公开样音地址，仅允许 HTTPS。 */
        previewUrl: z.string().url().startsWith('https://').optional(),
        /** 中文：官方声明的音色支持语种。 */
        languages: z.array(z.string().min(1)).optional(),
        /** 中文：仅适用于这些型号，省略时适用于整个服务。 */
        models: z.array(z.string().min(1)).min(1).optional(),
      })
    )
    .min(1),
});

export const ManifestSchema = z.object({
  domains: z.array(z.enum(['ai', 'embedding', 'stt', 'ocr', 'tts'])),

  /** 中文：本 Provider 可供 TTS 设置和路由使用的序列化 Service 声明。 */
  ttsServices: z.array(TtsServiceManifestSchema).optional(),

  sourceCapabilities: z.object({
    byok: z.boolean(),
    server: z.boolean(),
  }),

  runtimeDefaults: z.object({
    baseUrl: z.string().url(),
    model: z.string(),
    defaultModels: z.array(z.string()).optional(),
  }),

  capabilityDefaults: z
    .object({
      protocolFamily: z.enum([
        'openai-compatible',
        'ollama',
        'anthropic',
        'custom',
      ]),
      reasoning: z
        .object({
          enabled: z.boolean(),
          deltaField: z.string().optional(),
          messageField: z.string().optional(),
        })
        .optional(),
      request: z
        .object({
          generationLimit: z
            .enum(['total', 'separate', 'answer', 'unknown'])
            .optional(),
          structuredOutput: z
            .enum(['json_schema', 'json_object', 'prompt_only'])
            .optional(),
          runtimeContextWindowConfigurable: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),

  modelCapabilityDefaults: z
    .object({
      reasoning: z
        .object({
          scope: z.enum(['all_models', 'default_models']),
          supported: z.boolean(),
          control: z.enum(['toggle', 'fixed_on', 'fixed_off']).optional(),
          defaultEnabled: z.boolean().optional(),
          efforts: z.array(z.enum(['low', 'medium', 'high'])).optional(),
          maxBudgetTokens: z.number().int().positive().optional(),
        })
        .optional(),
    })
    .optional(),

  requestPolicy: z.object({
    endpoint: z.string(),
    byokApiKeyRequired: z.boolean(),
    stream: z.object({
      supported: z.boolean(),
      param: z.string().optional(),
    }),
    serverBinding: z
      .object({
        supported: z.boolean(),
        snapshotField: z.string(),
      })
      .optional(),
    response_format: z
      .object({
        supported: z.boolean(),
        param: z.string().optional(),
      })
      .optional(),
  }),

  validationAdapter: z.object({
    validate: z.object({
      type: z.enum(['ai', 'ollama_with_models', 'stt']),
    }),
    listModels: z
      .object({
        supported: z.boolean(),
        endpoint: z.string().optional(),
        authScheme: z
          .enum(['bearer', 'optional-bearer', 'anthropic'])
          .optional(),
        modelResolver: z.enum(['openai', 'ollama', 'dashscope']).optional(),
        modelCatalogResolver: z
          .enum(['openai', 'ollama', 'dashscope', 'embedding-name'])
          .optional(),
        serverModelCatalogResolver: z
          .enum(['openai', 'ollama', 'dashscope', 'embedding-name'])
          .optional(),
        /** 中文：模型列表请求需要携带的固定查询参数。 */
        queryParams: z.record(z.string(), z.array(z.string())).optional(),
        queryParamsByDomain: z
          .object({
            ai: z.record(z.string(), z.array(z.string())).optional(),
            embedding: z.record(z.string(), z.array(z.string())).optional(),
            tts: z.record(z.string(), z.array(z.string())).optional(),
          })
          .strict()
          .optional(),
        /** 中文：分页模型目录的请求参数与响应总量字段路径。 */
        pagination: z
          .object({
            pageParam: z.string().min(1),
            pageSizeParam: z.string().min(1),
            pageSize: z.number().int().positive(),
            totalPath: z.string().min(1),
            pageSizePath: z.string().min(1).optional(),
          })
          .optional(),
        capabilityDiscovery: z.enum(['provider_adapter']).optional(),
      })
      .optional(),
    validateModel: z
      .object({
        supported: z.boolean(),
        strategy: z.enum(['model_list']).optional(),
      })
      .optional(),
    modelListRequired: z.boolean().optional(),
  }),

  errorMapper: z.object({
    401: z.string(),
    403: z.string(),
    429: z.string(),
    default: z.union([z.string(), z.function()]),
  }),

  fallbackPolicy: z
    .object({
      retryable: z.boolean(),
      retryAfterHeader: z.string().optional(),
      fallbackToDefault: z.boolean(),
    })
    .optional(),

  ui: z.object({
    displayName: z.string(),
    byokAdd: z
      .object({
        fields: z.array(z.enum(['apiKey', 'baseUrl', 'secretId', 'secretKey'])),
        validateType: z.enum(['ai', 'ollama_with_models', 'stt']),
        bindingPrefix: z.string().optional(),
        fieldLabels: z.record(z.string(), z.string()).optional(),
        fieldBindings: z
          .array(
            z.object({
              field: z.enum(['apiKey', 'baseUrl', 'secretId', 'secretKey']),
              bindingKey: z.string(),
              handlerToken: z.string(),
            })
          )
          .optional(),
      })
      .optional(),
    errorMessages: z.record(z.string(), z.string()).optional(),
  }),
});

export type ProviderManifest = z.infer<typeof ManifestSchema>;
