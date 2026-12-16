# 语音转写IPC

<cite>
**本文引用的文件**   
- [src/main/stt/MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [src/main/stt/registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [src/main/stt/native/macos/SpeechBridge.swift](file://src/main/stt/native/macos/SpeechBridge.swift)
- [src/main/stt/native/macos/BridgeOutput.swift](file://src/main/stt/native/macos/BridgeOutput.swift)
- [src/main/stt/native/macos/main.swift](file://src/main/stt/native/macos/main.swift)
- [src/main/stt/macSpeech/bridgeRuntime.ts](file://src/main/stt/macSpeech/bridgeRuntime.ts)
- [src/preload/stt/api/sttIpcBridge.ts](file://src/preload/stt/api/sttIpcBridge.ts)
- [src/preload/stt/api/sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [src/preload/stt/api/sttStateSync.ts](file://src/preload/stt/api/sttStateSync.ts)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts)
- [src/shared/stt/ipc.ts](file://src/shared/stt/ipc.ts)
- [src/shared/stt/types.ts](file://src/shared/stt/types.ts)
- [src/preload/stt/config/resolver.ts](file://src/preload/stt/config/resolver.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本技术文档聚焦于面试官应用中“语音转写IPC通信”的实现与运行机制，围绕以下目标展开：
- 深入解释macOS原生STT（Speech.framework）与渲染进程之间的IPC协议、事件通知与数据流转。
- 详述实时转写状态同步、音频数据传输与事件回调处理。
- 阐明STT会话生命周期管理、状态变更通知与错误恢复策略。
- 提供STT API调用流程、参数配置与回调处理说明。
- 给出音频流实时传输、缓冲与延迟优化方案。
- 解释在面试官应用中的架构设计，包括多线程处理、内存管理与资源释放策略。

## 项目结构
该功能横跨主进程、辅助桥接进程与预加载（preload）层，形成“主进程服务 + 辅助桥进程 + 预加载API + 渲染层订阅”的完整链路。关键目录与文件如下：
- 主进程服务与IPC注册：负责启动/停止、权限检查、广播事件。
- 辅助桥接进程（Swift）：封装AVFoundation与Speech框架，输出JSON事件到stdout。
- 预加载API：封装权限确保、事件绑定、会话控制与配置更新。
- 共享类型与通道：统一事件名、输入输出数据结构与错误码。

```mermaid
graph TB
subgraph "主进程"
A["MacSpeechSttService<br/>服务封装"]
B["registerMacSpeechSttIpc<br/>IPC处理器注册"]
C["MacSpeechBridgeRuntime<br/>子进程运行时"]
end
subgraph "辅助桥接进程"
D["SpeechBridge.swift<br/>识别与音频管道"]
E["BridgeOutput.swift<br/>调试与JSON输出"]
F["main.swift<br/>入口"]
end
subgraph "预加载层"
G["sttApi.ts<br/>对外API"]
H["sttIpcBridge.ts<br/>IPC桥接"]
I["sttStateSync.ts<br/>事件同步"]
J["sttStreamingController.ts<br/>macOS流式控制"]
end
subgraph "共享"
K["ipc.ts<br/>IPC通道名"]
L["types.ts<br/>类型与错误模型"]
end
A --> C
B --> A
C --> D
D --> E
D --> F
G --> H
H --> B
I --> G
J --> H
K --> B
K --> H
L --> A
L --> G
```

**图表来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)
- [src/main/stt/native/macos/SpeechBridge.swift:6-315](file://src/main/stt/native/macos/SpeechBridge.swift#L6-L315)
- [src/main/stt/native/macos/BridgeOutput.swift:4-16](file://src/main/stt/native/macos/BridgeOutput.swift#L4-L16)
- [src/main/stt/native/macos/main.swift:4-13](file://src/main/stt/native/macos/main.swift#L4-L13)
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [src/preload/stt/api/sttIpcBridge.ts:51-125](file://src/preload/stt/api/sttIpcBridge.ts#L51-L125)
- [src/preload/stt/api/sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)
- [src/shared/stt/ipc.ts:3-13](file://src/shared/stt/ipc.ts#L3-L13)
- [src/shared/stt/types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

**章节来源**
- [src/shared/stt/ipc.ts:3-13](file://src/shared/stt/ipc.ts#L3-L13)
- [src/shared/stt/types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

## 核心组件
- 主进程服务封装：负责权限探测、授权请求、启动/停止/更新配置、事件广播。
- 子进程运行时：管理桥接进程生命周期、解析stdout/stderr、转发事件至主进程。
- 桥接进程（Swift）：使用AVFoundation与Speech框架构建音频引擎与识别任务，输出JSON事件。
- 预加载API：统一暴露start/stop/update/list等方法，确保权限，绑定事件，协调会话。
- 事件同步：根据当前Provider动态绑定/解绑事件监听，支持部分/最终文本与错误事件。
- 共享类型与通道：统一事件名、输入输出数据结构、错误码与Provider枚举。

**章节来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)
- [src/main/stt/native/macos/SpeechBridge.swift:6-315](file://src/main/stt/native/macos/SpeechBridge.swift#L6-L315)
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [src/preload/stt/api/sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)
- [src/shared/stt/types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

## 架构总览
下图展示从渲染层发起调用，经由预加载API、IPC通道、主进程服务，到辅助桥接进程进行实时识别与事件回传的完整流程。

```mermaid
sequenceDiagram
participant Renderer as "渲染层"
participant Preload as "预加载API(sttApi)"
participant IPC as "IPC通道(ipcRenderer/ipcMain)"
participant Main as "主进程服务(MacSpeechSttService)"
participant Runtime as "子进程运行时(MacSpeechBridgeRuntime)"
participant Bridge as "桥接进程(SpeechBridge)"
Renderer->>Preload : 调用 startListening(config)
Preload->>IPC : ensureAudioAccess(provider, config)
IPC-->>Preload : 权限状态/请求结果
Preload->>IPC : invoke STT_IPC_CHANNELS.start(config)
IPC->>Main : ipcMain.handle(start)
Main->>Runtime : service.start(config)
Runtime->>Bridge : spawn 并传递参数
Bridge-->>Runtime : stdout(JSON事件 partial/final/error)
Runtime-->>Main : 解析事件并广播
Main-->>IPC : webContents.send(channel, payload)
IPC-->>Preload : 监听并触发回调
Preload-->>Renderer : 触发 onPartial/onFinal/onError
```

**图表来源**
- [src/preload/stt/api/sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [src/preload/stt/api/sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
- [src/main/stt/registerMacSpeechSttIpc.ts:33-48](file://src/main/stt/registerMacSpeechSttIpc.ts#L33-L48)
- [src/main/stt/MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [src/main/stt/macSpeech/bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)
- [src/main/stt/native/macos/SpeechBridge.swift:80-106](file://src/main/stt/native/macos/SpeechBridge.swift#L80-L106)

## 详细组件分析

### 主进程服务封装：MacSpeechSttService
- 职责：封装macOS Speech桥接运行时，提供授权状态查询、授权请求、启动/停止/更新配置等方法；内部维护权限状态与探针日志状态。
- 关键点：
  - 启动前执行权限预检，必要时引导用户前往系统设置。
  - 对Speech授权状态进行二次探测以缓解瞬时未决状态。
  - 将事件通过回调转发给注册的事件处理器（主进程广播）。

```mermaid
classDiagram
class MacSpeechSttService {
-handlers : SttEventHandlers
-runtime : MacSpeechBridgeRuntime
-permissionState : MacSpeechPermissionState
-probeLogState : MacSpeechProbeLogState
+getAuthorizationStatus() Promise~MacosSttAuthorizationStatus~
+requestAuthorization() Promise~MacosSttAuthorizationStatus~
+start(config) Promise~void~
+stop() Promise~void~
+shutdown() Promise~void~
+updateConfig(config) Promise~void~
}
class MacSpeechBridgeRuntime {
-process : ChildProcess
+isRunning() boolean
+start(config, skipSpeechAuth) Promise~void~
+stop() Promise~void~
+shutdown() Promise~void~
+updateConfig(config) Promise~void~
}
MacSpeechSttService --> MacSpeechBridgeRuntime : "组合"
```

**图表来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)

**章节来源**
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)

### 主进程IPC注册：registerMacSpeechSttIpc
- 职责：注册所有STT相关的IPC处理器，将服务事件广播到所有BrowserWindow的webContents。
- 关键点：
  - start/stop/updateConfig/listDevices/authStatus/requestAuth等通道均在此注册。
  - 日志记录调用参数与设备/语言信息，便于问题定位。
  - 返回可调用的停止/关闭/授权查询/请求方法，供上层控制。

```mermaid
flowchart TD
Start(["注册IPC"]) --> Handlers["注册处理器<br/>start/stop/updateConfig/listDevices/authStatus/requestAuth"]
Handlers --> Broadcast["事件广播到所有窗口"]
Broadcast --> Ready(["就绪"])
```

**图表来源**
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)

**章节来源**
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)

### 子进程运行时：MacSpeechBridgeRuntime
- 职责：管理桥接进程生命周期，解析stdout/stderr，转发事件与错误。
- 关键点：
  - 使用spawn启动桥接进程，标准输入/输出/错误分别处理。
  - stdout按行解析JSON事件（partial/final/error），派发到主进程。
  - stderr中非调试/警告类内容作为错误上报；进程退出码非0时也上报错误。
  - 支持向stdin发送配置更新（如静默自动提交延迟）。

```mermaid
flowchart TD
Spawn["spawn 桥接进程"] --> Stdout["监听 stdout 行解析"]
Spawn --> Stderr["监听 stderr 错误收集"]
Spawn --> Exit["监听 exit 码"]
Stdout --> |partial| OnPartial["派发 onPartial"]
Stdout --> |final| OnFinal["派发 onFinal"]
Stdout --> |error| OnError["派发 onError"]
Stderr --> |异常| OnError
Exit --> |非0| OnError
```

**图表来源**
- [src/main/stt/macSpeech/bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)
- [src/main/stt/macSpeech/bridgeRuntime.ts:146-162](file://src/main/stt/macSpeech/bridgeRuntime.ts#L146-L162)

**章节来源**
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)

### 桥接进程（Swift）：SpeechBridge
- 职责：使用AVFoundation与Speech框架建立音频引擎与识别任务，输出JSON事件到stdout。
- 关键点：
  - 支持单声道降混与最佳通道选择，降低多声道带来的复杂度。
  - 通过定时器实现“无活动自动提交”，避免长时间中间态。
  - 错误映射：将底层错误映射为统一的错误码与原因，便于上层处理。
  - 输出调试信息到stderr，JSON事件到stdout。

```mermaid
classDiagram
class SpeechBridge {
-recognizer : SFSpeechRecognizer
-audioEngine : AVAudioEngine
-request : SFSpeechAudioBufferRecognitionRequest
-recognitionTask : SFSpeechRecognitionTask
-finalizeTimer : Timer
+start(deviceUID) void
+stop() void
+updateFinalizeDelay(seconds) void
}
```

**图表来源**
- [src/main/stt/native/macos/SpeechBridge.swift:6-315](file://src/main/stt/native/macos/SpeechBridge.swift#L6-L315)

**章节来源**
- [src/main/stt/native/macos/SpeechBridge.swift:41-124](file://src/main/stt/native/macos/SpeechBridge.swift#L41-L124)
- [src/main/stt/native/macos/SpeechBridge.swift:212-246](file://src/main/stt/native/macos/SpeechBridge.swift#L212-L246)
- [src/main/stt/native/macos/BridgeOutput.swift:4-16](file://src/main/stt/native/macos/BridgeOutput.swift#L4-L16)
- [src/main/stt/native/macos/main.swift:4-13](file://src/main/stt/native/macos/main.swift#L4-L13)

### 预加载API：sttApi
- 职责：对外暴露统一的STT API，负责权限确保、事件绑定、会话控制与Provider切换。
- 关键点：
  - Provider切换时若正在监听则延后生效，避免会话中断。
  - 对macOS直接委托流式控制器，对其他Provider走批处理控制器。
  - 记录详细的日志快照，便于问题诊断。
  - 提供onPartial/onFinal/onError/onLevel等事件订阅接口。

```mermaid
flowchart TD
Call["调用 startListening"] --> CheckProvider{"Provider == macOS?"}
CheckProvider -- 是 --> StreamStart["委托流式控制器 startListening"]
CheckProvider -- 否 --> BatchStart["批处理控制器 start"]
BatchStart --> EnsurePerm["ensureAudioAccess"]
EnsurePerm --> StartOk["开始监听"]
StreamStart --> StartOk
```

**图表来源**
- [src/preload/stt/api/sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)

**章节来源**
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)

### 预加载IPC桥接：sttIpcBridge
- 职责：封装权限确保逻辑与IPC调用，屏蔽平台差异与错误码归一化。
- 关键点：
  - 对macOS仅需麦克风权限；对其他Provider根据是否指定设备决定麦克风或屏幕权限。
  - start/stop/updateConfig/listDevices/authStatus/requestAuth等方法统一封装invoke调用。
  - 对错误进行归一化，优先提取code/message并映射为统一错误码。

**章节来源**
- [src/preload/stt/api/sttIpcBridge.ts:15-125](file://src/preload/stt/api/sttIpcBridge.ts#L15-L125)

### 事件同步：sttStateSync
- 职责：将Provider事件与预加载监听者绑定，支持动态Provider切换与去绑定。
- 关键点：
  - 维护四个集合：部分文本、最终文本、错误、音量级别（可选）。
  - setProvider时自动重新绑定对应Provider的事件监听。
  - 提供onPartial/onFinal/onError/onLevel订阅接口，返回取消函数。

**章节来源**
- [src/preload/stt/api/sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)

### 流式控制器：sttStreamingController
- 职责：封装macOS流式STT的启动/停止/更新配置/设备列表/授权状态与请求。
- 关键点：
  - 直接委托sttIpcBridge中的同名方法。
  - 用于预加载API在macOS Provider下的统一入口。

**章节来源**
- [src/preload/stt/orchestration/streaming/sttStreamingController.ts:17-39](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L39)

### 共享类型与IPC通道
- IPC通道：统一定义start/stop/updateConfig/authStatus/requestAuth/listDevices/partial/final/error等通道名。
- 类型：统一Provider枚举、输入设备、授权状态、监听配置、事件载荷与错误模型。

**章节来源**
- [src/shared/stt/ipc.ts:3-13](file://src/shared/stt/ipc.ts#L3-L13)
- [src/shared/stt/types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

## 依赖关系分析
- 组件耦合：
  - 预加载API依赖IPC桥接与事件同步；事件同步再依赖具体Provider的事件处理器。
  - 主进程服务依赖子进程运行时；运行时依赖桥接进程。
  - 共享类型贯穿三层，保证数据结构一致。
- 外部依赖：
  - Electron IPC（ipcMain/ipcRenderer）、Node child_process、macOS Speech/AVFoundation框架。
- 潜在循环依赖：
  - 当前结构清晰，无明显循环依赖；IPC通道名集中定义，避免字符串漂移。

```mermaid
graph LR
Preload["sttApi.ts"] --> IPCB["sttIpcBridge.ts"]
IPCB --> IPCReg["registerMacSpeechSttIpc.ts"]
IPCReg --> Service["MacSpeechSttService.ts"]
Service --> Runtime["bridgeRuntime.ts"]
Runtime --> Bridge["SpeechBridge.swift"]
Preload --> StateSync["sttStateSync.ts"]
StateSync --> IPCB
IPCReg --> IPCCh["ipc.ts"]
Preload --> Types["types.ts"]
Service --> Types
Runtime --> Types
```

**图表来源**
- [src/preload/stt/api/sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [src/preload/stt/api/sttIpcBridge.ts:51-125](file://src/preload/stt/api/sttIpcBridge.ts#L51-L125)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)
- [src/main/stt/MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [src/main/stt/macSpeech/bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)
- [src/main/stt/native/macos/SpeechBridge.swift:6-315](file://src/main/stt/native/macos/SpeechBridge.swift#L6-L315)
- [src/preload/stt/api/sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)
- [src/shared/stt/ipc.ts:3-13](file://src/shared/stt/ipc.ts#L3-L13)
- [src/shared/stt/types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

**章节来源**
- [src/shared/stt/ipc.ts:3-13](file://src/shared/stt/ipc.ts#L3-L13)
- [src/shared/stt/types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

## 性能考量
- 实时性与延迟：
  - 桥接进程采用固定tap缓冲大小，结合定时器“无活动自动提交”减少等待时间。
  - 预加载层通过事件同步与流式控制器降低跨进程调用开销。
- 音频格式与带宽：
  - 默认采样率、通道数与块大小在预加载配置中统一设定，避免频繁切换。
  - 多声道自动降混至单声道，减少后续处理复杂度。
- 资源管理：
  - 子进程退出时主动kill，stderr非调试/警告内容才视为错误，避免噪音干扰。
  - 会话停止时清理定时器、移除tap、取消识别任务，防止资源泄漏。
- 可观测性：
  - 桥接进程输出调试信息到stderr，stdout输出JSON事件，便于日志采集与分析。

**章节来源**
- [src/main/stt/native/macos/SpeechBridge.swift:68-75](file://src/main/stt/native/macos/SpeechBridge.swift#L68-L75)
- [src/main/stt/native/macos/SpeechBridge.swift:248-270](file://src/main/stt/native/macos/SpeechBridge.swift#L248-L270)
- [src/main/stt/macSpeech/bridgeRuntime.ts:109-129](file://src/main/stt/macSpeech/bridgeRuntime.ts#L109-L129)
- [src/preload/stt/config/resolver.ts:6-11](file://src/preload/stt/config/resolver.ts#L6-L11)

## 故障排查指南
- 常见错误码与含义：
  - permission_denied：麦克风或语音识别权限未授权。
  - retryable：网络或识别失败，建议重试。
  - provider_not_configured：当前平台不支持或未正确配置Provider。
- 排查步骤：
  - 在预加载层捕获错误后，优先检查授权状态；若未授权，引导用户前往系统设置。
  - 查看主进程日志中对stdout/stderr的记录，定位桥接进程异常。
  - 若为非0退出码，确认桥接进程命令与参数是否正确。
- 回收与恢复：
  - 子进程异常退出时，主进程将上报错误并尝试终止子进程。
  - 重新启动时，先执行权限预检，再启动识别任务。

**章节来源**
- [src/main/stt/native/macos/SpeechBridge.swift:229-246](file://src/main/stt/native/macos/SpeechBridge.swift#L229-L246)
- [src/main/stt/macSpeech/bridgeRuntime.ts:164-179](file://src/main/stt/macSpeech/bridgeRuntime.ts#L164-L179)
- [src/preload/stt/api/sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)

## 结论
该IPC体系通过“主进程服务 + 子进程桥接 + 预加载API + 渲染层订阅”的分层设计，实现了macOS原生STT在面试官应用中的稳定运行。其优势在于：
- 明确的事件边界与错误模型，便于快速定位问题。
- 统一的配置与类型定义，降低跨层耦合。
- 严格的资源管理与日志输出，保障生产可用性。
建议在后续迭代中持续完善事件粒度与性能监控，进一步提升实时性与稳定性。

## 附录
- 配置项与默认值参考：
  - 默认采样率、通道数、块大小与捕获模式在预加载配置中统一设定。
- 数据结构参考：
  - 输入设备、授权状态、监听配置、事件载荷与错误模型在共享类型中统一定义。

**章节来源**
- [src/preload/stt/config/resolver.ts:6-24](file://src/preload/stt/config/resolver.ts#L6-L24)
- [src/shared/stt/types.ts:26-200](file://src/shared/stt/types.ts#L26-L200)