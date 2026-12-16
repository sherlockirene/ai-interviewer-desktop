# 通用流式节流方案设计文档

## 背景

当前 AI 流式输出在某些场景下会导致 UI 卡顿，特别是在面试上下文提取功能中。初步分析显示 `JSON.parse` 和频繁的 React 重渲染是主要原因。

现有方案在 `openAiCompatibleRunner.stream.ts` 中实现了 50ms 固定节流，但仅覆盖 OpenAI 兼容 provider，不够通用。

## 设计目标

1. **通用性**：作用于 Stream Runner 层，所有 provider 自动受益
2. **并发安全**：多个流互不干扰，各自独立节流
3. **自适应**：根据内容类型和生成速度动态调整节流间隔
4. **可配置**：设置页支持三档预设 + 自定义滑块
5. **向后兼容**：现有代码无需修改，自动生效

## 核心设计

### 1. 配置结构

```typescript
// src/lib/ai/stream/streamThrottleConfig.ts
export type StreamThrottleSettings = {
  enabled: boolean;
  contentBaseInterval: number;  // 正文基础间隔 (ms)，默认 30
  reasoningBaseInterval: number; // 推理基础间隔 (ms)，默认 50
};

export const DEFAULT_STREAM_THROTTLE_SETTINGS: StreamThrottleSettings = {
  enabled: true,
  contentBaseInterval: 30,
  reasoningBaseInterval: 50,
};
```

### 2. 三档预设

```typescript
// src/lib/ai/stream/streamThrottlePresets.ts
export type StreamThrottlePreset = 'smooth' | 'balanced' | 'performance';

export const STREAM_THROTTLE_PRESETS = {
  smooth: { contentBaseInterval: 50, reasoningBaseInterval: 80 },
  balanced: { contentBaseInterval: 30, reasoningBaseInterval: 50 },
  performance: { contentBaseInterval: 30, reasoningBaseInterval: 30 },
};
```

### 3. 自适应节流算法

**速度感知机制**：
- 追踪最近 100ms 内接收的 chunk 数量
- chunk 密度越高，节流间隔越长（防止卡顿）
- 间隔范围：30ms（最小）~ 100ms（最大）

**内容类型差异化**：
- 正文：基础 30ms，追求响应速度
- 推理：基础 50ms，允许延迟

### 4. Stream Runner 集成

在 `runRawTextStream` 和 `runStructuredStream` 内部：

1. 读取全局节流设置
2. 创建自适应节流器实例（每个流独立）
3. 包装 `onDelta` 回调，应用节流逻辑
4. 流结束时 flush 剩余数据

```typescript
// 伪代码示例
export const runRawTextStream = async (config) => {
  const settings = getStreamThrottleSettings();
  const throttle = createAdaptiveThrottle(settings);

  const throttledOnDelta = ({ text, reasoning }) => {
    throttle.accumulate({ content: text, reasoning });

    if (shouldEmitNow()) {
      emitAccumulated();
    } else {
      scheduleEmit();
    }
  };

  try {
    // 流处理逻辑
  } finally {
    throttle.flush(); // 保证 flush
  }
};
```

### 5. 设置页 UI

```
流式输出性能
├── [开关] 启用自适应节流
└── 配置区域（开关开启时显示）
    ├── 预设按钮：流畅优先 | 平衡模式 | 性能优先
    ├── 正文更新间隔 [滑块: 30-100ms] 当前: 30ms [平衡模式]
    ├── 推理更新间隔 [滑块: 30-100ms] 当前: 50ms [平衡模式]
    └── 提示文本：系统会根据内容生成速度自动在 30-100ms 范围内调整
```

**交互逻辑**：
- 点击预设 → 自动设置对应数值，显示预设标签
- 拖动滑块 → 自动切换到"自定义"模式
- 设置立即生效，新创建的流自动使用最新配置

### 6. 边界情况处理

| 场景 | 处理策略 |
|------|---------|
| 流中途报错 | `finally` 块保证 flush |
| 超大 chunk (>10KB) | 立即发送，不节流 |
| 累积过多 (>50KB) | 强制发送，防内存增长 |
| 运行中的流 | 保持原有设置，不受全局修改影响 |
| 禁用后再启用 | 下一个流立即生效 |

## 文件结构

```
src/lib/ai/stream/
├── adaptiveThrottle.ts              # 自适应节流核心
├── streamThrottleConfig.ts          # 配置类型和默认值
├── streamThrottlePresets.ts         # 三档预设定义
├── streamThrottleErrorHandling.ts   # 边界处理
├── streamThrottleStore.ts           # 设置存储
├── rawTextStreamRunner.ts           # [修改] 集成节流
└── structuredStreamRunner.ts        # [修改] 集成节流

src/renderer/features/settings/ui/
└── StreamSettingsSection.tsx        # 设置页 UI（新增或修改）
```

## 风险与注意事项

1. **运行中的流不受设置修改影响**：这是有意设计，避免状态不一致
2. **每个流独立 state**：内存占用可忽略（每个 state 约几百字节）
3. **超大 chunk 立即发送**：保证大段内容不会延迟过久

## 验收标准

- [ ] 简历提取、岗位提取、AI 问答所有场景自动应用节流
- [ ] 设置页三档预设可正常切换
- [ ] 自定义滑块拖动自动切换到自定义模式
- [ ] 快速生成的流节流间隔自动延长
- [ ] 流结束时无数据丢失
- [ ] 现有测试通过

## 后续优化（可选）

1. 根据设备性能自动选择默认预设（如检测 CPU 核心数）
2. 添加性能监控，显示当前流的实际节流统计
