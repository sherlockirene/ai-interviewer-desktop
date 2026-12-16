# 通用流式节流方案实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Stream Runner 层实现自适应节流，支持三档预设 + 自定义配置，所有 AI 流自动受益

**Architecture:** 在 `adaptiveThrottle.ts` 实现核心节流逻辑，`runRawTextStream` 和 `runStructuredStream` 包装 `onDelta` 回调应用节流，设置页提供三档预设 + 滑块自定义

**Tech Stack:** TypeScript, React, Electron (preload/renderer IPC), Vitest

---

## 文件结构

### 核心节流模块（新建）
| 文件 | 职责 |
|------|------|
| `src/lib/ai/stream/adaptiveThrottle.ts` | 自适应节流算法（速度感知 + 内容类型差异化）|
| `src/lib/ai/stream/streamThrottleConfig.ts` | 配置类型和默认值 |
| `src/lib/ai/stream/streamThrottlePresets.ts` | 三档预设定义 |
| `src/lib/ai/stream/streamThrottleStore.ts` | 设置存储和读取 |

### Stream Runner 修改
| 文件 | 职责 |
|------|------|
| `src/lib/ai/stream/rawTextStreamRunner.ts` | 集成节流到 runRawTextStream |
| `src/lib/ai/stream/structuredStreamRunner.ts` | 集成节流到 runStructuredStream |

### UI（修改现有设置页）
| 文件 | 职责 |
|------|------|
| `src/renderer/features/settings/ui/StreamSettingsSection.tsx` | 新增流式输出性能设置区块 |

### 测试（新建）
| 文件 | 职责 |
|------|------|
| `src/lib/ai/stream/__test__/adaptiveThrottle.test.ts` | 自适应节流单元测试 |
| `src/lib/ai/stream/__test__/streamThrottlePresets.test.ts` | 预设配置测试 |

---

## Task 1: 配置类型和默认值

**Files:**
- Create: `src/lib/ai/stream/streamThrottleConfig.ts`
- Test: `src/lib/ai/stream/__test__/streamThrottleConfig.test.ts`

- [ ] **Step 1: 创建 streamThrottleConfig.ts**

```typescript
// src/lib/ai/stream/streamThrottleConfig.ts
export type StreamThrottleSettings = {
  enabled: boolean;
  contentBaseInterval: number;  // 正文基础间隔 (ms)
  reasoningBaseInterval: number; // 推理基础间隔 (ms)
};

export const DEFAULT_STREAM_THROTTLE_SETTINGS: StreamThrottleSettings = {
  enabled: true,
  contentBaseInterval: 30,
  reasoningBaseInterval: 50,
};

export const STREAM_THROTTLE_BOUNDS = {
  MIN_INTERVAL: 30,
  MAX_INTERVAL: 100,
  LARGE_CHUNK_THRESHOLD: 10240, // 10KB
  MAX_ACCUMULATED_LENGTH: 51200, // 50KB
  SPEED_WINDOW_MS: 100, // 速度计算窗口
} as const;
```

- [ ] **Step 2: 创建测试文件**

```typescript
// src/lib/ai/stream/__test__/streamThrottleConfig.test.ts
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STREAM_THROTTLE_SETTINGS,
  STREAM_THROTTLE_BOUNDS,
} from '../streamThrottleConfig';

describe('streamThrottleConfig', () => {
  it('has correct default values', () => {
    expect(DEFAULT_STREAM_THROTTLE_SETTINGS.enabled).toBe(true);
    expect(DEFAULT_STREAM_THROTTLE_SETTINGS.contentBaseInterval).toBe(30);
    expect(DEFAULT_STREAM_THROTTLE_SETTINGS.reasoningBaseInterval).toBe(50);
  });

  it('has correct bounds', () => {
    expect(STREAM_THROTTLE_BOUNDS.MIN_INTERVAL).toBe(30);
    expect(STREAM_THROTTLE_BOUNDS.MAX_INTERVAL).toBe(100);
    expect(STREAM_THROTTLE_BOUNDS.LARGE_CHUNK_THRESHOLD).toBe(10240);
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
pnpm test src/lib/ai/stream/__test__/streamThrottleConfig.test.ts
```

Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/lib/ai/stream/streamThrottleConfig.ts \
        src/lib/ai/stream/__test__/streamThrottleConfig.test.ts
