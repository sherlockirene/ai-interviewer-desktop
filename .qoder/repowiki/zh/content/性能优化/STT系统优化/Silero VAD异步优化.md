# Silero VAD异步优化

<cite>
**本文引用的文件**
- [STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md)
- [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md)
- [cloudTrack.ts](file://src/preload/stt/runtime/online/cloudTrack.ts)
- [refineQueue.ts](file://src/preload/stt/runtime/online/refineQueue.ts)
- [refineAnalyzer.ts](file://src/preload/stt/runtime/online/refineAnalyzer.ts)
- [vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [sentenceCommitExecution.ts](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts)
- [sileroVadEngine.ts](file://src/lib/audio-core/vad/providers/silero/sileroVadEngine.ts)
- [vad-compare-file.ts](file://scripts/vad-compare-file.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本技术文档围绕AI面试官项目的“在线Silero VAD异步修正方案”展开，目标是在不牺牲性能的前提下，将实时与提交阶段的语音边界策略收敛为“单一真源”，并通过异步修正队列将Silero能力前移至后台Worker执行，从而实现：
- 累计/试听/提交三者使用同一份cloudTrack快照，确保一致性
- 在线阶段维持低延迟的energy判别，异步阶段由Silero进行高质量修正
- 通过背压与降级策略保障主链路不被阻塞

## 项目结构
本次优化涉及以下关键模块：
- 在线缓冲与状态机：cloudTrack、vadStateMachine
- 异步修正队列：refineQueue、refineAnalyzer
- 提交执行与回退：sentenceCommitExecution
- Silero VAD引擎：sileroVadEngine
- 文档规划：STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN、STT_ONLINE_VAD_CLOUD_TRACK_PLAN

```mermaid
graph TB
subgraph "在线阶段"
VSM["vadStateMachine<br/>在线状态机"]
CT["cloudTrack<br/>云轨缓冲"]
end
subgraph "异步修正"
RQ["refineQueue<br/>异步修正队列"]
RA["refineAnalyzer<br/>修正分析器"]
end
subgraph "提交阶段"
SCE["sentenceCommitExecution<br/>提交执行"]
end
subgraph "推理引擎"
SVE["sileroVadEngine<br/>Silero VAD引擎"]
end
VSM --> CT
CT --> RQ
RQ --> RA
RA --> SVE
CT --> SCE
SCE --> SVE
```

图表来源
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [refineQueue.ts:1-214](file://src/preload/stt/runtime/online/refineQueue.ts#L1-L214)
- [refineAnalyzer.ts:1-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L1-L267)
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)
- [sileroVadEngine.ts:1-179](file://src/lib/audio-core/vad/providers/silero/sileroVadEngine.ts#L1-L179)

章节来源
- [STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md:1-197](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L1-L197)
- [STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md:1-219](file://docs/stt/STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md#L1-L219)

## 核心组件
- cloudTrack：维护“唯一上云真相”的音频缓冲，支持追加、替换、删除片段与版本化快照，为UI与提交提供一致数据源
- vadStateMachine：轻量在线状态机，产出provisional段，供cloudTrack暂存与后续异步修正
- refineQueue：异步修正队列，负责任务入队、批次触发、超时降级与背压
- refineAnalyzer：将provisional段封装为快照并调用Silero分析，输出replace/drop/noop补丁
- sentenceCommitExecution：提交阶段执行器，收敛提交路径，不再触发二次VAD重裁剪
- sileroVadEngine：带超时与降级的Silero VAD推理引擎，提供可靠分析结果

章节来源
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [refineQueue.ts:49-214](file://src/preload/stt/runtime/online/refineQueue.ts#L49-L214)
- [refineAnalyzer.ts:203-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L203-L267)
- [sentenceCommitExecution.ts:73-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L73-L451)
- [sileroVadEngine.ts:30-179](file://src/lib/audio-core/vad/providers/silero/sileroVadEngine.ts#L30-L179)

## 架构总览
整体流程分为“在线—异步—提交”三层：
- 在线层：vadStateMachine产出provisional段，写入cloudTrack
- 异步层：refineQueue批量拉取任务，refineAnalyzer调用Silero分析，生成补丁回写cloudTrack
- 提交层：sentenceCommitExecution不再二次裁剪，直接读取cloudTrack快照并发送

```mermaid
sequenceDiagram
participant VSM as "在线状态机"
participant CT as "cloudTrack"
participant RQ as "异步修正队列"
participant RA as "修正分析器"
participant SVE as "Silero VAD引擎"
participant SCE as "提交执行"
VSM->>CT : 写入provisional段
CT-->>RQ : 任务入队(段id, 时间区间, PCM)
RQ->>RA : 触发分析(超时控制)
RA->>SVE : run(monoFloat, sampleRate)
SVE-->>RA : 分析结果(片段/指标)
RA-->>RQ : 补丁(replace/drop/noop)
RQ->>CT : 应用补丁(版本+1)
CT-->>SCE : 提交读取快照
SCE-->>SCE : 直接发送(无二次裁剪)
```

图表来源
- [vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)
- [cloudTrack.ts:157-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L157-L227)
- [refineQueue.ts:119-176](file://src/preload/stt/runtime/online/refineQueue.ts#L119-L176)
- [refineAnalyzer.ts:214-265](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L214-L265)
- [sentenceCommitExecution.ts:78-98](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L78-L98)

## 详细组件分析

### SttOnlineRefineQueue 异步修正队列
职责与机制：
- 接收来自在线状态机的provisional段任务
- 按批次触发Silero分析，支持超时降级与异常兜底
- 通过applyPatch回调将补丁回写cloudTrack，同时统计processed/dropped/timeouts等指标
- 背压策略：超过maxPending则淘汰最旧任务，保证主链路不堆积

```mermaid
flowchart TD
Start(["入队任务"]) --> CheckPending{"是否超过最大挂起数?"}
CheckPending --> |是| DropOld["淘汰最旧任务"]
CheckPending --> |否| Enqueue["加入待处理队列"]
DropOld --> Enqueue
Enqueue --> RunNext["尝试运行下一个任务"]
RunNext --> Running{"是否有任务在运行?"}
Running --> |是| Wait["等待空闲"]
Running --> |否| Dequeue["取出最早任务"]
Dequeue --> Timeout["启动超时定时器"]
Timeout --> Race["竞速: analyze() vs 超时"]
Race --> |analyze先| ApplyPatch["应用补丁(替换/删除/空操作)"]
Race --> |超时先| Fallback["降级为noop(超时)"]
ApplyPatch --> Stats["统计processed/dropped/failed/timeouts"]
Fallback --> Stats
Stats --> NotifyIdle["通知空闲等待者"]
Wait --> RunNext
NotifyIdle --> End(["结束"])
```

图表来源
- [refineQueue.ts:178-212](file://src/preload/stt/runtime/online/refineQueue.ts#L178-L212)

章节来源
- [refineQueue.ts:1-214](file://src/preload/stt/runtime/online/refineQueue.ts#L1-L214)

### SttOnlineRefineAnalyzer 修正分析器
职责与机制：
- 将任务PCM编码为wav快照，调用Silero VAD进行分析
- 对无输出场景进行分类：瞬时失败(降级为noop)、非瞬时失败(返回drop)
- 噪声检测：对脉冲噪声等特征进行识别，必要时drop
- 输出补丁类型：replace(高质量修正)、drop(丢弃)、noop(不变更)

```mermaid
flowchart TD
A["接收任务(PCM, 时间区间)"] --> Encode["编码为WAV快照"]
Encode --> CallSilero["调用Silero分析"]
CallSilero --> Ok{"分析成功且有输出?"}
Ok --> |否| CheckReason{"是否瞬时失败?"}
CheckReason --> |是| Noop["返回noop"]
CheckReason --> |否| Drop["返回drop"]
Ok --> |是| Decode["解码为PCM"]
Decode --> NoiseCheck{"是否脉冲噪声?"}
NoiseCheck --> |是| Drop
NoiseCheck --> |否| Replace["返回replace(新PCM)"]
```

图表来源
- [refineAnalyzer.ts:214-265](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L214-L265)

章节来源
- [refineAnalyzer.ts:1-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L1-L267)

### cloudTrack 增强功能
增强点：
- replaceRange(startMs, endMs, pcm)：在指定时间区间内替换片段，维护版本号
- dropRange(startMs, endMs)：删除指定时间区间内的片段，维护版本号
- getSnapshot()：返回SttAudioInput快照，包含mimeType、format、source等
- getTailPcm(sampleCount)：获取尾部PCM片段，便于预览与调试
- getStats()：返回版本号、总样本数、片段数等统计信息

```mermaid
classDiagram
class CloudTrack {
+appendSegment(samples)
+replaceRange(input) boolean
+dropRange(input) boolean
+getSnapshot() SttAudioInput|null
+getTailPcm(sampleCount) Int16Array
+getStats() Stats
+getBufferedSeconds() number
+reset() void
}
class Stats {
+segmentCount number
+totalSamples number
+version number
}
CloudTrack --> Stats : "返回"
```

图表来源
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)

章节来源
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)

### 在线双层策略与右侧保护窗口
- 第一层(实时)：energy阈值+在线状态机，低延迟产出provisional段
- 第二层(异步)：后台worker批量修正“已封口段”，回写cloudTrack
- 右侧保护窗口：最近800ms内不做replace/drop，避免UI波形回滚抖动
- 版本化渲染：UI以cloudTrack.version为重绘信号，版本不变则最小范围重绘

章节来源
- [STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md:30-113](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L30-L113)

### 提交路径收敛
- commitNow不再触发提交前VAD重裁剪，直接读取cloudTrack快照
- 保留payload策略与观测日志，确保一致性与可观测性
- 对空音频、过短音频、超大payload进行严格校验

章节来源
- [sentenceCommitExecution.ts:78-98](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L78-L98)
- [sentenceCommitExecution.ts:326-347](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L326-L347)

## 依赖关系分析
- refineQueue依赖refineAnalyzer进行任务分析
- refineAnalyzer依赖sileroVadEngine进行推理
- cloudTrack为两者提供输入输出的统一数据源
- sentenceCommitExecution依赖cloudTrack快照，不再依赖在线VAD重裁剪

```mermaid
graph LR
RQ["refineQueue"] --> RA["refineAnalyzer"]
RA --> SVE["sileroVadEngine"]
CT["cloudTrack"] <- --> RQ
CT <- --> SCE["sentenceCommitExecution"]
```

图表来源
- [refineQueue.ts:49-214](file://src/preload/stt/runtime/online/refineQueue.ts#L49-L214)
- [refineAnalyzer.ts:203-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L203-L267)
- [sileroVadEngine.ts:30-179](file://src/lib/audio-core/vad/providers/silero/sileroVadEngine.ts#L30-L179)
- [cloudTrack.ts:157-227](file://src/preload/stt/runtime/online/cloudTrack.ts#L157-L227)
- [sentenceCommitExecution.ts:78-98](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L78-L98)

章节来源
- [refineQueue.ts:1-214](file://src/preload/stt/runtime/online/refineQueue.ts#L1-L214)
- [refineAnalyzer.ts:1-267](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L1-L267)
- [sileroVadEngine.ts:1-179](file://src/lib/audio-core/vad/providers/silero/sileroVadEngine.ts#L1-L179)
- [cloudTrack.ts:1-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L1-L276)
- [sentenceCommitExecution.ts:1-451](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L1-L451)

## 性能考量
- 在线阶段采用energy阈值与轻量状态机，降低CPU与调度开销
- Silero推理在后台Worker执行，避免阻塞录音主链
- refineQueue具备超时降级与背压策略，防止队列膨胀
- cloudTrack采用版本化渲染，减少UI重绘成本
- 文档中提出“STT Start后CPU不高于当前基线明显回升”的性能目标

章节来源
- [STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md:169-175](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L169-L175)

## 故障排查指南
- 异步修正降级路径
  - 瞬时失败(初始化/推理超时/失败)：返回noop，不阻塞主链
  - 非瞬时失败(无输出/脉冲噪声)：返回drop，丢弃无效片段
- 超时处理
  - refineQueue内部超时触发AbortController，降级为noop并统计timeouts
- 背压策略
  - 超过maxPending则淘汰最旧任务，统计dropped
- 提交阶段回退
  - sentenceCommitExecution不再二次裁剪，直接读取cloudTrack快照
  - 对payload过大/过长进行告警与错误映射

章节来源
- [refineAnalyzer.ts:49-59](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L49-L59)
- [refineAnalyzer.ts:228-237](file://src/preload/stt/runtime/online/refineAnalyzer.ts#L228-L237)
- [refineQueue.ts:119-160](file://src/preload/stt/runtime/online/refineQueue.ts#L119-L160)
- [sentenceCommitExecution.ts:326-347](file://src/preload/stt/runtime/execution/sentenceCommitExecution.ts#L326-L347)

## 结论
该异步优化方案通过“单一真源+在线双层策略+异步修正队列”的组合，实现了：
- 一致性：累计/试听/提交三者使用同一cloudTrack快照
- 稳定性：超时降级与背压策略保障主链路不被阻塞
- 可靠性：Silero推理引擎与噪声检测进一步提升质量
- 可观测性：版本化渲染与详尽日志便于问题定位

## 附录
- 测试与基准
  - 文档提供了TDD执行计划，涵盖cloudTrack patch能力、RefineQueue任务调度、Controller接线、提交路径收敛与UI一致性等步骤
  - 提供了对比脚本用于比较Silero与Energy VAD的差异

章节来源
- [STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md:115-166](file://docs/stt/STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md#L115-L166)
- [vad-compare-file.ts:237-273](file://scripts/vad-compare-file.ts#L237-L273)