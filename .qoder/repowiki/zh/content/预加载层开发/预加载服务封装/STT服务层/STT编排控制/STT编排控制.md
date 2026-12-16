# STT编排控制

<cite>
**本文引用的文件**
- [batchController.ts](file://src/preload/stt/orchestration/batch/controller/batchController.ts)
- [sessionLifecycleBinding.ts](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts)
- [sessionLifecycle.ts](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts)
- [scheduler.ts](file://src/preload/stt/orchestration/batch/infra/scheduler.ts)
- [refineRuntime.ts](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts)
- [sttStreamingController.ts](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts)
- [SttSessionController.ts](file://src/renderer/application/controllers/SttSessionController.ts)
- [stateMachine.ts](file://src/renderer/application/controllers/sttSession/stateMachine.ts)
- [types.ts](file://src/main/stt/macSpeech/types.ts)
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
本技术文档聚焦于 STT 编排控制系统，系统同时支持“批量处理”和“流式处理”两类编排模式，并在渲染层提供统一的状态机与 UI 同步能力。文档从设计理念、实现差异、会话生命周期、状态机转换、任务调度、事件驱动与并发控制、配置与调优、故障恢复等方面进行深入解析，并给出扩展开发指引。

## 项目结构
编排控制主要分布在 preload 层（预加载进程，负责与底层音频采集、云端服务交互、实时/批量调度）与 renderer 层（渲染进程，负责 UI 状态与用户交互）。关键目录与文件如下：
- 批量编排（preload）
  - 控制器：batch/controller/batchController.ts
  - 会话生命周期绑定：batch/controller/sessionLifecycleBinding.ts
  - 会话生命周期：batch/infra/sessionLifecycle.ts
  - 调度器：batch/infra/scheduler.ts
  - 在线优化运行时：batch/refine/refineRuntime.ts
- 流式编排（preload）
  - 流式控制器：streaming/sttStreamingController.ts
- 渲染层（renderer）
  - STT 会话控制器：application/controllers/SttSessionController.ts
  - 状态机导出：application/controllers/sttSession/stateMachine.ts
- 主进程类型（共享）
  - macOS STT 类型：main/stt/macSpeech/types.ts

```mermaid
graph TB
subgraph "渲染层(renderer)"
R_UI["UI 组件<br/>状态展示"]
R_CTRL["SttSessionController.ts<br/>状态机/事件归一化"]
end
subgraph "预加载层(preload)"
P_BATCH["batchController.ts<br/>批量编排控制器"]
P_SCHED["scheduler.ts<br/>批量调度器"]
P_REFINE["refineRuntime.ts<br/>在线优化运行时"]
P_LIFECYCLE_BIND["sessionLifecycleBinding.ts<br/>生命周期绑定"]
P_LIFECYCLE["sessionLifecycle.ts<br/>生命周期"]
P_STREAM["sttStreamingController.ts<br/>流式控制器"]
end
subgraph "主进程(main)"
M_TYPES["macSpeech/types.ts<br/>事件处理器/权限状态"]
end
R_UI --> R_CTRL
R_CTRL --> P_BATCH
P_BATCH --> P_SCHED
P_BATCH --> P_REFINE
P_BATCH --> P_LIFECYCLE_BIND
P_LIFECYCLE_BIND --> P_LIFECYCLE
R_CTRL --> P_STREAM
P_STREAM --> M_TYPES
```

图表来源
- [batchController.ts:1-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L1-L491)
- [scheduler.ts:1-163](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L1-L163)
- [refineRuntime.ts:1-329](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L1-L329)
- [sessionLifecycleBinding.ts:1-167](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts#L1-L167)
- [sessionLifecycle.ts:1-174](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L1-L174)
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [stateMachine.ts:1-10](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L1-L10)
- [types.ts:1-22](file://src/main/stt/macSpeech/types.ts#L1-L22)

章节来源
- [batchController.ts:1-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L1-L491)
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)

## 核心组件
- 批量编排控制器（batchController）
  - 负责构建缓冲区、在线 VAD、云轨波形统计、调度器、提交预览动作、遥测发射等；对外暴露 start/stop/cancel、语言/提供商切换、即时提交/预览/调试等接口。
- 批量调度器（scheduler）
  - 周期性发起“部分片段”转写，结束时发起“最终片段”转写；通过 AbortController 管理请求上下文，避免竞态。
- 在线优化运行时（refineRuntime）
  - 分析器 + 队列 + 入队器 + 回退定时器，支持替换/删除片段、健康度统计、稳定前缀推进、遥测上报。
- 会话生命周期绑定（sessionLifecycleBinding）
  - 将启动前准备、运行时参数应用、捕获配置解析、错误映射、停止清理等逻辑封装为可复用的生命周期。
- 会话生命周期（sessionLifecycle）
  - 实际的 start/stop 流程，含设备启动、错误处理、最终转写触发、预览释放、资源重置。
- 流式编排控制器（sttStreamingController）
  - 对 macOS 原生流式 STT 的 IPC 封装，提供开始/停止监听、更新配置、设备枚举、授权查询与申请。
- 渲染层 STT 会话控制器（SttSessionController）
  - 维护 STT 运行时状态（空闲/监听中/已提交）、部分/最终文本归一化、窗口参数、提交飞行/失败标记等；提供状态机构建函数。

章节来源
- [batchController.ts:1-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L1-L491)
- [scheduler.ts:1-163](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L1-L163)
- [refineRuntime.ts:1-329](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L1-L329)
- [sessionLifecycleBinding.ts:1-167](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts#L1-L167)
- [sessionLifecycle.ts:1-174](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L1-L174)
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)

## 架构总览
系统采用“渲染层状态机 + 预加载编排 + 主进程桥接”的三层架构：
- 渲染层：负责 UI 状态与用户交互，通过状态机与控制器同步最新转写结果。
- 预加载层：负责音频采集、云端服务调用、批量/流式调度、在线优化、遥测与错误映射。
- 主进程：提供 macOS 原生授权、设备列表、监听控制等能力，并通过 IPC 暴露给 preload。

```mermaid
sequenceDiagram
participant UI as "渲染层 UI"
participant RCtrl as "SttSessionController.ts"
participant PCtrl as "batchController.ts"
participant Sched as "scheduler.ts"
participant Ref as "refineRuntime.ts"
participant SLB as "sessionLifecycleBinding.ts"
participant SL as "sessionLifecycle.ts"
participant SCtrl as "sttStreamingController.ts"
UI->>RCtrl : 用户操作(开始/停止)
RCtrl->>PCtrl : 触发批量编排(start/stop)
PCtrl->>SLB : 应用运行时配置/准备
SLB->>SL : 启动会话(设备/权限/错误处理)
SL->>Sched : 注册定时器(部分转写)
loop 周期性
Sched->>Sched : runPartialTranscription()
Sched-->>RCtrl : emitPartial(部分文本)
RCtrl-->>UI : 更新状态/显示
end
UI->>RCtrl : 停止
RCtrl->>PCtrl : stop()
PCtrl->>SL : stop()
SL->>Sched : runFinalTranscription()/清理
Sched-->>RCtrl : emitFinal(最终文本)
RCtrl-->>UI : 提交完成/窗口清零
note over UI,SCtrl : 流式模式下由 SCtrl 直接控制原生监听
```

图表来源
- [batchController.ts:454-461](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L454-L461)
- [sessionLifecycle.ts:36-110](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L36-L110)
- [scheduler.ts:82-123](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L82-L123)
- [SttSessionController.ts:41-67](file://src/renderer/application/controllers/SttSessionController.ts#L41-L67)
- [sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)

## 详细组件分析

### 批量编排控制器（batchController）
- 设计理念
  - 将“音频缓冲、在线 VAD、云轨波形统计、调度器、预览提交、在线优化”等子系统组合为统一控制器，屏蔽外部依赖细节。
  - 支持 OpenAI/Tencent 两类提供商，动态切换语言与执行模式（BYOK/Server）。
- 关键职责
  - 接收音频块，按时间戳去重/丢弃过期块；维护稳定游标、时间线、遥测。
  - 通过调度器周期性发起部分转写，结束时发起最终转写。
  - 通过在线优化运行时对云轨进行替换/删除，推进稳定前缀并上报遥测。
- 并发与异步
  - 使用 AbortController 管理请求上下文，避免竞态；定时器仅在必要时开启。
  - 在线优化队列限制最大挂起数，超限则拒绝或降级。
- 错误处理
  - 映射云端错误为统一 AppError；捕获设备启动异常并记录详细日志。
- 配置项
  - 提供语言、提供商、腾讯执行模式、保留额度等配置注入点。

```mermaid
classDiagram
class BatchController {
+start(config)
+stop()
+cancel()
+setLanguage(lang?)
+setProvider(provider)
+setTencentExecution(mode, cred?)
+commitNow()
+previewNow()
+debugRefineNow()
}
class Scheduler {
+startPartialTimer()
+clearPartialTimer()
+runPartialTranscription()
+runFinalTranscription()
+runCommitTranscription(options)
+cancelRequests()
}
class RefineRuntime {
+enqueueRefineTask(task)
+startFallbackRefineTimer()
+stopFallbackRefineTimer()
+drainRefineQueue()
+clearRefineQueue()
+getPendingCount()
}
class SessionLifecycleBinding {
+start(config)
+stop()
}
class SessionLifecycle {
+start(config)
+stop()
}
BatchController --> Scheduler : "使用"
BatchController --> RefineRuntime : "使用"
BatchController --> SessionLifecycleBinding : "绑定"
SessionLifecycleBinding --> SessionLifecycle : "委托"
```

图表来源
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [scheduler.ts:36-163](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L36-L163)
- [refineRuntime.ts:14-329](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L14-L329)
- [sessionLifecycleBinding.ts:76-167](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts#L76-L167)
- [sessionLifecycle.ts:7-174](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L7-L174)

章节来源
- [batchController.ts:1-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L1-L491)

### 会话生命周期管理与状态机转换
- 生命周期绑定
  - 在启动前重置缓冲、重置优化运行时、重置遥测与重采样统计；应用运行时配置（窗口、VAD、缓冲上限、云轨、在线 VAD、分析器）。
  - 在停止时取消定时器、停止会话、丢弃待处理音频、触发最终转写、释放预览、重置状态。
- 渲染层状态机
  - 提供空闲、监听中、部分文本、最终文本、重置、清空等状态构建器，配合事件归一化与窗口参数钳制，保证 UI 一致性。

```mermaid
stateDiagram-v2
[*] --> 空闲
空闲 --> 监听中 : "startListening()"
监听中 --> 监听中 : "setPartialText()"
监听中 --> 已提交 : "setFinalText()"
已提交 --> 监听中 : "startListening()"
监听中 --> 空闲 : "stopListening()"
空闲 --> 重置 : "reset()"
监听中 --> 清空 : "clearTranscript()"
```

图表来源
- [SttSessionController.ts:23-254](file://src/renderer/application/controllers/SttSessionController.ts#L23-L254)
- [stateMachine.ts:1-10](file://src/renderer/application/controllers/sttSession/stateMachine.ts#L1-L10)

章节来源
- [sessionLifecycleBinding.ts:76-167](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts#L76-L167)
- [sessionLifecycle.ts:36-174](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L36-L174)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)

### 任务调度机制（批量）
- 定时策略
  - 部分转写：固定间隔触发，窗口大小为固定秒数；最终转写：在停止时触发。
- 请求上下文
  - 每次请求生成新的 AbortController，确保新请求可中断旧请求；请求 ID 自增，用于判断“是否当前请求”。
- 错误处理
  - 识别中止类错误；映射云端错误为统一错误码；设备启动失败记录详细日志并抛出。

```mermaid
flowchart TD
Start(["开始"]) --> Timer["启动定时器(部分转写)"]
Timer --> Partial["runPartialTranscription()"]
Partial --> Snapshot["获取缓冲快照"]
Snapshot --> Transcribe["调用云端服务"]
Transcribe --> EmitPartial["emitPartial(部分文本)"]
EmitPartial --> Timer
Stop(["停止"]) --> Final["runFinalTranscription()"]
Final --> EmitFinal["emitFinal(最终文本)"]
EmitFinal --> Cleanup["清理/释放预览/重置状态"]
```

图表来源
- [scheduler.ts:60-123](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L60-L123)
- [sessionLifecycle.ts:112-174](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L112-L174)

章节来源
- [scheduler.ts:1-163](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L1-L163)

### 在线优化运行时（批量）
- 分析器
  - 基于系统/设备源的音频片段分析，输出替换/删除/无操作等补丁。
- 队列
  - 限制最大挂起任务数，超限时拒绝或降级；支持清空/冲刷队列。
- 回退定时器
  - Tencent 模式下启用，定期从云轨尾部提取片段进行分析与补丁应用，推进稳定前缀。
- 健康度与遥测
  - 记录连续失败次数、降级时间、最后运行时间、补丁序列号、稳定前缀边界等，用于诊断与可视化。

```mermaid
flowchart TD
Enqueue["入队任务"] --> Analyze["分析器分析"]
Analyze --> Patch{"补丁类型"}
Patch --> |替换| Replace["cloudTrack.replaceRange()"]
Patch --> |删除| Drop["cloudTrack.dropRange()"]
Patch --> |无操作| Health["更新健康度/降级计数"]
Replace --> Stable["推进稳定前缀/更新序列号"]
Drop --> Stable
Health --> Telemetry["遥测上报"]
Stable --> Telemetry
```

图表来源
- [refineRuntime.ts:107-232](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L107-L232)
- [refineRuntime.ts:269-313](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L269-L313)

章节来源
- [refineRuntime.ts:1-329](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L1-L329)

### 流式编排控制器（streaming）
- 设计理念
  - 直接桥接 macOS 原生流式 STT，提供设备列表、授权状态、开始/停止监听、更新配置等能力。
- 实现要点
  - 通过 IPC 调用主进程能力；返回授权状态与设备列表；支持动态更新监听配置。
- 与渲染层协作
  - 渲染层通过 SttSessionController 统一管理 UI 状态，流式模式下由流式控制器直接驱动原生监听。

```mermaid
sequenceDiagram
participant UI as "渲染层 UI"
participant RCtrl as "SttSessionController.ts"
participant SCtrl as "sttStreamingController.ts"
participant M as "主进程(macOS STT)"
UI->>RCtrl : 开始监听
RCtrl->>SCtrl : startListening(config)
SCtrl->>M : startMacosListening(config)
M-->>SCtrl : 成功/失败
SCtrl-->>RCtrl : Promise 结果
RCtrl-->>UI : 状态更新
UI->>RCtrl : 停止监听
RCtrl->>SCtrl : stopListening()
SCtrl->>M : stopMacosListening()
M-->>SCtrl : 完成
SCtrl-->>RCtrl : Promise 结果
```

图表来源
- [sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [types.ts:5-22](file://src/main/stt/macSpeech/types.ts#L5-L22)

章节来源
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [types.ts:1-22](file://src/main/stt/macSpeech/types.ts#L1-L22)

## 依赖关系分析
- 组件耦合
  - 批量控制器对调度器、在线优化运行时、生命周期绑定存在强依赖；生命周期绑定进一步封装了会话启动/停止的复杂流程。
- 外部依赖
  - 云端服务（OpenAI/Tencent），主进程 IPC（macOS STT），音频采集会话。
- 循环依赖
  - 未发现循环依赖；各模块职责清晰，通过工厂/绑定方式解耦。

```mermaid
graph LR
BC["batchController.ts"] --> SCH["scheduler.ts"]
BC --> RR["refineRuntime.ts"]
BC --> SLB["sessionLifecycleBinding.ts"]
SLB --> SL["sessionLifecycle.ts"]
RCTRL["SttSessionController.ts"] --> BC
RCTRL --> SC["sttStreamingController.ts"]
SC --> MT["macSpeech/types.ts"]
```

图表来源
- [batchController.ts:10-42](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L10-L42)
- [scheduler.ts:19-31](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L19-L31)
- [refineRuntime.ts:14-83](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L14-L83)
- [sessionLifecycleBinding.ts:14-75](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts#L14-L75)
- [sessionLifecycle.ts:7-33](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L7-L33)
- [SttSessionController.ts:1-20](file://src/renderer/application/controllers/SttSessionController.ts#L1-L20)
- [sttStreamingController.ts:8-15](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L8-L15)
- [types.ts:2-10](file://src/main/stt/macSpeech/types.ts#L2-L10)

章节来源
- [batchController.ts:1-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L1-L491)
- [scheduler.ts:1-163](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L1-L163)
- [refineRuntime.ts:1-329](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L1-L329)
- [sessionLifecycleBinding.ts:1-167](file://src/preload/stt/orchestration/batch/controller/sessionLifecycleBinding.ts#L1-L167)
- [sessionLifecycle.ts:1-174](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L1-L174)
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)
- [types.ts:1-22](file://src/main/stt/macSpeech/types.ts#L1-L22)

## 性能考量
- 批量模式
  - 缓冲窗口与 VAD 参数直接影响延迟与稳定性；建议根据场景调整窗口秒数与合并间隙。
  - 在线优化队列上限与回退间隔需平衡实时性与 CPU 占用；过小会导致频繁分析，过大可能影响稳定性。
  - 遥测与波形统计可用于动态调参，如自适应窗口/阈值。
- 流式模式
  - 直接使用系统原生能力，延迟更低；注意设备选择与权限状态变化。
- 并发与资源
  - AbortController 与请求上下文确保竞态安全；定时器仅在需要时开启，避免无效开销。
- I/O 与内存
  - 云轨与缓冲区大小应与采样率/通道数匹配，避免过长缓冲导致内存压力。

## 故障排查指南
- 启动失败
  - 检查提供商配置（OpenAI API Key）与设备权限；查看日志中的错误名称/消息/约束字段。
- 转写异常
  - 区分中止类错误与云端错误；确认网络与配额状态。
- 在线优化异常
  - 关注健康度计数、降级时间、最后运行时间；必要时降低队列上限或延长回退间隔。
- 渲染层状态不一致
  - 确认事件归一化与窗口参数钳制逻辑；检查提交飞行/失败标记是否正确清除。

章节来源
- [sessionLifecycle.ts:69-106](file://src/preload/stt/orchestration/batch/infra/sessionLifecycle.ts#L69-L106)
- [scheduler.ts:75-80](file://src/preload/stt/orchestration/batch/infra/scheduler.ts#L75-L80)
- [refineRuntime.ts:213-231](file://src/preload/stt/orchestration/batch/refine/refineRuntime.ts#L213-L231)
- [SttSessionController.ts:213-233](file://src/renderer/application/controllers/SttSessionController.ts#L213-L233)

## 结论
本编排系统以“渲染层状态机 + 预加载编排 + 主进程桥接”为核心，既满足批量模式下的高吞吐与稳定性，又能在流式模式下提供低延迟体验。通过生命周期绑定、调度器、在线优化运行时与遥测体系，系统实现了事件驱动、异步处理与并发控制的有机结合。建议在实际部署中结合场景对窗口、VAD、队列与回退策略进行调优，并建立完善的监控与告警机制。

## 附录
- 扩展开发指导
  - 新增提供商：在客户端工厂中注册新提供商，确保错误映射与保留额度策略一致。
  - 新增运行时参数：在运行时配置解析与绑定中增加参数解析与应用逻辑。
  - 新增在线优化策略：在分析器/队列/回退定时器中扩展策略，注意健康度与遥测指标。
  - 新增事件：在事件处理器与遥测发射器中补充事件类型与指标。
- 配置参考
  - 批量模式：语言、提供商、腾讯执行模式、窗口秒数、VAD 参数、队列上限、回退间隔、右边缘保护、降级阈值等。
  - 流式模式：设备选择、授权状态、监听配置更新。