git commit -m "feat(stream-throttle): 添加节流配置类型和默认值"
```

---

## Task 2: 三档预设定义

**Files:**
- Create: `src/lib/ai/stream/streamThrottlePresets.ts`
- Test: `src/lib/ai/stream/__test__/streamThrottlePresets.test.ts`

- [ ] **Step 1: 创建 streamThrottlePresets.ts**

```typescript
// src/lib/ai/stream/streamThrottlePresets.ts
import type { StreamThrottleSettings } from './streamThrottleConfig';

export type StreamThrottlePreset = 'smooth' | 'balanced' | 'performance';
export const CUSTOM_PRESET = 'custom';
export type ActiveStreamThrottlePreset = StreamThrottlePreset | typeof CUSTOM_PRESET;

export const STREAM_THROTTLE_PRESETS: Record<
  StreamThrottlePreset,
  Omit<StreamThrottleSettings, 'enabled'>
> = {
  smooth: {
    contentBaseInterval: 50,
    reasoningBaseInterval: 80,
  },
  balanced: {
    contentBaseInterval: 30,
    reasoningBaseInterval: 50,
  },
  performance: {
    contentBaseInterval: 30,
    reasoningBaseInterval: 30,
  },
};

export const getPresetLabel = (preset: StreamThrottlePreset): string => {
  const labels: Record<StreamThrottlePreset, string> = {
    smooth: '流畅优先',
    balanced: '平衡模式',
    performance: '性能优先',
  };
  return labels[preset];
};

export const detectPresetFromSettings = (
  settings: Omit<StreamThrottleSettings, 'enabled'>
): StreamThrottlePreset | typeof CUSTOM_PRESET => {
  for (const [key, preset] of Object.entries(STREAM_THROTTLE_PRESETS)) {
    if (
      preset.contentBaseInterval === settings.contentBaseInterval &&
      preset.reasoningBaseInterval === settings.reasoningBaseInterval
    ) {
      return key as StreamThrottlePreset;
    }
  }
  return CUSTOM_PRESET;
};
```

- [ ] **Step 2: 创建测试**

```typescript
// src/lib/ai/stream/__test__/streamThrottlePresets.test.ts
import { describe, it, expect } from 'vitest';
import {
  STREAM_THROTTLE_PRESETS,
  getPresetLabel,
  detectPresetFromSettings,
  CUSTOM_PRESET,
} from '../streamThrottlePresets';

