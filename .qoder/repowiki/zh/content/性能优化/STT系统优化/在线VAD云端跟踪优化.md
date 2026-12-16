# 在线VAD云端跟踪优化

<cite>
**本文档引用的文件**
- [cloudTrack.ts](file://src/preload/stt/runtime/online/cloudTrack.ts)
- [vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [vadSegmentIngest.ts](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts)
- [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md)
- [vadConfig.ts](file://src/lib/audio-core/vad/contracts/vadConfig.ts)
- [vadTypes.ts](file://src/lib/audio-core/vad/contracts/vadTypes.ts)
- [vad-compare-file.ts](file://scripts/vad-compare-file.ts)
- [sttOnlineVadStateMachine.test.ts](file://src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts)
- [sttOnlineCloudTrack.test.ts](file://src/preload/stt/runtime/online/__test__/sttOnlineCloudTrack.test.ts)
- [batchController.ts](file://src/preload/stt/orchestration/batch/controller/batchController.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障处理指南](#故障处理指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介

本文档详细介绍了AI面试官项目中在线语音活动检测(VAD)云端跟踪优化的技术实现。该优化旨在解决传统STT链路中"试听与发送不一致"的问题，通过引入云端跟踪机制确保用户看到的累计波形、听到的试听内容和发送的音频完全一致。

该方案的核心创新在于建立了"双轨缓冲"系统：`RawTrack`（原始采集缓冲区）和`CloudTrack`（云端跟踪缓冲区）。所有预览和发送操作都基于`CloudTrack`的快照，实现了真正的"所见即所得"体验。

## 项目结构

AI面试官项目的VAD云端跟踪优化涉及以下关键目录和文件：

```mermaid
graph TB
subgraph "在线VAD运行时"
A[cloudTrack.ts<br/>云端跟踪缓冲区]
B[vadStateMachine.ts<br/>在线VAD状态机]
C[vadSegmentIngest.ts<br/>VAD片段注入器]
end
subgraph "音频VAD核心"
D[vadConfig.ts<br/>VAD配置类型]
E[vadTypes.ts<br/>VAD类型定义]
end
subgraph "批处理控制器"
F[batchController.ts<br/>批处理控制器]
end
subgraph "测试与文档"
G[sttOnlineVadStateMachine.test.ts<br/>状态机测试]
H[sttOnlineCloudTrack.test.ts<br/>云端跟踪测试]
I[STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md<br/>优化计划文档]
end
A --> F
B --> C
C --> F
D --> B
E --> B
G --> B
H --> A
```

**图表来源**
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [vadSegmentIngest.ts:1-49](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts#L1-L49)

**章节来源**
- [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md:1-219](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L1-L219)

## 核心组件

### 云端跟踪缓冲区(CloudTrack)

云端跟踪缓冲区是本次优化的核心组件，负责维护在线VAD净化后的音频片段队列。其主要特性包括：

- **固定窗口大小**：默认60秒的环形缓冲区，超出部分自动淘汰
- **高效内存管理**：采用Int16Array数组存储，避免频繁的对象分配
- **快照序列化**：支持WAV格式的确定性序列化
- **范围操作**：支持局部替换和删除操作

### 在线VAD状态机

状态机实现了完整的语音活动检测逻辑，包括：
- 语音进入检测和预滚动补偿
- 语音退出检测和hangover收尾
- 最小语音长度过滤
- 邻接语音片段合并

### VAD片段注入器

负责将VAD检测到的有效片段按照策略写入云端跟踪缓冲区，支持事件驱动模式和批量模式。

**章节来源**
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [vadSegmentIngest.ts:12-48](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts#L12-L48)

## 架构概览

```mermaid
sequenceDiagram
participant Audio as 音频输入
participant VAD as 在线VAD状态机
participant Ingest as 片段注入器
participant Cloud as CloudTrack
participant UI as 用户界面
participant Provider as 语音识别服务
Audio->>VAD : 音频帧输入
VAD->>VAD : 状态转换判断
VAD->>Ingest : 发出语音段事件
Ingest->>Cloud : 写入有效片段
Cloud->>UI : 提供预览数据
UI->>Cloud : 请求快照
Cloud->>Provider : 序列化发送
Provider-->>UI : 返回识别结果
```

**图表来源**
- [vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)
- [vadSegmentIngest.ts:25-47](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts#L25-L47)
- [cloudTrack.ts:212-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L212-L227)

## 详细组件分析

### CloudTrack组件分析

CloudTrack实现了高效的音频片段管理，具有以下关键特性：

```mermaid
classDiagram
class CloudTrack {
-segments : CloudSegment[]
-totalSamples : number
-version : number
-maxSamples : number
+appendSegment(samples : Int16Array) : void
+replaceRange(range : CloudRangeMs) : boolean
+dropRange(range : CloudRangeMs) : boolean
+getSnapshot() : SttAudioInput
+getTailPcm(count : number) : Int16Array
+getBufferedSeconds() : number
+getStats() : TrackStats
+reset() : void
}
class CloudSegment {
+samples : Int16Array
}
class TrackStats {
+segmentCount : number
+totalSamples : number
+version : number
}
CloudTrack --> CloudSegment : "管理"
CloudTrack --> TrackStats : "返回"
```

**图表来源**
- [cloudTrack.ts:10-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L10-L276)

#### 内存管理优化

CloudTrack采用了多项内存优化策略：

1. **固定窗口淘汰**：当超过60秒限制时，优先淘汰最早的数据片段
2. **原地修改**：支持局部范围的替换和删除操作，避免整体重建
3. **智能拼接**：在范围操作时智能分割和重组片段

#### 快照序列化机制

```mermaid
flowchart TD
Start([获取快照请求]) --> CheckEmpty{"缓冲区为空?"}
CheckEmpty --> |是| ReturnNull[返回null]
CheckEmpty --> |否| ConcatPCM[连接所有片段]
ConcatPCM --> EncodeWAV[编码为WAV格式]
EncodeWAV --> ReturnSnapshot[返回快照对象]
ReturnNull --> End([结束])
ReturnSnapshot --> End
```

**图表来源**
- [cloudTrack.ts:212-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L212-L227)

**章节来源**
- [cloudTrack.ts:115-138](file://src/preload/stt/runtime/online/cloudTrack.ts#L115-L138)
- [cloudTrack.ts:212-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L212-L276)

### 在线VAD状态机分析

状态机实现了完整的语音活动检测算法：

```mermaid
stateDiagram-v2
[*] --> Idle : 初始化
Idle --> InSpeech : 检测到语音活动
InSpeech --> Hangover : 语音停止
Hangover --> Idle : 超过hangover时间
Hangover --> InSpeech : 再次检测到语音
InSpeech --> Idle : 语音结束且满足最小长度
note right of InSpeech
收集语音片段
更新最后语音时间
end note
note right of Hangover
短暂静音保留
避免截断尾词
end note
```

**图表来源**
- [vadStateMachine.ts:21-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L21-L155)

#### 状态转换逻辑

状态机包含三种核心状态：
- **Idle（空闲）**：等待语音活动检测
- **InSpeech（语音中）**：持续收集语音片段
- **Hangover（停顿）**：hangover窗口内的短暂停顿

#### 关键参数配置

| 参数 | 默认值 | 作用 |
|------|--------|------|
| minSpeechMs | 120ms | 最小语音片段长度 |
| hangoverMs | 120ms | 语音停止后的保留时间 |
| frameMs | 20ms | 帧间隔时间 |
| preRollMs | 40ms | 语音开始的预滚动补偿 |
| mergeGapMs | 200ms | 邻接片段合并的最大间隔 |

**章节来源**
- [vadStateMachine.ts:30-55](file://src/preload/stt/runtime/online/vadStateMachine.ts#L30-L55)
- [vadStateMachine.ts:102-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L102-L155)

### VAD片段注入器分析

片段注入器负责将VAD检测到的有效片段按照策略写入云端跟踪：

```mermaid
flowchart TD
Input[接收VAD片段] --> ExtractPCM[提取PCM数据]
ExtractPCM --> ValidatePCM{PCM验证}
ValidatePCM --> |无效| Skip[跳过片段]
ValidatePCM --> |有效| CheckMode{检查模式}
CheckMode --> |事件驱动| EnqueueRefine[加入精炼队列]
CheckMode --> |批量模式| AppendCloud[追加到CloudTrack]
EnqueueRefine --> End([完成])
AppendCloud --> End
Skip --> End
```

**图表来源**
- [vadSegmentIngest.ts:25-47](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts#L25-L47)

**章节来源**
- [vadSegmentIngest.ts:12-48](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts#L12-L48)

## 依赖分析

```mermaid
graph TB
subgraph "外部依赖"
A[WavPcm16Encoder<br/>音频编码器]
B[Int16Array<br/>二进制数组]
C[AudioFormat<br/>音频格式]
end
subgraph "内部模块"
D[cloudTrack.ts]
E[vadStateMachine.ts]
F[vadSegmentIngest.ts]
G[batchController.ts]
end
subgraph "类型定义"
H[vadConfig.ts]
I[vadTypes.ts]
end
A --> D
B --> D
C --> D
H --> E
I --> E
E --> F
F --> G
D --> G
```

**图表来源**
- [cloudTrack.ts:1-8](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L8)
- [vadStateMachine.ts:1-8](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L8)
- [vadSegmentIngest.ts:1-5](file://src/preload/stt/orchestration/batch/shared/vadSegmentIngest.ts#L1-L5)

### 关键依赖关系

1. **编码依赖**：CloudTrack依赖WavPcm16Encoder进行音频序列化
2. **类型依赖**：状态机依赖VAD配置和类型定义
3. **控制依赖**：批处理控制器协调整个流程

**章节来源**
- [cloudTrack.ts:1-8](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L8)
- [vadConfig.ts:1-15](file://src/lib/audio-core/vad/contracts/vadConfig.ts#L1-L15)
- [vadTypes.ts:1-62](file://src/lib/audio-core/vad/contracts/vadTypes.ts#L1-L62)

## 性能考虑

### 时间复杂度分析

| 操作 | 时间复杂度 | 空间复杂度 | 说明 |
|------|------------|------------|------|
| 追加片段 | O(1) | O(1) | 固定时间插入 |
| 快照生成 | O(n) | O(n) | n为总样本数 |
| 范围替换 | O(k) | O(k) | k为受影响片段数 |
| 窗口淘汰 | O(m) | O(1) | m为淘汰片段数 |
| 内存压缩 | O(n) | O(n) | n为总样本数 |

### 内存优化策略

1. **延迟序列化**：只有在需要时才进行WAV编码
2. **智能淘汰**：优先淘汰最早的片段，保持最新数据
3. **原地修改**：支持局部范围操作，避免整体重建

### 性能基准测试

项目提供了VAD比较工具，可以对比不同VAD引擎的性能表现：

```mermaid
flowchart LR
Input[输入WAV文件] --> Energy[能量VAD]
Input --> Silero[Silero VAD]
Energy --> Compare[性能对比]
Silero --> Compare
Compare --> Output[输出结果]
```

**图表来源**
- [vad-compare-file.ts:322-371](file://scripts/vad-compare-file.ts#L322-L371)

**章节来源**
- [vad-compare-file.ts:1-371](file://scripts/vad-compare-file.ts#L1-L371)

## 故障处理指南

### 错误恢复策略

```mermaid
flowchart TD
Start[检测到异常] --> CheckType{异常类型}
CheckType --> |在线VAD失败| Fallback[降级到离线模式]
CheckType --> |CloudTrack为空| EmptyAudio[返回空音频错误]
CheckType --> |参数切换| ResetState[重置状态和缓存]
CheckType --> |内存不足| PruneBuffer[清理缓冲区]
Fallback --> LogError[记录错误原因]
EmptyAudio --> LogError
ResetState --> LogError
PruneBuffer --> LogError
LogError --> Resume[恢复正常运行]
Resume --> End([结束])
```

### 监控指标

系统提供了全面的监控指标：

| 指标类别 | 指标名称 | 用途 |
|----------|----------|------|
| 缓冲区状态 | rawBufferedSec | 原始缓冲区秒数 |
| 缓冲区状态 | cloudBufferedSec | 云端缓冲区秒数 |
| 缓冲区状态 | cloudBytes | 云端音频字节数 |
| 错误统计 | fallbackReason | 降级原因统计 |
| 性能指标 | inferenceMs | 推理耗时 |
| 性能指标 | removedSilenceMs | 移除静音时长 |

### 用户体验优化

1. **实时反馈**：通过波形图实时显示云端音频状态
2. **预览一致性**：预览内容与最终发送内容完全一致
3. **错误提示**：清晰的错误信息和恢复指导
4. **性能监控**：后台监控确保最佳用户体验

**章节来源**
- [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md:116-126](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L116-L126)
- [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md:194-198](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L194-L198)

## 结论

AI面试官项目的在线VAD云端跟踪优化通过引入双轨缓冲系统，成功解决了传统STT链路中"试听与发送不一致"的根本问题。该优化方案具有以下优势：

1. **技术先进性**：实现了真正的"所见即所得"体验
2. **性能优异**：通过多项优化策略确保低延迟和高效率
3. **可靠性强**：完善的错误处理和降级机制
4. **可维护性好**：模块化设计便于后续扩展和维护

该方案不仅提升了用户体验，还为后续的语音识别优化奠定了坚实基础。

## 附录

### 测试覆盖

项目提供了全面的测试覆盖，包括：

- **单元测试**：状态机和CloudTrack的独立功能测试
- **集成测试**：端到端的工作流测试
- **性能测试**：基准测试和压力测试
- **回归测试**：确保不破坏现有功能

### 开发规范

1. **类型安全**：严格使用TypeScript类型定义
2. **错误处理**：完善的异常捕获和处理机制
3. **日志记录**：详细的运行时日志记录
4. **性能监控**：内置的性能指标收集