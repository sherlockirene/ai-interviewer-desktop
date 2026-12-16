// AUTO-GENERATED FILE - DO NOT EDIT
// Generated from provider manifest.yaml files by scripts/generateProviderRegistry.ts
import type { BuiltinAiProviderManifest } from './types';

/** 可插拔 Provider 的共享声明，和运行时注册表来自同一份 YAML。 */
export const PLUGGABLE_AI_PROVIDER_MANIFEST_LIST = [
  {
    ...{
  "domains": [
    "ai",
    "embedding",
    "stt"
  ],
  "sourceCapabilities": {
    "byok": true,
    "server": false
  },
  "runtimeDefaults": {
    "baseUrl": "https://api.openai.com/v1",
    "model": "",
    "defaultModels": [
      "gpt-4o-mini",
      "gpt-4o",
      "gpt-4.1-mini",
      "gpt-4.1"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "openai-compatible",
    "request": {
      "generationLimit": "total",
      "structuredOutput": "json_schema",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/chat/completions",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "response_format": {
      "supported": true,
      "param": "response_format"
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "bearer",
      "modelResolver": "openai",
      "modelCatalogResolver": "openai"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "OpenAI",
    "byokAdd": {
      "fields": [
        "apiKey",
        "baseUrl"
      ],
      "validateType": "ai",
      "fieldLabels": {
        "apiKey": "OpenAI API Key",
        "baseUrl": "OpenAI Base URL (optional)"
      }
    },
    "errorMessages": {
      "provider_not_configured": "OpenAI key is invalid.",
      "retryable": "OpenAI service is unavailable. Please retry.",
      "fatal": "Unexpected error while validating OpenAI model.",
      "permission_denied": "OpenAI rejected the request."
    }
  }
},
    id: 'openai',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai"
  ],
  "sourceCapabilities": {
    "byok": true,
    "server": false
  },
  "runtimeDefaults": {
    "baseUrl": "https://api.deepseek.com",
    "model": "deepseek-flash",
    "defaultModels": [
      "deepseek-flash",
      "deepseek-v4-pro"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "openai-compatible",
    "reasoning": {
      "enabled": true,
      "deltaField": "reasoning_content",
      "messageField": "reasoning_content"
    },
    "request": {
      "generationLimit": "total",
      "structuredOutput": "json_object",
      "runtimeContextWindowConfigurable": false
    }
  },
  "modelCapabilityDefaults": {
    "reasoning": {
      "scope": "all_models",
      "supported": true,
      "control": "toggle",
      "defaultEnabled": true
    }
  },
  "requestPolicy": {
    "endpoint": "/chat/completions",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "response_format": {
      "supported": true,
      "param": "response_format"
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "bearer",
      "modelResolver": "openai"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "DeepSeek",
    "byokAdd": {
      "fields": [
        "apiKey"
      ],
      "validateType": "ai",
      "fieldLabels": {
        "apiKey": "DeepSeek API Key"
      }
    },
    "errorMessages": {
      "provider_not_configured": "DeepSeek key is invalid.",
      "retryable": "DeepSeek service is unavailable. Please retry.",
      "fatal": "Unexpected error while validating DeepSeek model.",
      "permission_denied": "DeepSeek rejected the request."
    }
  }
},
    id: 'deepseek',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai"
  ],
  "sourceCapabilities": {
    "byok": true,
    "server": false
  },
  "runtimeDefaults": {
    "baseUrl": "https://api.anthropic.com/v1",
    "model": "claude-3-5-sonnet-20240620",
    "defaultModels": [
      "claude-3-5-sonnet-20240620",
      "claude-3-5-haiku-20241022"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "anthropic",
    "request": {
      "generationLimit": "total",
      "structuredOutput": "prompt_only",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/messages",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "response_format": {
      "supported": false
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "anthropic",
      "modelResolver": "openai"
    },
    "validateModel": {
      "supported": false
    }
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "Claude",
    "errorMessages": {
      "provider_not_configured": "Claude key is invalid.",
      "retryable": "Claude service is unavailable. Please retry.",
      "fatal": "Unexpected error while validating Claude model.",
      "permission_denied": "Claude rejected the request."
    }
  }
},
    id: 'claude',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai",
    "embedding"
  ],
  "sourceCapabilities": {
    "byok": true,
    "server": true
  },
  "runtimeDefaults": {
    "baseUrl": "http://localhost:11434",
    "model": "",
    "defaultModels": []
  },
  "capabilityDefaults": {
    "protocolFamily": "ollama",
    "reasoning": {
      "enabled": true,
      "deltaField": "reasoning_content",
      "messageField": "reasoning_content"
    },
    "request": {
      "generationLimit": "total",
      "structuredOutput": "json_schema",
      "runtimeContextWindowConfigurable": true
    }
  },
  "requestPolicy": {
    "endpoint": "/api/chat",
    "byokApiKeyRequired": false,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "serverBinding": {
      "supported": true,
      "snapshotField": "ollamaServerBaseUrl"
    },
    "response_format": {
      "supported": false
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ollama_with_models"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/api/tags",
      "authScheme": "optional-bearer",
      "modelResolver": "ollama",
      "modelCatalogResolver": "ollama",
      "capabilityDiscovery": "provider_adapter"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    }
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "Ollama",
    "byokAdd": {
      "fields": [
        "baseUrl",
        "apiKey"
      ],
      "validateType": "ollama_with_models",
      "fieldLabels": {
        "baseUrl": "Ollama Base URL",
        "apiKey": "Ollama API Key (optional)"
      }
    },
    "errorMessages": {
      "provider_not_configured": "Model not found for this Ollama server.",
      "retryable": "Ollama is unavailable. Please retry.",
      "fatal": "Unexpected error while validating model.",
      "permission_denied": "Ollama rejected the request."
    }
  }
},
    id: 'ollama',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai"
  ],
  "sourceCapabilities": {
    "byok": true,
    "server": false
  },
  "runtimeDefaults": {
    "baseUrl": "https://ark.cn-beijing.volces.com/api/v3",
    "model": "doubao-pro-32k",
    "defaultModels": [
      "doubao-pro-32k",
      "doubao-lite-32k"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "openai-compatible",
    "request": {
      "structuredOutput": "json_object",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/chat/completions",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "response_format": {
      "supported": false
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "bearer",
      "modelResolver": "openai"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "Volcengine",
    "byokAdd": {
      "fields": [
        "apiKey",
        "baseUrl"
      ],
      "validateType": "ai",
      "fieldLabels": {
        "apiKey": "Volcengine API Key",
        "baseUrl": "Volcengine Base URL"
      }
    },
    "errorMessages": {
      "provider_not_configured": "Volcengine key is invalid.",
      "retryable": "Volcengine service is unavailable. Please retry.",
      "fatal": "Unexpected error while validating Volcengine model.",
      "permission_denied": "Volcengine rejected the request."
    }
  }
},
    id: 'volcengine',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai",
    "embedding",
    "tts"
  ],
  "ttsServices": [
    {
      "serviceId": "qwen-tts",
      "displayName": "Alibaba Cloud · Qwen-TTS",
      "sources": [
        "byok",
        "server"
      ],
      "modelIdPattern": "^qwen3-tts-flash(?:-2025-(?:11-27|09-18))?$",
      "defaultVoiceId": "Cherry",
      "voices": [
        {
          "id": "Cherry",
          "label": "芊悦",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/tixcef/cherry.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Serena",
          "label": "苏瑶",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/bxokea/serena.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Ethan",
          "label": "晨煦",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/emaqdp/ethan.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Chelsie",
          "label": "千雪",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/vnpxgw/chelsie.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Momo",
          "label": "茉兔",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/rvzrcx/Momo.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Vivian",
          "label": "十三",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/eetwkj/Vivian.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Moon",
          "label": "月白",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/bcaqju/Moon.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Maia",
          "label": "四月",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/fewawx/Maia.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Kai",
          "label": "凯",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/maiqbf/Kai.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Nofish",
          "label": "不吃鱼",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/xurcmx/Nofish.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Bella",
          "label": "萌宝",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/optibu/Bella.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Jennifer",
          "label": "詹妮弗",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/fejjiv/Jennifer.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Ryan",
          "label": "甜茶",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wsytum/Ryan.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Katerina",
          "label": "卡捷琳娜",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/fschpb/Katerina.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Aiden",
          "label": "艾登",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/hgxtqi/Aiden.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Eldric Sage",
          "label": "沧明子",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/hbvhwj/Eldric+Sage.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Mia",
          "label": "乖小妹",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/gpvlix/Mia.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Mochi",
          "label": "沙小弥",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/zapcpe/Mochi.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Bellona",
          "label": "燕铮莺",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wztwli/Bellona.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Vincent",
          "label": "田叔",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/skfrkq/Vincent.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Bunny",
          "label": "萌小姬",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/aswewm/Bunny.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Neil",
          "label": "阿闻",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/ucmfkt/Neil.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Elias",
          "label": "墨讲师",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/rhbvqx/Elias.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Arthur",
          "label": "徐大爷",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/ynqwyu/Arthur.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Nini",
          "label": "邻家妹妹",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/lppeba/Nini.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Seren",
          "label": "小婉",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/xlksoe/Seren.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Pip",
          "label": "顽屁小孩",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/gqxoub/Pip.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Stella",
          "label": "少女阿月",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/azikxr/Stella.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Bodega",
          "label": "博德加",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/jxnuap/Bodega.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Sonrisa",
          "label": "索尼莎",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/uywoxb/Sonrisa.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Alek",
          "label": "阿列克",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wtklus/Alek.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Dolce",
          "label": "多尔切",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/pirhim/Dolce.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Sohee",
          "label": "素熙",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wwphft/Sohee.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Ono Anna",
          "label": "小野杏",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/mvfbxy/Ono+Anna.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Lenn",
          "label": "莱恩",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/arnzdt/Lenn.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Emilien",
          "label": "埃米尔安",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/qltlde/Emilien.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Andre",
          "label": "安德雷",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/hhfogy/Andre.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Radio Gol",
          "label": "拉迪奥·戈尔",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/vnezxq/Radio+Gol.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Jada",
          "label": "上海-阿珍",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/qjfmmi/Jada.wav",
          "languages": [
            "中文（上海话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Dylan",
          "label": "北京-晓东",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/ultaxm/Dylan.wav",
          "languages": [
            "中文（北京话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Li",
          "label": "南京-老李",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250916/frgdes/Li.wav",
          "languages": [
            "中文（南京话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Marcus",
          "label": "陕西-秦川",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/dwnnrg/Marcus.wav",
          "languages": [
            "中文（陕西话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Roy",
          "label": "闽南-阿杰",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/stsfsz/Roy.wav",
          "languages": [
            "中文（闽南语）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Peter",
          "label": "天津-李彼得",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/twvnsp/Peter.wav",
          "languages": [
            "中文（天津话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Sunny",
          "label": "四川-晴儿",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/jtrktt/Sunny.wav",
          "languages": [
            "中文（四川话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Eric",
          "label": "四川-程川",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/qhbznw/Eric.wav",
          "languages": [
            "中文（四川话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Rocky",
          "label": "粤语-阿强",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/kfxxgp/Rocky.wav",
          "languages": [
            "中文（粤语）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Kiki",
          "label": "粤语-阿清",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/qwinef/KiKi.wav",
          "languages": [
            "中文（粤语）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        }
      ]
    }
  ],
  "sourceCapabilities": {
    "byok": true,
    "server": true
  },
  "runtimeDefaults": {
    "baseUrl": "https://dashscope.aliyuncs.com/api/v1",
    "model": "qwen-flash",
    "defaultModels": [
      "qwen-turbo",
      "qwen-plus",
      "qwen-max",
      "qwen-flash",
      "qwen3.6-flash",
      "qwen3.7-plus",
      "qwen3.7-max"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "custom",
    "reasoning": {
      "enabled": true,
      "deltaField": "reasoning_content",
      "messageField": "reasoning_content"
    },
    "request": {
      "structuredOutput": "json_object",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/services/aigc/text-generation/generation",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "response_format": {
      "supported": true,
      "param": "response_format"
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "bearer",
      "modelResolver": "dashscope",
      "modelCatalogResolver": "dashscope",
      "serverModelCatalogResolver": "embedding-name",
      "queryParamsByDomain": {
        "ai": {
          "capabilities": [
            "TG"
          ]
        },
        "embedding": {
          "capabilities": [
            "TR",
            "ME"
          ]
        },
        "tts": {
          "capabilities": [
            "TTS"
          ]
        }
      },
      "pagination": {
        "pageParam": "page_no",
        "pageSizeParam": "page_size",
        "pageSize": 200,
        "totalPath": "output.total",
        "pageSizePath": "output.page_size"
      }
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "阿里云 DashScope",
    "byokAdd": {
      "fields": [
        "apiKey",
        "baseUrl"
      ],
      "validateType": "ai",
      "fieldLabels": {
        "apiKey": "阿里云 API Key",
        "baseUrl": "阿里云 Base URL"
      }
    },
    "errorMessages": {
      "provider_not_configured": "阿里云 API Key 无效。",
      "retryable": "阿里云服务不可用，请重试。",
      "fatal": "验证阿里云模型时发生未知错误。",
      "permission_denied": "阿里云请求被拒绝。"
    }
  }
},
    id: 'aliyun',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai",
    "tts"
  ],
  "ttsServices": [
    {
      "serviceId": "qwen-tts",
      "displayName": "阿里云 Mock（本地测试）",
      "sources": [
        "server"
      ],
      "modelIdPattern": "^qwen3-tts-flash(?:-2025-(?:11-27|09-18))?$",
      "defaultVoiceId": "Cherry",
      "voices": [
        {
          "id": "Cherry",
          "label": "芊悦",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/tixcef/cherry.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Serena",
          "label": "苏瑶",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/bxokea/serena.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Ethan",
          "label": "晨煦",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/emaqdp/ethan.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Chelsie",
          "label": "千雪",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250211/vnpxgw/chelsie.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Momo",
          "label": "茉兔",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/rvzrcx/Momo.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Vivian",
          "label": "十三",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/eetwkj/Vivian.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Moon",
          "label": "月白",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/bcaqju/Moon.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Maia",
          "label": "四月",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/fewawx/Maia.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Kai",
          "label": "凯",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/maiqbf/Kai.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Nofish",
          "label": "不吃鱼",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/xurcmx/Nofish.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Bella",
          "label": "萌宝",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/optibu/Bella.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Jennifer",
          "label": "詹妮弗",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/fejjiv/Jennifer.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Ryan",
          "label": "甜茶",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wsytum/Ryan.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Katerina",
          "label": "卡捷琳娜",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/fschpb/Katerina.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Aiden",
          "label": "艾登",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/hgxtqi/Aiden.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Eldric Sage",
          "label": "沧明子",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/hbvhwj/Eldric+Sage.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Mia",
          "label": "乖小妹",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/gpvlix/Mia.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Mochi",
          "label": "沙小弥",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/zapcpe/Mochi.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Bellona",
          "label": "燕铮莺",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wztwli/Bellona.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Vincent",
          "label": "田叔",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/skfrkq/Vincent.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Bunny",
          "label": "萌小姬",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/aswewm/Bunny.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Neil",
          "label": "阿闻",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/ucmfkt/Neil.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Elias",
          "label": "墨讲师",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/rhbvqx/Elias.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Arthur",
          "label": "徐大爷",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/ynqwyu/Arthur.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Nini",
          "label": "邻家妹妹",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/lppeba/Nini.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Seren",
          "label": "小婉",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/xlksoe/Seren.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Pip",
          "label": "顽屁小孩",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/gqxoub/Pip.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Stella",
          "label": "少女阿月",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/azikxr/Stella.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Bodega",
          "label": "博德加",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/jxnuap/Bodega.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Sonrisa",
          "label": "索尼莎",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/uywoxb/Sonrisa.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Alek",
          "label": "阿列克",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wtklus/Alek.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Dolce",
          "label": "多尔切",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/pirhim/Dolce.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Sohee",
          "label": "素熙",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/wwphft/Sohee.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Ono Anna",
          "label": "小野杏",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/mvfbxy/Ono+Anna.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Lenn",
          "label": "莱恩",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/arnzdt/Lenn.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Emilien",
          "label": "埃米尔安",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/qltlde/Emilien.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Andre",
          "label": "安德雷",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/hhfogy/Andre.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Radio Gol",
          "label": "拉迪奥·戈尔",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20251120/vnezxq/Radio+Gol.wav",
          "languages": [
            "中文（普通话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Jada",
          "label": "上海-阿珍",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/qjfmmi/Jada.wav",
          "languages": [
            "中文（上海话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27"
          ]
        },
        {
          "id": "Dylan",
          "label": "北京-晓东",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/ultaxm/Dylan.wav",
          "languages": [
            "中文（北京话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Li",
          "label": "南京-老李",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250916/frgdes/Li.wav",
          "languages": [
            "中文（南京话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Marcus",
          "label": "陕西-秦川",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/dwnnrg/Marcus.wav",
          "languages": [
            "中文（陕西话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Roy",
          "label": "闽南-阿杰",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/stsfsz/Roy.wav",
          "languages": [
            "中文（闽南语）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Peter",
          "label": "天津-李彼得",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/twvnsp/Peter.wav",
          "languages": [
            "中文（天津话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Sunny",
          "label": "四川-晴儿",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/jtrktt/Sunny.wav",
          "languages": [
            "中文（四川话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Eric",
          "label": "四川-程川",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/qhbznw/Eric.wav",
          "languages": [
            "中文（四川话）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Rocky",
          "label": "粤语-阿强",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/kfxxgp/Rocky.wav",
          "languages": [
            "中文（粤语）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        },
        {
          "id": "Kiki",
          "label": "粤语-阿清",
          "previewUrl": "https://help-static-aliyun-doc.aliyuncs.com/file-manage-files/zh-CN/20250910/qwinef/KiKi.wav",
          "languages": [
            "中文（粤语）",
            "英语",
            "法语",
            "德语",
            "俄语",
            "意大利语",
            "西班牙语",
            "葡萄牙语",
            "日语",
            "韩语"
          ],
          "models": [
            "qwen3-tts-flash",
            "qwen3-tts-flash-2025-11-27",
            "qwen3-tts-flash-2025-09-18"
          ]
        }
      ]
    }
  ],
  "sourceCapabilities": {
    "byok": false,
    "server": true
  },
  "runtimeDefaults": {
    "baseUrl": "https://dashscope.aliyuncs.com/api/v1",
    "model": "qwen-flash-mock",
    "defaultModels": [
      "qwen-flash-mock",
      "qwen3.5-flash-mock",
      "qwen3.5-plus-mock",
      "qwen3-max-mock"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "custom",
    "reasoning": {
      "enabled": true,
      "deltaField": "reasoning_content",
      "messageField": "reasoning_content"
    },
    "request": {
      "generationLimit": "total",
      "structuredOutput": "json_object",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/services/aigc/text-generation/generation",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "serverBinding": {
      "supported": true,
      "snapshotField": "mockServerBaseUrl"
    },
    "response_format": {
      "supported": true,
      "param": "response_format"
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/compatible-mode/v1/models",
      "authScheme": "bearer",
      "modelResolver": "openai",
      "modelCatalogResolver": "openai"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "阿里云 Mock (本地测试)",
    "byokAdd": {
      "fields": [
        "apiKey"
      ],
      "validateType": "ai",
      "fieldLabels": {
        "apiKey": "Mock API Key"
      }
    }
  }
},
    id: 'aliyun-mock',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai"
  ],
  "sourceCapabilities": {
    "byok": false,
    "server": true
  },
  "runtimeDefaults": {
    "baseUrl": "http://localhost:8788/mock/openai/v1",
    "model": "gpt-mock",
    "defaultModels": [
      "gpt-mock"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "openai-compatible",
    "request": {
      "generationLimit": "total",
      "structuredOutput": "json_schema",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/chat/completions",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "serverBinding": {
      "supported": true,
      "snapshotField": "mockServerBaseUrl"
    },
    "response_format": {
      "supported": true,
      "param": "response_format"
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "bearer",
      "modelResolver": "openai"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "OpenAI Mock（开发环境）"
  }
},
    id: 'openai-mock',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai"
  ],
  "sourceCapabilities": {
    "byok": false,
    "server": true
  },
  "runtimeDefaults": {
    "baseUrl": "http://localhost:8788/mock/volcengine/api/v3",
    "model": "doubao-mock",
    "defaultModels": [
      "doubao-mock"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "openai-compatible",
    "request": {
      "structuredOutput": "json_object",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/chat/completions",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "serverBinding": {
      "supported": true,
      "snapshotField": "mockServerBaseUrl"
    },
    "response_format": {
      "supported": false
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "bearer",
      "modelResolver": "openai"
    },
    "validateModel": {
      "supported": true,
      "strategy": "model_list"
    },
    "modelListRequired": true
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "火山引擎 Mock（开发环境）"
  }
},
    id: 'volcengine-mock',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
  {
    ...{
  "domains": [
    "ai"
  ],
  "sourceCapabilities": {
    "byok": false,
    "server": true
  },
  "runtimeDefaults": {
    "baseUrl": "http://localhost:8788/mock/anthropic/v1",
    "model": "claude-mock",
    "defaultModels": [
      "claude-mock"
    ]
  },
  "capabilityDefaults": {
    "protocolFamily": "anthropic",
    "request": {
      "generationLimit": "total",
      "structuredOutput": "prompt_only",
      "runtimeContextWindowConfigurable": false
    }
  },
  "requestPolicy": {
    "endpoint": "/messages",
    "byokApiKeyRequired": true,
    "stream": {
      "supported": true,
      "param": "stream"
    },
    "serverBinding": {
      "supported": true,
      "snapshotField": "mockServerBaseUrl"
    },
    "response_format": {
      "supported": false
    }
  },
  "validationAdapter": {
    "validate": {
      "type": "ai"
    },
    "listModels": {
      "supported": true,
      "endpoint": "/models",
      "authScheme": "anthropic",
      "modelResolver": "openai"
    },
    "validateModel": {
      "supported": false
    }
  },
  "fallbackPolicy": {
    "retryable": true,
    "retryAfterHeader": "Retry-After",
    "fallbackToDefault": false
  },
  "ui": {
    "displayName": "Claude Mock（开发环境）"
  }
},
    id: 'claude-mock',
    errorMapper: {
      401: 'provider_not_configured',
      403: 'permission_denied',
      429: 'retryable',
      default: () => 'retryable',
    },
  },
] as unknown as readonly BuiltinAiProviderManifest[];