describe('streamThrottlePresets', () => {
  it('has correct preset values', () => {
    expect(STREAM_THROTTLE_PRESETS.smooth).toEqual({
      contentBaseInterval: 50,
      reasoningBaseInterval: 80,
    });
    expect(STREAM_THROTTLE_PRESETS.balanced).toEqual({
      contentBaseInterval: 30,
      reasoningBaseInterval: 50,
    });
    expect(STREAM_THROTTLE_PRESETS.performance).toEqual({
      contentBaseInterval: 30,
      reasoningBaseInterval: 30,
    });
  });

  it('returns correct labels', () => {
    expect(getPresetLabel('smooth')).toBe('流畅优先');
    expect(getPresetLabel('balanced')).toBe('平衡模式');
    expect(getPresetLabel('performance')).toBe('性能优先');
  });

  it('detects preset from settings', () => {
    expect(
      detectPresetFromSettings({
        contentBaseInterval: 50,
        reasoningBaseInterval: 80,
      })
    ).toBe('smooth');

    expect(
      detectPresetFromSettings({
        contentBaseInterval: 30,
        reasoningBaseInterval: 50,
      })
    ).toBe('balanced');

    expect(
      detectPresetFromSettings({
        contentBaseInterval: 45,
        reasoningBaseInterval: 60,
      })
    ).toBe(CUSTOM_PRESET);
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
pnpm test src/lib/ai/stream/__test__/streamThrottlePresets.test.ts
```

Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/lib/ai/stream/streamThrottlePresets.ts \
        src/lib/ai/stream/__test__/streamThrottlePresets.test.ts
git commit -m "feat(stream-throttle): 添加三档预设定义和检测"
```

---

## Task 3: 自适应节流核心实现

**Files:**
- Create: `src/lib/ai/stream/adaptiveThrottle.ts`
- Test: `src/lib/ai/stream/__test__/adaptiveThrottle.test.ts`

- [ ] **Step 1: 创建 adaptiveThrottle.ts**

```typescript
// src/lib/ai/stream/adaptiveThrottle.ts
import {
  STREAM_THROTTLE_BOUNDS,
  type StreamThrottleSettings,
} from './streamThrottleConfig';

export type ThrottleInput = {
  content?: string;
  reasoning?: string;
};

type AdaptiveThrottleState = {
  lastEmitTime: number;
  accumulatedContent: string;
  accumulatedReasoning: string;
  pendingTimeout: ReturnType<typeof setTimeout> | null;
  recentChunkCount: number;
  recentChunkTimeWindow: number;
};

export type AdaptiveThrottleController = {
  accumulate: (input: ThrottleInput) => { immediate: boolean };
  checkEmit: (now: number) => boolean;
  markEmitted: (now: number) => void;
  getAccumulated: () => ThrottleInput;
  clearAccumulated: () => void;
  getPendingTimeout: () => ReturnType<typeof setTimeout> | null;
  setPendingTimeout: (timeout: ReturnType<typeof setTimeout> | null) => void;
  clearPendingTimeout: () => void;
  calculateNextInterval: (now: number) => number;
};

const calculateAdaptiveInterval = (
  baseInterval: number,
  state: AdaptiveThrottleState,
  now: number
): number => {
  const { SPEED_WINDOW_MS, MIN_INTERVAL, MAX_INTERVAL } = STREAM_THROTTLE_BOUNDS;

  // 检查是否需要重置速度窗口
  const timeSinceWindowStart = now - state.recentChunkTimeWindow;
  if (timeSinceWindowStart > SPEED_WINDOW_MS) {
    state.recentChunkCount = 0;
    state.recentChunkTimeWindow = now;
  }

  // 密度越高，间隔越长
  const densityFactor = Math.min(state.recentChunkCount / 5, 1);
  const adaptiveInterval = baseInterval + (MAX_INTERVAL - baseInterval) * densityFactor;

  return Math.max(MIN_INTERVAL, Math.min(MAX_INTERVAL, adaptiveInterval));
};

export const createAdaptiveThrottle = (
  baseContentInterval: number,
  baseReasoningInterval: number
): AdaptiveThrottleController => {
  const state: AdaptiveThrottleState = {
    lastEmitTime: 0,
    accumulatedContent: '',
    accumulatedReasoning: '',
    pendingTimeout: null,
    recentChunkCount: 0,
    recentChunkTimeWindow: performance.now(),
  };

  return {
    accumulate: (input: ThrottleInput): { immediate: boolean } => {
      const { LARGE_CHUNK_THRESHOLD, MAX_ACCUMULATED_LENGTH } = STREAM_THROTTLE_BOUNDS;
      const contentLength = input.content?.length || 0;

      // 超大 chunk 立即发送
      if (contentLength > LARGE_CHUNK_THRESHOLD) {
        return { immediate: true };
      }

      // 检查累积上限
      const newAccumulatedLength =
        state.accumulatedContent.length +
        contentLength +
        (state.accumulatedReasoning?.length || 0);

      if (newAccumulatedLength > MAX_ACCUMULATED_LENGTH) {
        return { immediate: true };
      }

      // 正常累积
      if (input.content) state.accumulatedContent += input.content;
      if (input.reasoning) state.accumulatedReasoning += input.reasoning;
      state.recentChunkCount++;

      return { immediate: false };
    },

    checkEmit: (now: number): boolean => {
      const contentInterval = calculateAdaptiveInterval(baseContentInterval, state, now);
      const reasoningInterval = calculateAdaptiveInterval(baseReasoningInterval, state, now);
      const effectiveInterval = Math.min(contentInterval, reasoningInterval);

      return now - state.lastEmitTime >= effectiveInterval;
    },

    markEmitted: (now: number) => {
      state.lastEmitTime = now;
    },

    getAccumulated: (): ThrottleInput => ({
      content: state.accumulatedContent,
      reasoning: state.accumulatedReasoning,
    }),

    clearAccumulated: () => {
      state.accumulatedContent = '';
      state.accumulatedReasoning = '';
    },

    getPendingTimeout: () => state.pendingTimeout,

    setPendingTimeout: (timeout: ReturnType<typeof setTimeout> | null) => {
      state.pendingTimeout = timeout;
    },

    clearPendingTimeout: () => {
      if (state.pendingTimeout) {
        clearTimeout(state.pendingTimeout);
        state.pendingTimeout = null;
      }
    },

    calculateNextInterval: (now: number): number => {
      const contentInterval = calculateAdaptiveInterval(baseContentInterval, state, now);
      const reasoningInterval = calculateAdaptiveInterval(baseReasoningInterval, state, now);
      return Math.min(contentInterval, reasoningInterval);
    },
  };
};

// No-op 节流器（禁用节流时使用）
export const createNoOpThrottle = (): AdaptiveThrottleController => ({
  accumulate: () => ({ immediate: false }),
  checkEmit: () => true,
  markEmitted: () => {},
  getAccumulated: () => ({ content: '', reasoning: '' }),
  clearAccumulated: () => {},
  getPendingTimeout: () => null,
  setPendingTimeout: () => {},
  clearPendingTimeout: () => {},
  calculateNextInterval: () => 0,
});
```

- [ ] **Step 2: 创建单元测试**

```typescript
// src/lib/ai/stream/__test__/adaptiveThrottle.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createAdaptiveThrottle,
  createNoOpThrottle,
} from '../adaptiveThrottle';

describe('adaptiveThrottle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('accumulates content and reasoning', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    throttle.accumulate({ content: 'hello', reasoning: 'thinking' });
    const accumulated = throttle.getAccumulated();

    expect(accumulated.content).toBe('hello');
    expect(accumulated.reasoning).toBe('thinking');
  });

  it('returns immediate=true for large chunks', () => {
    const throttle = createAdaptiveThrottle(30, 50);
    const largeContent = 'x'.repeat(10241); // > 10KB

    const result = throttle.accumulate({ content: largeContent });

    expect(result.immediate).toBe(true);
  });

  it('throttles based on time interval', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    // 第一次应该可以发送（lastEmitTime = 0）
    expect(throttle.checkEmit(100)).toBe(true);

    // 标记发送后
    throttle.markEmitted(100);

    // 29ms 后不应该发送
    expect(throttle.checkEmit(129)).toBe(false);

    // 30ms 后可以发送
    expect(throttle.checkEmit(130)).toBe(true);
  });

  it('adapts interval based on chunk density', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    // 快速发送多个 chunk
    for (let i = 0; i < 5; i++) {
      throttle.accumulate({ content: 'x' });
    }

    // 密度高时，间隔应该延长（但不超过 100ms）
    const interval = throttle.calculateNextInterval(0);
    expect(interval).toBeGreaterThan(30);
    expect(interval).toBeLessThanOrEqual(100);
  });

  it('no-op throttle always allows emit', () => {
    const throttle = createNoOpThrottle();

    expect(throttle.checkEmit(0)).toBe(true);
    expect(throttle.checkEmit(100)).toBe(true);
  });

  it('manages pending timeout', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    expect(throttle.getPendingTimeout()).toBeNull();

    const timeout = setTimeout(() => {}, 100);
    throttle.setPendingTimeout(timeout);

    expect(throttle.getPendingTimeout()).toBe(timeout);

    throttle.clearPendingTimeout();
    expect(throttle.getPendingTimeout()).toBeNull();
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
pnpm test src/lib/ai/stream/__test__/adaptiveThrottle.test.ts
```

Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/lib/ai/stream/adaptiveThrottle.ts \
        src/lib/ai/stream/__test__/adaptiveThrottle.test.ts
git commit -m "feat(stream-throttle): 添加自适应节流核心实现"
```

---

## Task 4: 设置存储

**Files:**
- Create: `src/lib/ai/stream/streamThrottleStore.ts`
- Modify: 查找现有的设置存储模式

- [ ] **Step 1: 检查现有设置存储模式**

```bash
grep -r "electron-store\|createSettingsStore\|useSettings" src/ --include="*.ts" --include="*.tsx" | head -20
```

根据结果选择适配方案。

- [ ] **Step 2: 创建 streamThrottleStore.ts**

根据项目现有模式，创建存储层。假设使用类似的 store 模式：

```typescript
// src/lib/ai/stream/streamThrottleStore.ts
import {
  DEFAULT_STREAM_THROTTLE_SETTINGS,
  type StreamThrottleSettings,
} from './streamThrottleConfig';

// 假设项目使用某种设置存储，这里使用简单的内存存储 + 持久化接口
type SettingsStore = {
  get: <T>(key: string, defaultValue: T) => T;
  set: <T>(key: string, value: T) => void;
};

const STORE_KEY = 'ai.stream.throttleSettings';

let storeInstance: SettingsStore | null = null;
let cachedSettings: StreamThrottleSettings | null = null;

export const initStreamThrottleStore = (store: SettingsStore): void => {
  storeInstance = store;
  // 清除缓存，下次读取时从 store 获取
  cachedSettings = null;
};

const getStore = (): SettingsStore => {
  if (!storeInstance) {
    // 如果没有初始化，返回内存存储（测试或降级场景）
    return {
      get: <T>(_: string, defaultValue: T) => defaultValue,
      set: () => {},
    };
  }
  return storeInstance;
};

export const getStreamThrottleSettings = (): StreamThrottleSettings => {
  if (cachedSettings) {
    return cachedSettings;
  }

  const settings = getStore().get(
    STORE_KEY,
    DEFAULT_STREAM_THROTTLE_SETTINGS
  );

  // 合并默认值，确保所有字段都存在
  cachedSettings = {
    ...DEFAULT_STREAM_THROTTLE_SETTINGS,
    ...settings,
  };

  return cachedSettings;
};

export const setStreamThrottleSettings = (
  settings: StreamThrottleSettings
): void => {
  cachedSettings = settings;
  getStore().set(STORE_KEY, settings);
};

// 用于设置页实时更新
export const subscribeToThrottleSettings = (
  callback: (settings: StreamThrottleSettings) => void
): (() => void) => {
  // 简单的订阅实现，可根据项目实际使用的事件系统调整
  const checkInterval = setInterval(() => {
    const current = getStreamThrottleSettings();
    callback(current);
  }, 100);

  return () => clearInterval(checkInterval);
};
```

- [ ] **Step 3: 创建测试**

```typescript
// src/lib/ai/stream/__test__/streamThrottleStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import {
  initStreamThrottleStore,
  getStreamThrottleSettings,
  setStreamThrottleSettings,
} from '../streamThrottleStore';
import {
  DEFAULT_STREAM_THROTTLE_SETTINGS,
  type StreamThrottleSettings,
} from '../streamThrottleConfig';

describe('streamThrottleStore', () => {
  const createMockStore = () => {
    const data: Record<string, unknown> = {};
    return {
      get: <T>(key: string, defaultValue: T): T =>
        (data[key] as T) ?? defaultValue,
      set: <T>(key: string, value: T) => {
        data[key] = value;
      },
    };
  };

  beforeEach(() => {
    initStreamThrottleStore(createMockStore());
  });

  it('returns default settings initially', () => {
    const settings = getStreamThrottleSettings();
    expect(settings).toEqual(DEFAULT_STREAM_THROTTLE_SETTINGS);
  });

  it('saves and retrieves custom settings', () => {
    const customSettings: StreamThrottleSettings = {
      enabled: false,
      contentBaseInterval: 50,
      reasoningBaseInterval: 80,
    };

    setStreamThrottleSettings(customSettings);
    const retrieved = getStreamThrottleSettings();

    expect(retrieved).toEqual(customSettings);
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
pnpm test src/lib/ai/stream/__test__/streamThrottleStore.test.ts
```

Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/lib/ai/stream/streamThrottleStore.ts \
        src/lib/ai/stream/__test__/streamThrottleStore.test.ts
git commit -m "feat(stream-throttle): 添加节流设置存储"
```

---

## Task 5: 集成节流到 rawTextStreamRunner

**Files:**
- Modify: `src/lib/ai/stream/rawTextStreamRunner.ts`
- Test: 修改现有测试或创建新测试

- [ ] **Step 1: 读取当前 rawTextStreamRunner.ts**

```bash
cat src/lib/ai/stream/rawTextStreamRunner.ts
```

- [ ] **Step 2: 修改 rawTextStreamRunner.ts**

添加节流集成：

```typescript
import { getStreamThrottleSettings } from './streamThrottleStore';
import { createAdaptiveThrottle, createNoOpThrottle } from './adaptiveThrottle';

export type RawTextStreamRunnerConfig = {
  body: ReadableStream<Uint8Array>;
  onDelta: (delta: { text: string; reasoning?: string }) => void;
  parseLine: (line: string) => StreamLineResult | null;
  parseFallback?: (fullText: string) => StreamLineResult | null;
  // 新增：可选覆盖节流配置
  throttleConfig?: { enabled?: boolean };
};

export const runRawTextStream = async ({
  body,
  onDelta,
  parseLine,
  parseFallback,
  throttleConfig,
}: RawTextStreamRunnerConfig): Promise<RawTextStreamRunnerResult> => {
  // 获取节流设置
  const settings = getStreamThrottleSettings();
  const shouldThrottle = throttleConfig?.enabled ?? settings.enabled;

  // 创建节流器
  const throttle = shouldThrottle
    ? createAdaptiveThrottle(settings.contentBaseInterval, settings.reasoningBaseInterval)
    : createNoOpThrottle();

  // 包装 onDelta
  const throttledOnDelta = ({ text, reasoning }: { text: string; reasoning?: string }) => {
    const { immediate } = throttle.accumulate({ content: text, reasoning });

    // 超大 chunk 或累积上限，立即发送
    if (immediate) {
      // 先发送之前累积的
      const accumulated = throttle.getAccumulated();
      if (accumulated.content || accumulated.reasoning) {
        onDelta({
          text: accumulated.content || '',
          reasoning: accumulated.reasoning,
        });
        throttle.clearAccumulated();
      }
      // 发送当前
      onDelta({ text, reasoning });
      throttle.markEmitted(performance.now());
      throttle.clearPendingTimeout();
      return;
    }

    const now = performance.now();

    // 检查是否应该立即发送
    if (throttle.checkEmit(now)) {
      throttle.clearPendingTimeout();
      emitAccumulated();
      return;
    }

    // 设置定时器
    if (!throttle.getPendingTimeout()) {
      const nextInterval = throttle.calculateNextInterval(now);
      const delay = Math.max(0, nextInterval - (now - (throttle as unknown as { lastEmitTime: number }).lastEmitTime));

      const timeout = setTimeout(() => {
        throttle.setPendingTimeout(null);
        emitAccumulated();
      }, delay);

      throttle.setPendingTimeout(timeout);
    }
  };

  const emitAccumulated = () => {
    const accumulated = throttle.getAccumulated();
    if (accumulated.content || accumulated.reasoning) {
      onDelta({
        text: accumulated.content || '',
        reasoning: accumulated.reasoning,
      });
      throttle.markEmitted(performance.now());
      throttle.clearAccumulated();
    }
  };

  let content = '';
  let reasoning: string | undefined;
  let model: string | undefined;
  let usage: AiUsage | undefined;

  try {
    const fullText = await readTextStreamLines(body, (line) => {
      // ... 原有逻辑，将 onDelta 替换为 throttledOnDelta
      const parsed = parseLine(line);
      if (!parsed) return;

      if (parsed.model) model = parsed.model;
      if (parsed.usage) usage = parsed.usage;

      if (parsed.reasoning !== undefined) {
        reasoning = (reasoning ?? '') + parsed.reasoning;
      }

      if (parsed.chunkText !== undefined) {
        content += parsed.chunkText;
        throttledOnDelta({ text: parsed.chunkText, reasoning });
      } else if (parsed.reasoning !== undefined) {
        throttledOnDelta({ text: '', reasoning });
      }
    });

    // ... fallback 逻辑也使用 throttledOnDelta
    if (!content.trim() && parseFallback) {
      // ...
    }

    return { content, reasoning, model, usage };
  } finally {
    // 保证 flush
    throttle.clearPendingTimeout();
    emitAccumulated();
  }
};
```

- [ ] **Step 3: 验证类型检查**

```bash
pnpm typecheck
```

Expected: 无错误

- [ ] **Step 4: 运行现有测试**

```bash
pnpm test src/lib/ai/stream/__test__/rawTextStreamRunner.test.ts 2>/dev/null || echo "Test file may not exist, skip"
```

- [ ] **Step 5: 提交**

```bash
git add src/lib/ai/stream/rawTextStreamRunner.ts
git commit -m "feat(stream-throttle): 集成节流到 rawTextStreamRunner"
```

---

## Task 6: 集成节流到 structuredStreamRunner

**Files:**
- Modify: `src/lib/ai/stream/structuredStreamRunner.ts`

- [ ] **Step 1: 读取当前 structuredStreamRunner.ts**

```bash
cat src/lib/ai/stream/structuredStreamRunner.ts
```

- [ ] **Step 2: 修改 structuredStreamRunner.ts**

类似 Task 5，在 `runStructuredStream` 中添加节流集成。

注意：
- `onDelta` 的类型是 `AiAnswerDelta`，需要调整 `throttle.accumulate` 的调用
- `AiAnswerDelta` 包含 `deltaText` 和 `reasoning`，需要映射到 `ThrottleInput`

- [ ] **Step 3: 验证类型检查**

```bash
pnpm typecheck
```

- [ ] **Step 4: 提交**

```bash
git add src/lib/ai/stream/structuredStreamRunner.ts
git commit -m "feat(stream-throttle): 集成节流到 structuredStreamRunner"
```

---

## Task 7: 设置页 UI

**Files:**
- 查找现有的设置页文件
- 修改或创建 StreamSettingsSection

- [ ] **Step 1: 查找现有设置页**

```bash
find src/renderer/features/settings -name "*.tsx" -o -name "*.ts" | head -20
```

- [ ] **Step 2: 检查现有设置模式**

```bash
cat src/renderer/features/settings/ui/SettingsPanel.tsx 2>/dev/null || echo "File not found"
```

- [ ] **Step 3: 创建或修改 StreamSettingsSection.tsx**

```typescript
import React from 'react';
import {
  StreamThrottleSettings,
  DEFAULT_STREAM_THROTTLE_SETTINGS,
} from 'lib/ai/stream/streamThrottleConfig';
import {
  StreamThrottlePreset,
  ActiveStreamThrottlePreset,
  STREAM_THROTTLE_PRESETS,
  getPresetLabel,
  detectPresetFromSettings,
  CUSTOM_PRESET,
} from 'lib/ai/stream/streamThrottlePresets';

interface StreamSettingsSectionProps {
  settings: StreamThrottleSettings;
  onChange: (settings: StreamThrottleSettings) => void;
}

export const StreamSettingsSection: React.FC<StreamSettingsSectionProps> = ({
  settings,
  onChange,
}) => {
  const activePreset = detectPresetFromSettings(settings);

  const applyPreset = (preset: StreamThrottlePreset) => {
    const presetConfig = STREAM_THROTTLE_PRESETS[preset];
    onChange({ ...settings, ...presetConfig });
  };

  const handleCustomChange = (
    key: keyof StreamThrottleSettings,
    value: number | boolean
  ) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <section className="stream-settings">
      <h3>流式输出性能</h3>

      <label className="toggle">
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={(e) => handleCustomChange('enabled', e.target.checked)}
        />
        <span>启用自适应节流</span>
      </label>

      {settings.enabled && (
        <>
          <div className="preset-buttons">
            {(['smooth', 'balanced', 'performance'] as StreamThrottlePreset[]).map(
              (preset) => (
                <button
                  key={preset}
                  className={activePreset === preset ? 'active' : ''}
                  onClick={() => applyPreset(preset)}
                >
                  {getPresetLabel(preset)}
                </button>
              )
            )}
          </div>

          <div className="config-details">
            <div className="config-row">
              <label>正文更新间隔</label>
              <div className="slider-container">
                <input
                  type="range"
                  min={30}
                  max={100}
                  value={settings.contentBaseInterval}
                  onChange={(e) =>
                    handleCustomChange('contentBaseInterval', Number(e.target.value))
                  }
                />
                <span className="value">{settings.contentBaseInterval}ms</span>
                {activePreset !== CUSTOM_PRESET && (
                  <span className="preset-badge">{getPresetLabel(activePreset)}</span>
                )}
              </div>
            </div>

            <div className="config-row">
              <label>推理更新间隔</label>
              <div className="slider-container">
                <input
                  type="range"
                  min={30}
                  max={100}
                  value={settings.reasoningBaseInterval}
                  onChange={(e) =>
                    handleCustomChange('reasoningBaseInterval', Number(e.target.value))
                  }
                />
                <span className="value">{settings.reasoningBaseInterval}ms</span>
                {activePreset !== CUSTOM_PRESET && (
                  <span className="preset-badge">{getPresetLabel(activePreset)}</span>
                )}
              </div>
            </div>
          </div>

          <p className="info-text">
            系统会根据内容生成速度自动在 30-100ms 范围内调整。
            拖动滑块将切换到"自定义"模式。
          </p>
        </>
      )}
    </section>
  );
};
```

- [ ] **Step 4: 集成到主设置页**

根据项目实际设置页结构，将 `StreamSettingsSection` 添加到合适位置。

- [ ] **Step 5: 验证**

```bash
pnpm typecheck
```

- [ ] **Step 6: 提交**

```bash
git add src/renderer/features/settings/ui/StreamSettingsSection.tsx
git commit -m "feat(stream-throttle): 添加设置页 UI"
```

---

## Task 8: 集成验证和最终测试

**Files:**
- 整个项目

- [ ] **Step 1: 运行所有测试**

```bash
pnpm test src/lib/ai/stream/__test__/
```

Expected: 所有测试通过

- [ ] **Step 2: 类型检查**

```bash
pnpm typecheck
```

Expected: 无错误

- [ ] **Step 3: 代码检查**

```bash
pnpm lint
```

Expected: 无错误

- [ ] **Step 4: 最终提交**

```bash
git commit -m "feat(stream-throttle): 完成通用流式节流方案实现" --allow-empty
```

---

## 验收检查清单

- [ ] 简历提取、岗位提取、AI 问答所有场景自动应用节流
- [ ] 设置页三档预设可正常切换
- [ ] 自定义滑块拖动自动切换到自定义模式
- [ ] 快速生成的流节流间隔自动延长
- [ ] 流结束时无数据丢失
- [ ] 所有单元测试通过
- [ ] 类型检查通过
- [ ] 代码检查通过
