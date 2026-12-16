# STT服务层

<cite>
**本文引用的文件**
- [src/main/stt/MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [src/main/stt/registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [src/main/stt/macSpeech/bridgeRuntime.ts](file://src/main/stt/macSpeech/bridgeRuntime.ts)
- [src/preload/stt/api/sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [src/preload/stt/api/sttIpcBridge.ts](file://src/preload/stt/api/sttIpcBridge.ts)
- [src/preload/stt/api/sttEventHandlers.ts](file://src/preload/stt/api/sttEventHandlers.ts)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts)
- [src/preload/stt/orchestration/batch/controller/batchController.ts](file://src/preload/stt/orchestration/batch/controller/batchController.ts)
- [src/preload/stt/orchestration/batch/infra/buffer.ts](file://src/preload/stt/orchestration/batch/infra/buffer.ts)
- [src/preload/stt/runtime/online/vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [src/shared/stt/types.ts](file://src/shared/stt/types.ts)
- [src/shared/stt/sttTuningConfig.ts](file://src/shared/stt/sttTuningConfig.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向AI面试官项目的STT（语音转文本）服务层，系统性梳理实时流式与批量转写两大路径的架构设计、数据流与控制流，覆盖事件处理器、运行时配置与状态管理、语音活动检测（VAD）、音频缓冲、结果处理与错误恢复，并给出性能优化、延迟控制与质量保障方法，以及配置项、调试工具与故障排除建议。

## 项目结构
STT服务层横跨主进程与预加载（preload）两层：
- 主进程负责macOS原生Speech框架桥接与IPC事件广播，确保权限与授权状态管理、子进程生命周期与错误上报。
- 预加载层负责渲染层API封装、事件监听与转发、批量转写调度、在线VAD状态机、音频缓冲与重采样统计、遥测与调试输出。

```mermaid
graph TB
subgraph "主进程"
A["MacSpeechSttService<br/>服务封装与权限检查"]
B["MacSpeechBridgeRuntime<br/>子进程桥接与事件解析"]
C["registerMacSpeechSttIpc<br/>IPC注册与广播"]
end
subgraph "预加载层"
D["sttApi<br/>对外API与控制器装配"]
E["sttStreamingController<br/>macOS流式控制"]
F["batchController<br/>批量转写编排"]
G["buffer<br/>音频缓冲与快照"]
H["vadStateMachine<br/>在线VAD状态机"]
I["sttEventHandlers<br/>事件派发与监听"]
J["sttIpcBridge<br/>权限与IPC桥接"]
end
A --> B
C --> A
D --> E
D --> F
E --> J
F --> G
F --> H
F --> I
J --> C
```

**图表来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [src/preload/stt/orchestration/batch/controller/batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [src/preload/stt/orchestration/batch/infra/buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [src/preload/stt/runtime/online/vadStateMachine.ts:57-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L196)
- [src/preload/stt/api/sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [src/preload/stt/api/sttIpcBridge.ts:15-125](file://src/preload/stt/api/sttIpcBridge.ts#L15-L125)

**章节来源**
- [src/main/stt/MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [src/main/stt/macSpeech/bridgeRuntime.ts:1-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L1-L181)
- [src/preload/stt/api/sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [src/preload/stt/api/sttIpcBridge.ts:1-125](file://src/preload/stt/api/sttIpcBridge.ts#L1-L125)
- [src/preload/stt/api/sttEventHandlers.ts:1-134](file://src/preload/stt/api/sttEventHandlers.ts#L1-L134)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [src/preload/stt/orchestration/batch/controller/batchController.ts:1-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L1-L491)
- [src/preload/stt/orchestration/batch/infra/buffer.ts:1-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L1-L194)
- [src/preload/stt/runtime/online/vadStateMachine.ts:1-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L1-L197)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [src/shared/stt/sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)

## 核心组件
- macOS原生流式STT服务封装：负责权限探测、授权请求、启动/停止/更新配置、子进程桥接与事件转发。
- 预加载STT API：统一对外暴露start/stop/listen等接口，按provider路由到流式或批量控制器。
- 批量转写控制器：负责音频采集、缓冲、在线VAD、窗口提交、云端重采样与遥测、错误映射与退避。
- 在线VAD状态机：根据能量/模型引擎驱动的帧级判断，生成连续语音片段并支持合并间隙。
- 音频缓冲：按采样率/通道限制裁剪，支持尾部快照与VAD统计。
- 事件处理器：集中派发partial/final/error/level事件，兼容macOS IPC事件绑定。
- IPC桥接：统一封装麦克风/屏幕权限请求与错误归一化。

**章节来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [src/preload/stt/orchestration/batch/controller/batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [src/preload/stt/runtime/online/vadStateMachine.ts:57-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L196)
- [src/preload/stt/orchestration/batch/infra/buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [src/preload/stt/api/sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [src/preload/stt/api/sttIpcBridge.ts:15-125](file://src/preload/stt/api/sttIpcBridge.ts#L15-L125)

## 架构总览
STT服务层采用“主进程桥接 + 预加载编排”的分层设计：
- 主进程通过子进程承载macOS Speech桥接，解析stdout/stderr消息，将partial/final/error事件广播至所有窗口。
- 预加载层在渲染进程中聚合事件、协调批量与流式两条路径，维护运行时状态、VAD与缓冲，并通过IPC桥接进行权限与设备列表查询。

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant P as "预加载API(sttApi)"
participant S as "流式控制器(sttStreamingController)"
participant M as "主进程(macOS STT)"
participant BR as "桥接运行时(BridgeRuntime)"
participant W as "窗口(广播)"
R->>P : 调用 startListening()
P->>S : startListening(config)
S->>M : ipc invoke start(config)
M->>BR : spawn 桥接进程
BR-->>M : 解析输出行 -> partial/final/error
M-->>W : 广播 STT_IPC_CHANNELS.partial/final/error
W-->>P : ipcRenderer.on(...)
P-->>R : 触发 onPartial/onFinal/onError
```

**图表来源**
- [src/preload/stt/api/sttApi.ts:82-124](file://src/preload/stt/api/sttApi.ts#L82-L124)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts:18-19](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L18-L19)
- [src/main/stt/registerMacSpeechSttIpc.ts:33-42](file://src/main/stt/registerMacSpeechSttIpc.ts#L33-L42)
- [src/main/stt/macSpeech/bridgeRuntime.ts:48-84](file://src/main/stt/macSpeech/bridgeRuntime.ts#L48-L84)
- [src/preload/stt/api/sttEventHandlers.ts:90-118](file://src/preload/stt/api/sttEventHandlers.ts#L90-L118)

## 详细组件分析

### 实时流式路径（macOS）
- 权限与授权：封装授权状态探测、延时重试、打开系统设置引导；支持跳过Speech授权检查以适配流式场景。
- 子进程桥接：解析stdout逐行消息，区分partial/final/error；stderr异常归一化并上报；进程退出码非零时发出可重试错误。
- 预加载控制：通过IPC桥接发起start/stop/updateConfig/listDevices/authStatus/requestAuth；事件通过ipcRenderer订阅。

```mermaid
classDiagram
class MacSpeechSttService {
-handlers
-runtime
-permissionState
-probeLogState
+getAuthorizationStatus()
+requestAuthorization()
+start(config)
+stop()
+shutdown()
+updateConfig(config)
}
class MacSpeechBridgeRuntime {
-process
-suppressLogs
-hasReportedBridgeError
+isRunning()
+start(config, skipSpeechAuthCheck)
+stop()
+shutdown()
+updateConfig(config)
-reportBridgeError(child, error)
}
class registerMacSpeechSttIpc {
+start()
+stop()
+shutdown()
+getAuthorizationStatus()
+requestAuthorization()
}
MacSpeechSttService --> MacSpeechBridgeRuntime : "组合"
registerMacSpeechSttIpc --> MacSpeechSttService : "IPC调用"
```

**图表来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)

**章节来源**
- [src/main/stt/MacSpeechSttService.ts:49-97](file://src/main/stt/MacSpeechSttService.ts#L49-L97)
- [src/main/stt/macSpeech/bridgeRuntime.ts:23-162](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L162)
- [src/main/stt/registerMacSpeechSttIpc.ts:33-102](file://src/main/stt/registerMacSpeechSttIpc.ts#L33-L102)
- [src/preload/stt/api/sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)

### 批量转写路径（OpenAI/Tencent ASR）
- 控制器装配：创建缓冲区、在线VAD、云轨波形bin、遥测发射器、批处理调度器、细化运行时与会话生命周期绑定。
- 采集与处理：接收PCM块，去陈旧/陈旧截止保护，写入缓冲与云轨，触发在线VAD，按句窗策略提交与重采样统计。
- 提交与预览：支持即时提交、清空、预览与调试细化；支持腾讯ASR BYOK执行模式与凭据注入。
- 错误映射：对OpenAI错误进行映射，支持中止类错误识别与可重试判定。

```mermaid
flowchart TD
Start(["开始转写"]) --> Init["初始化缓冲/在线VAD/云轨/遥测"]
Init --> Capture["采集PCM块"]
Capture --> Guard{"陈旧/截止保护"}
Guard --> |是| Drop["丢弃"]
Guard --> |否| Append["追加到缓冲与云轨"]
Append --> VAD["在线VAD处理"]
VAD --> Segment{"产生语音片段?"}
Segment --> |否| Loop["继续采集"]
Segment --> |是| Commit["句窗提交/调度"]
Commit --> Refine["细化任务队列/定时器"]
Refine --> Telemetry["遥测上报"]
Telemetry --> Loop
Loop --> Stop{"停止?"}
Stop --> |否| Capture
Stop --> |是| Cleanup["清理/重置状态"]
Cleanup --> End(["结束"])
```

**图表来源**
- [src/preload/stt/orchestration/batch/controller/batchController.ts:330-461](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L330-L461)
- [src/preload/stt/orchestration/batch/infra/buffer.ts:43-111](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L43-L111)
- [src/preload/stt/runtime/online/vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)

**章节来源**
- [src/preload/stt/orchestration/batch/controller/batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [src/preload/stt/orchestration/batch/infra/buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [src/preload/stt/runtime/online/vadStateMachine.ts:57-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L196)

### 事件处理器与状态同步
- 事件派发：维护partial/final/error/level监听集合，支持macOS IPC事件绑定（partial/final/error）。
- 状态同步：预加载API将事件转发到渲染层，提供onPartial/onFinal/onError/onLevel回调注册。

```mermaid
sequenceDiagram
participant BR as "BridgeRuntime"
participant M as "MacSpeechSttService"
participant IPC as "IPC广播"
participant EH as "sttEventHandlers"
participant API as "sttApi"
BR->>M : 解析消息 partial/final/error
M-->>IPC : broadcast STT_IPC_CHANNELS.*
IPC-->>EH : ipcRenderer.on(...)
EH-->>API : emitPartial/emitFinal/emitError/emitLevel
API-->>渲染层 : 回调触发
```

**图表来源**
- [src/main/stt/macSpeech/bridgeRuntime.ts:69-80](file://src/main/stt/macSpeech/bridgeRuntime.ts#L69-L80)
- [src/main/stt/MacSpeechSttService.ts:44-47](file://src/main/stt/MacSpeechSttService.ts#L44-L47)
- [src/preload/stt/api/sttEventHandlers.ts:38-60](file://src/preload/stt/api/sttEventHandlers.ts#L38-L60)
- [src/preload/stt/api/sttApi.ts:265-270](file://src/preload/stt/api/sttApi.ts#L265-L270)

**章节来源**
- [src/preload/stt/api/sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [src/preload/stt/api/sttApi.ts:265-270](file://src/preload/stt/api/sttApi.ts#L265-L270)

### 运行时配置与状态管理
- 共享类型：统一定义provider标识、输入设备、监听配置、段落与事件类型、流式会话接口等。
- 调优配置：提供默认值与边界约束，支持运行时归一化与参数范围校准。
- 状态字段：包括缓冲秒数、云轨版本、波形bin、细化健康状态、重采样统计等，用于遥测与诊断。

```mermaid
classDiagram
class SttTuningConfig {
+energyGateEnabled
+windowingEnabled
+sileroRefineEnabled
+captureWindowSec
+rightEdgeProtectionSec
+preRollMs
+hangoverMs
+mergeGapMs
+minSpeechMs
+eventDrivenEnabled
+adaptiveGateEnabled
+sendRefineWaitMs
+fallbackIntervalSec
+refineSliceSec
+minUnrefinedSec
+maxQueuePending
+degradeFailThreshold
+recoverProbeSec
+patchHighlightMs
+showRefineDiagnostics
}
class SttProviderId {
<<enumeration>>
+macos
+openai
+tencent-asr
}
```

**图表来源**
- [src/shared/stt/sttTuningConfig.ts:3-24](file://src/shared/stt/sttTuningConfig.ts#L3-L24)
- [src/shared/stt/sttTuningConfig.ts:47-68](file://src/shared/stt/sttTuningConfig.ts#L47-L68)
- [src/shared/stt/types.ts](file://src/shared/stt/types.ts#L9)

**章节来源**
- [src/shared/stt/types.ts:48-113](file://src/shared/stt/types.ts#L48-L113)
- [src/shared/stt/sttTuningConfig.ts:98-195](file://src/shared/stt/sttTuningConfig.ts#L98-L195)

## 依赖关系分析
- 组件内聚与耦合
  - 预加载API对流式/批量控制器存在装配依赖，但通过接口抽象隔离具体实现细节。
  - 批量控制器内部通过缓冲、VAD、调度器、细化运行时等模块协作，保持高内聚低耦合。
- 外部依赖与集成点
  - 主进程依赖macOS Speech桥接二进制与系统权限；预加载依赖Electron IPC与音频采集会话。
- 循环依赖
  - 未发现直接循环依赖；事件通过IPC单向广播，避免环路。

```mermaid
graph LR
STTAPI["sttApi.ts"] --> STRC["sttStreamingController.ts"]
STTAPI --> BCTRL["batchController.ts"]
BCTRL --> BUF["buffer.ts"]
BCTRL --> VAD["vadStateMachine.ts"]
STRC --> IPCB["sttIpcBridge.ts"]
IPCB --> REG["registerMacSpeechSttIpc.ts"]
REG --> MSVC["MacSpeechSttService.ts"]
MSVC --> BRRT["bridgeRuntime.ts"]
```

**图表来源**
- [src/preload/stt/api/sttApi.ts:57-69](file://src/preload/stt/api/sttApi.ts#L57-L69)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [src/preload/stt/orchestration/batch/controller/batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [src/preload/stt/orchestration/batch/infra/buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [src/preload/stt/runtime/online/vadStateMachine.ts:57-196](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L196)
- [src/preload/stt/api/sttIpcBridge.ts:15-125](file://src/preload/stt/api/sttIpcBridge.ts#L15-L125)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)

**章节来源**
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [src/preload/stt/orchestration/batch/controller/batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)

## 性能考量
- 延迟控制
  - 在线VAD参数（hangoverMs、mergeGapMs、preRollMs）直接影响停顿感知与提交时机，需结合场景调优。
  - 批量路径通过句窗大小与发送等待时间（sendRefineWaitMs）平衡延迟与准确性。
- CPU与内存优化
  - 缓冲区最大秒数限制与样本裁剪，避免长时间累积导致内存压力。
  - 重采样统计与云轨波形bin计算仅在必要时触发，减少额外开销。
- 质量保证
  - 能量门控与自适应门控配合使用，降低误触发；句窗VAD统计辅助提交决策。
  - 细化运行时具备退化阈值与恢复探测，防止持续失败影响体验。
- 调优建议
  - 默认调优参数已覆盖常见场景；可通过运行时配置接口动态调整。
  - 开启细化诊断（showRefineDiagnostics）辅助定位问题，生产环境建议关闭。

[本节为通用性能指导，不直接分析具体文件]

## 故障排除指南
- 常见错误与恢复
  - 权限不足：麦克风或Speech授权未授予，优先尝试打开系统设置页面；若仍失败，返回对应错误码。
  - 桥接进程异常：stderr异常会被归一化并上报；进程非零退出码触发可重试错误。
  - 中止类错误：对特定错误进行识别并中断当前操作，避免无效重试。
- 调试工具
  - 启用授权日志开关（AUTH_LOG_VERBOSE）查看探针与授权流程细节。
  - 使用细化诊断开关输出更详细的遥测与分析日志。
  - 通过onLevel回调观察缓冲秒数、云轨版本、波形bin与细化状态，辅助定位问题。
- 排障步骤
  - 确认平台为macOS且桥接二进制可用。
  - 检查麦克风与Speech授权状态，必要时重新请求。
  - 关注错误码与错误消息，结合日志定位根因。
  - 对于批量转写，检查句窗配置与VAD统计，确认提交策略符合预期。

**章节来源**
- [src/main/stt/MacSpeechSttService.ts:121-136](file://src/main/stt/MacSpeechSttService.ts#L121-L136)
- [src/main/stt/macSpeech/bridgeRuntime.ts:164-179](file://src/main/stt/macSpeech/bridgeRuntime.ts#L164-L179)
- [src/preload/stt/api/sttIpcBridge.ts:15-49](file://src/preload/stt/api/sttIpcBridge.ts#L15-L49)
- [src/shared/stt/sttTuningConfig.ts:190-195](file://src/shared/stt/sttTuningConfig.ts#L190-L195)

## 结论
STT服务层通过清晰的分层与模块化设计，实现了从主进程桥接到预加载编排的完整链路。实时流式路径依托macOS原生能力与严格的权限管理，批量路径则通过在线VAD、句窗提交与细化运行时实现高质量与低延迟的兼顾。配套的事件系统、遥测与调优配置为稳定性与可运维性提供了坚实基础。

[本节为总结性内容，不直接分析具体文件]

## 附录

### API与事件定义（摘要）
- 提供商选择与切换：setProvider/getProvider
- 生命周期：startListening/stopListening
- 批量特有：commitWindowNow/clearWindowNow/previewWindowAudio/debugRefineWindowNow
- 配置更新：updateConfig（macOS）
- 设备与授权：listInputDevices/getMacosAuthorizationStatus/requestMacosAuthorization
- 事件监听：onPartial/onFinal/onError/onLevel

**章节来源**
- [src/preload/stt/api/sttApi.ts:72-270](file://src/preload/stt/api/sttApi.ts#L72-L270)
- [src/shared/stt/types.ts:184-200](file://src/shared/stt/types.ts#L184-L200)

### 配置项与默认值（摘要）
- 调优配置（部分关键项）
  - captureWindowSec：句窗大小（默认60秒）
  - hangoverMs：停顿容忍（默认360ms）
  - preRollMs：前滚时间（默认280ms）
  - mergeGapMs：合并间隙（默认300ms）
  - sendRefineWaitMs：发送等待（默认550ms）
  - fallbackIntervalSec：退避间隔（默认4秒）
  - refineSliceSec：细化切片（默认5秒）
  - minUnrefinedSec：最小未细化（默认1.5秒）
  - maxQueuePending：最大待处理（默认24）
  - degradeFailThreshold：退化阈值（默认3）
  - recoverProbeSec：恢复探测（默认30秒）
  - patchHighlightMs：补丁高亮（默认900ms）
  - showRefineDiagnostics：显示细化诊断（默认false）

**章节来源**
- [src/shared/stt/sttTuningConfig.ts:47-68](file://src/shared/stt/sttTuningConfig.ts#L47-L68)
- [src/shared/stt/sttTuningConfig.ts:98-195](file://src/shared/stt/sttTuningConfig.ts#L98-L195)