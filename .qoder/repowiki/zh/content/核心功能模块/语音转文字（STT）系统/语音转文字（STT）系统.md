# 语音转文字（STT）系统

<cite>
**本文引用的文件**
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [bridgeRuntime.ts](file://src/main/stt/macSpeech/bridgeRuntime.ts)
- [permissionWorkflow.ts](file://src/main/stt/macSpeech/permissionWorkflow.ts)
- [authProbe.ts](file://src/main/stt/macSpeech/authProbe.ts)
- [types.ts](file://src/main/stt/macSpeech/types.ts)
- [macSpeechBridgeUtils.ts](file://src/main/stt/macSpeechBridgeUtils.ts)
- [listMacAudioInputDevices.ts](file://src/main/stt/listMacAudioInputDevices.ts)
- [sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [sttEventHandlers.ts](file://src/preload/stt/api/sttEventHandlers.ts)
- [sttStateSync.ts](file://src/preload/stt/api/sttStateSync.ts)
- [sttIpcBridge.ts](file://src/preload/stt/api/sttIpcBridge.ts)
- [sttStreamingController.ts](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts)
- [types.ts](file://src/shared/stt/types.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本技术文档面向语音转文字（STT）系统，聚焦于 macOS 原生 Speech 框架集成、实时语音识别、权限与授权状态管理、配置更新与生命周期控制，以及预加载层（preload）的 STT API 设计与事件同步机制。文档同时覆盖音频输入设备枚举、桥接命令解析、错误归一化与日志策略，并提供运行时音频处理流程（含在线精炼、云跟踪与 VAD 状态机）的说明与优化建议。

## 项目结构
STT 子系统由“主进程桥接服务”和“预加载层 API”两部分组成：
- 主进程侧负责与 macOS 原生 Speech 桥接程序交互，封装权限探测、授权流程、子进程生命周期与事件派发。
- 预加载层负责向渲染层暴露统一的 STT API，进行事件监听绑定、状态同步与错误传播。

```mermaid
graph TB
subgraph "主进程"
A["MacSpeechSttService<br/>权限+授权+生命周期"]
B["MacSpeechBridgeRuntime<br/>子进程管理+事件解析"]
C["permissionWorkflow<br/>权限预检+授权工作流"]
D["authProbe<br/>授权状态探测"]
E["macSpeechBridgeUtils<br/>命令解析+消息解析"]
F["listMacAudioInputDevices<br/>设备枚举"]
end
subgraph "预加载层"
G["sttApi<br/>统一入口API"]
H["sttEventHandlers<br/>事件监听器集合"]
I["sttStateSync<br/>事件到API订阅映射"]
J["sttIpcBridge<br/>IPC封装"]
K["sttStreamingController<br/>macOS流式控制"]
end
subgraph "共享类型"
L["shared/stt/types<br/>Provider/Config/事件类型"]
end
G --> J
J --> A
A --> B
A --> C
C --> D
B --> E
G --> I
I --> H
G --> K
K --> J
A --> F
G --> L
A --> L
B --> L
C --> L
D --> L
E --> L
F --> L
```

图表来源
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [macSpeechBridgeUtils.ts:72-164](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L164)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [sttStateSync.ts:26-163](file://src/preload/stt/api/sttStateSync.ts#L26-L163)
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

章节来源
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [macSpeechBridgeUtils.ts:72-164](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L164)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

## 核心组件
- MacSpeechSttService：在主进程中封装 macOS 原生 Speech 桥接，提供授权状态查询、授权请求、启动/停止/关闭、配置更新等能力；内部协调权限预检与桥接运行时。
- MacSpeechBridgeRuntime：负责桥接二进制或脚本的子进程生命周期，解析 stdout/stderr 的 JSON 消息，派发 partial/final/error 事件，并对错误进行归一化上报。
- permissionWorkflow：实现权限预检与授权工作流，支持按需打开系统设置，处理不同架构下的授权策略差异。
- authProbe：对桥接程序进行授权状态探测，支持直接调用与通过应用包方式探测两种路径，并记录探针日志签名避免重复输出。
- macSpeechBridgeUtils：解析桥接命令与参数、解析桥接消息、归一化错误、构建桥接参数等。
- listMacAudioInputDevices：枚举 macOS 输入音频设备，优先使用内置辅助工具，失败时回退到 system_profiler。
- 预加载层 sttApi：统一对外 API，根据 provider 切换 batch 或 streaming 控制器，负责事件监听注册、状态同步与错误日志。
- sttEventHandlers/sttStateSync：事件监听器集合与订阅绑定，支持动态切换 provider 并重绑事件。
- sttIpcBridge/sttStreamingController：预加载层与主进程之间的 IPC 封装，提供 start/stop/update/list/auth 等操作。

章节来源
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [macSpeechBridgeUtils.ts:72-164](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L164)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [sttStateSync.ts:26-163](file://src/preload/stt/api/sttStateSync.ts#L26-L163)
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)

## 架构总览
下图展示从预加载层到主进程再到原生桥接的完整调用链，以及事件从主进程经 IPC 回传到预加载层的过程。

```mermaid
sequenceDiagram
participant Renderer as "渲染层"
participant Preload as "预加载层(sttApi)"
participant IPC as "IPC桥接(sttIpcBridge)"
participant Main as "主进程(MacSpeechSttService)"
participant Runtime as "运行时(MacSpeechBridgeRuntime)"
participant Bridge as "原生桥接"
Renderer->>Preload : 调用 startListening(config)
Preload->>IPC : ensureAudioAccess(provider, config)
IPC-->>Preload : 权限检查结果
Preload->>IPC : invoke STT_IPC_CHANNELS.start(config)
IPC->>Main : 转发 start(config)
Main->>Main : runPermissionPreflight()
Main->>Runtime : start(config, skipSpeechAuthCheck)
Runtime->>Bridge : 启动子进程并传参
Bridge-->>Runtime : stdout(JSON消息 : partial/final/error)
Runtime-->>Main : 分发事件
Main-->>Preload : 通过IPC通道转发事件
Preload-->>Renderer : 触发onPartial/onFinal/onError回调
```

图表来源
- [sttApi.ts:82-124](file://src/preload/stt/api/sttApi.ts#L82-L124)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
- [MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)
- [sttEventHandlers.ts:38-60](file://src/preload/stt/api/sttEventHandlers.ts#L38-L60)
- [sttStateSync.ts:82-97](file://src/preload/stt/api/sttStateSync.ts#L82-L97)

## 详细组件分析

### MacSpeechSttService 类实现原理
- 权限管理与授权状态检查
  - 提供 getAuthorizationStatus 与 requestAuthorization，内部通过授权探针与权限工作流确保麦克风与语音识别权限已授予；必要时打开系统设置引导用户授权。
  - 支持延迟重试以应对系统状态瞬态不一致。
- 配置更新与生命周期管理
  - start/stop/shutdown 生命周期方法分别对应启动、停止与静默关闭（抑制日志）。
  - updateConfig 仅在 macOS provider 下生效，用于向桥接进程发送配置更新（如静音自动提交时长）。
- 内部状态
  - permissionState 记录权限就绪状态与是否跳过流式阶段的语音授权检查。
  - probeLogState 用于去重日志输出，避免频繁重复日志刷屏。

```mermaid
classDiagram
class MacSpeechSttService {
-handlers : SttEventHandlers
-runtime : MacSpeechBridgeRuntime
-permissionState : MacSpeechPermissionState
-probeLogState : MacSpeechProbeLogState
-authLogVerbose : boolean
+getAuthorizationStatus() : Promise
+requestAuthorization() : Promise
+start(config?) : Promise
+stop() : Promise
+shutdown() : Promise
+updateConfig(config) : Promise
-runAuthorizationProbe() : Promise
-runPermissionPreflight() : Promise
}
class MacSpeechBridgeRuntime {
-process : ChildProcess
-suppressLogs : boolean
-hasReportedBridgeError : boolean
+isRunning() : boolean
+start(config, skipSpeechAuthCheck) : Promise
+stop() : Promise
+shutdown() : Promise
+updateConfig(config) : Promise
}
class PermissionWorkflow {
+ensurePermissionReady(input) : Promise
+requestAuthorizationViaWorkflow(input, getAuthStatus) : Promise
}
class AuthProbe {
+probeAuthorizationStatus(input) : Promise
}
MacSpeechSttService --> MacSpeechBridgeRuntime : "组合"
MacSpeechSttService --> PermissionWorkflow : "调用"
MacSpeechSttService --> AuthProbe : "调用"
```

图表来源
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [types.ts:5-22](file://src/main/stt/macSpeech/types.ts#L5-L22)

章节来源
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [types.ts:5-22](file://src/main/stt/macSpeech/types.ts#L5-L22)

### 预加载层 STT API 设计
- 统一入口与多 Provider 支持
  - createSttAPI 返回统一 API，内部根据 provider 切换 streaming 或 batch 控制器；macOS 使用 streaming 控制器，其他 provider 使用 batch 控制器。
- 事件处理器与状态同步
  - sttEventHandlers 提供 partial/final/error/level 的监听器集合；sttStateSync 将 provider 与事件监听绑定，支持动态切换 provider 时重新绑定。
- 错误处理与日志
  - 对 startListening 进行 try/catch 包裹，记录详细上下文（providerId、设备、模式等），并将错误归一化为 AppError 抛出。

```mermaid
flowchart TD
Start(["调用 startListening"]) --> CheckProvider["检查 provider"]
CheckProvider --> |macOS| UseStreaming["使用 streaming 控制器"]
CheckProvider --> |OpenAI/Tencent| UseBatch["使用 batch 控制器"]
UseStreaming --> EnsureAudio["ensureAudioAccess(provider, config)"]
EnsureAudio --> StartStreaming["streamingController.startListening(config)"]
UseBatch --> BatchPrepare["batchController.setProvider/setLanguage/setTencentExecution..."]
BatchPrepare --> EnsureAudio2["ensureAudioAccess(provider, config)"]
EnsureAudio2 --> StartBatch["batchController.start(config)"]
StartStreaming --> Listen["等待事件回调"]
StartBatch --> Listen
Listen --> Emit["通过 stateSync 分发到 onPartial/onFinal/onError"]
```

图表来源
- [sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [sttIpcBridge.ts:35-49](file://src/preload/stt/api/sttIpcBridge.ts#L35-L49)
- [sttStreamingController.ts:18-19](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L18-L19)
- [sttEventHandlers.ts:38-60](file://src/preload/stt/api/sttEventHandlers.ts#L38-L60)
- [sttStateSync.ts:82-97](file://src/preload/stt/api/sttStateSync.ts#L82-L97)

章节来源
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [sttStateSync.ts:26-163](file://src/preload/stt/api/sttStateSync.ts#L26-L163)
- [sttIpcBridge.ts:35-124](file://src/preload/stt/api/sttIpcBridge.ts#L35-L124)

### 运行时音频处理流程（在线精炼、云跟踪与 VAD 状态机）
- 在线精炼与云跟踪
  - 预加载层通过 stateSync 暴露 level 事件，其中包含 bufferedSeconds、cloudBufferedSeconds、waveformBins、speechActive 等指标，可用于前端 UX 与后端统计。
  - refine 字段指示在线精炼状态与补丁信息（降级/收紧/丢弃等），便于 UI 展示与策略调整。
- VAD 状态机
  - 配置中包含 VAD 相关字段（句子窗口、能量阈值、Silero 引擎等），用于句子窗口提交与连续流式场景的边界检测。
  - 在线精炼与云跟踪可与 VAD 协同：当检测到稳定片段时触发云端精炼，结合 refine.patch 进行局部修正。
- 流式处理与缓冲
  - 主进程通过 MacSpeechBridgeRuntime 解析桥接输出的 partial/final 文本，预加载层通过 IPC 与事件同步机制将增量文本及时反馈给渲染层。

```mermaid
flowchart TD
A["开始采集音频"] --> B["实时分析波形/能量"]
B --> C{"VAD判定"}
C --> |非活跃| D["累积静音/等待"]
C --> |活跃| E["进入句子窗口"]
E --> F["云端转写/在线精炼"]
F --> G{"稳定性/置信度评估"}
G --> |不稳定| H["保留/继续收集"]
G --> |稳定| I["提交最终片段"]
I --> J["更新 refine 状态"]
J --> K["推送 level 事件(含云跟踪)"]
D --> B
H --> B
```

图表来源
- [sttStateSync.ts:19-28](file://src/preload/stt/api/sttStateSync.ts#L19-L28)
- [types.ts:55-80](file://src/shared/stt/types.ts#L55-L80)

章节来源
- [sttStateSync.ts:19-28](file://src/preload/stt/api/sttStateSync.ts#L19-L28)
- [types.ts:55-80](file://src/shared/stt/types.ts#L55-L80)

## 依赖关系分析
- 组件耦合
  - MacSpeechSttService 与 MacSpeechBridgeRuntime 强耦合（组合关系），前者负责权限与生命周期，后者负责子进程与事件解析。
  - 预加载层通过 sttStreamingController 与 sttIpcBridge 间接依赖主进程，二者通过 STT_IPC_CHANNELS 通信。
- 外部依赖
  - macOS 原生桥接程序（二进制或 Swift 脚本），通过 macSpeechBridgeUtils 解析命令与参数。
  - 系统权限与设置页面（麦克风与语音识别隐私设置）。
- 循环依赖
  - 未发现循环依赖；各模块职责清晰，IPC 通道单向传递事件。

```mermaid
graph LR
PreAPI["sttApi.ts"] --> PreCtrl["sttStreamingController.ts"]
PreCtrl --> PreIPC["sttIpcBridge.ts"]
PreAPI --> PreSync["sttStateSync.ts"]
PreSync --> PreHandlers["sttEventHandlers.ts"]
MainSvc["MacSpeechSttService.ts"] --> Runtime["bridgeRuntime.ts"]
MainSvc --> Perm["permissionWorkflow.ts"]
Perm --> Probe["authProbe.ts"]
Runtime --> Utils["macSpeechBridgeUtils.ts"]
MainSvc --> Utils
MainSvc --> Devices["listMacAudioInputDevices.ts"]
```

图表来源
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [sttStateSync.ts:26-163](file://src/preload/stt/api/sttStateSync.ts#L26-L163)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [bridgeRuntime.ts:12-180](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L180)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [macSpeechBridgeUtils.ts:72-164](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L164)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)

章节来源
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)

## 性能考虑
- 日志与调试
  - 通过 AUTH_LOG_VERBOSE 环境变量控制授权探针与权限预检的日志级别，避免生产环境日志噪声。
- 子进程与 I/O
  - 桥接输出逐行解析，使用缓冲区合并多行输出，减少事件风暴；stderr 中的 debug/warning 会被过滤，降低噪音。
- 配置更新
  - updateConfig 仅在 macOS 下生效，且仅在存在 autoCommitSilenceMs 时才写入 stdin，避免无效写入。
- 设备枚举
  - 优先使用专用辅助工具，失败时回退 system_profiler，减少解析复杂度与冗余数据。
- VAD 与在线精炼
  - 建议结合 cloudBufferedSeconds 与 waveformBins 动态调节句子窗口与静音阈值，降低云端负载与网络抖动影响。

章节来源
- [MacSpeechSttService.ts:22-25](file://src/main/stt/MacSpeechSttService.ts#L22-L25)
- [bridgeRuntime.ts:48-84](file://src/main/stt/macSpeech/bridgeRuntime.ts#L48-L84)
- [macSpeechBridgeUtils.ts:152-164](file://src/main/stt/macSpeechBridgeUtils.ts#L152-L164)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [types.ts:55-80](file://src/shared/stt/types.ts#L55-L80)

## 故障排除指南
- 授权失败
  - 现象：startListening 抛出 permission_denied。
  - 排查：调用 requestAuthorization 打开系统设置；检查麦克风与语音识别隐私设置；确认权限预检返回值。
  - 参考
    - [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
    - [MacSpeechSttService.ts:69-97](file://src/main/stt/MacSpeechSttService.ts#L69-L97)
    - [permissionWorkflow.ts:194-215](file://src/main/stt/macSpeech/permissionWorkflow.ts#L194-L215)
- 桥接未配置
  - 现象：provider_not_configured。
  - 排查：检查 MAC_SPEECH_STT_BINARY/MAC_SPEECH_STT_APP/MAC_SPEECH_STT_SCRIPT 环境变量与脚本路径；确认 xcrun swift 可用。
  - 参考
    - [macSpeechBridgeUtils.ts:72-98](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L98)
- 桥接异常退出
  - 现象：bridge exited with error，onError 触发 retryable。
  - 排查：查看 stderr 日志与错误归一化；确认设备可用性与权限；必要时重启应用。
  - 参考
    - [bridgeRuntime.ts:112-129](file://src/main/stt/macSpeech/bridgeRuntime.ts#L112-L129)
    - [macSpeechBridgeUtils.ts:54-70](file://src/main/stt/macSpeechBridgeUtils.ts#L54-L70)
- 设备列表为空
  - 现象：listInputDevices 返回空数组。
  - 排查：确认辅助工具可用；回退 system_profiler；检查 CoreAudio 权限。
  - 参考
    - [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- 在线精炼与云跟踪异常
  - 现象：level 事件缺失或 refine 状态异常。
  - 排查：确认预加载层已订阅 onLevel；检查云端服务可用性与网络状况；核对句子窗口与静音阈值配置。
  - 参考
    - [sttStateSync.ts:19-28](file://src/preload/stt/api/sttStateSync.ts#L19-L28)
    - [types.ts:55-80](file://src/shared/stt/types.ts#L55-L80)

章节来源
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [MacSpeechSttService.ts:69-97](file://src/main/stt/MacSpeechSttService.ts#L69-L97)
- [permissionWorkflow.ts:194-215](file://src/main/stt/macSpeech/permissionWorkflow.ts#L194-L215)
- [bridgeRuntime.ts:112-129](file://src/main/stt/macSpeech/bridgeRuntime.ts#L112-L129)
- [macSpeechBridgeUtils.ts:54-98](file://src/main/stt/macSpeechBridgeUtils.ts#L54-L98)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [sttStateSync.ts:19-28](file://src/preload/stt/api/sttStateSync.ts#L19-L28)
- [types.ts:55-80](file://src/shared/stt/types.ts#L55-L80)

## 结论
该 STT 系统通过主进程桥接服务与预加载层 API 的清晰分工，实现了 macOS 原生 Speech 框架的深度集成与跨进程事件同步。权限预检、授权工作流与桥接运行时共同保障了稳定性与可维护性；预加载层的事件监听与状态同步机制使得渲染层能够以统一接口消费实时转写结果。结合 VAD、在线精炼与云跟踪，系统在准确性和用户体验方面具备良好扩展空间。

## 附录
- 关键配置项
  - AUTH_LOG_VERBOSE：启用授权探针与权限预检详细日志。
  - MAC_SPEECH_STT_BINARY/MAC_SPEECH_STT_APP/MAC_SPEECH_STT_SCRIPT：桥接程序或脚本路径解析。
  - OPENAI_API_KEY/BASE_URL/STT_MODEL：OpenAI 批处理 STT 的默认凭据与模型。
- 典型调用路径参考
  - 渲染层启动：sttApi.startListening → sttIpcBridge.startMacosListening → MacSpeechSttService.start → MacSpeechBridgeRuntime.start
  - 授权流程：MacSpeechSttService.requestAuthorization → permissionWorkflow.requestAuthorizationViaWorkflow → authProbe.probeAuthorizationStatus
  - 事件回传：MacSpeechBridgeRuntime.emit(partial/final/error) → sttEventHandlers → sttStateSync → 预加载层 onPartial/onFinal/onError

章节来源
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [MacSpeechSttService.ts:69-113](file://src/main/stt/MacSpeechSttService.ts#L69-L113)
- [bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)
- [permissionWorkflow.ts:194-215](file://src/main/stt/macSpeech/permissionWorkflow.ts#L194-L215)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)