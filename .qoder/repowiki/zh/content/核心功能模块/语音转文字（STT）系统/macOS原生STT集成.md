# macOS原生STT集成

<cite>
**本文档引用的文件**
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [authProbe.ts](file://src/main/stt/macSpeech/authProbe.ts)
- [bridgeRuntime.ts](file://src/main/stt/macSpeech/bridgeRuntime.ts)
- [permissionWorkflow.ts](file://src/main/stt/macSpeech/permissionWorkflow.ts)
- [types.ts](file://src/main/stt/macSpeech/types.ts)
- [macSpeechBridgeUtils.ts](file://src/main/stt/macSpeechBridgeUtils.ts)
- [SpeechBridge.swift](file://src/main/stt/native/macos/SpeechBridge.swift)
- [SpeechBridgeAppController.swift](file://src/main/stt/native/macos/SpeechBridgeAppController.swift)
- [BridgeModels.swift](file://src/main/stt/native/macos/BridgeModels.swift)
- [BridgeAudioDevices.swift](file://src/main/stt/native/macos/BridgeAudioDevices.swift)
- [main.swift](file://src/main/stt/native/macos/main.swift)
- [registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [listMacAudioInputDevices.ts](file://src/main/stt/listMacAudioInputDevices.ts)
- [macSpeechHelperPaths.ts](file://src/main/stt/macSpeechHelperPaths.ts)
- [MacSpeechSttService.test.ts](file://src/main/stt/__test__/MacSpeechSttService.test.ts)
- [permissionWorkflow.test.ts](file://src/main/stt/__test__/permissionWorkflow.test.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向macOS原生语音转文本（STT）集成的技术文档，聚焦于MacSpeechSttService类的设计与实现，系统阐述以下主题：
- Speech.framework的封装与桥接运行时管理
- 权限状态管理与授权流程
- authProbe授权探测机制
- bridgeRuntime桥接运行时管理
- permissionWorkflow权限工作流
- Swift原生模块：SpeechBridge桥接类、AppController应用控制器与音频设备管理
- 权限检查流程、授权状态转换与错误处理策略
- 具体的代码示例路径、配置参数与调试技巧
- 常见权限问题的解决方案与性能优化建议

## 项目结构
该集成采用“主进程服务 + 原生辅助桥接程序”的双层架构：
- 主进程（Electron主进程）：负责权限预检、授权探测、桥接进程生命周期管理、事件转发与错误映射
- 原生辅助桥接程序（Swift）：直接调用Speech.framework与AVFoundation，负责音频采集、识别任务与消息输出

```mermaid
graph TB
subgraph "主进程"
A["MacSpeechSttService<br/>权限预检/授权探测/运行时管理"]
B["authProbe 授权探测"]
C["permissionWorkflow 权限工作流"]
D["bridgeRuntime 桥接运行时"]
E["registerMacSpeechSttIpc IPC注册"]
F["listMacAudioInputDevices 设备枚举"]
end
subgraph "原生桥接"
G["SpeechBridge.swift<br/>SFSpeech/AVAudioEngine"]
H["SpeechBridgeAppController.swift<br/>应用生命周期/授权"]
I["BridgeModels.swift<br/>命令行/消息模型"]
J["BridgeAudioDevices.swift<br/>音频设备管理"]
K["main.swift<br/>入口点"]
end
A --> B
A --> C
A --> D
E --> A
F --> A
D --> G
H --> G
I --> K
J --> G
```

**图表来源**
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [authProbe.ts:1-269](file://src/main/stt/macSpeech/authProbe.ts#L1-L269)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [bridgeRuntime.ts:1-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L1-L181)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)
- [SpeechBridge.swift:1-315](file://src/main/stt/native/macos/SpeechBridge.swift#L1-L315)
- [SpeechBridgeAppController.swift:1-234](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L1-L234)
- [BridgeModels.swift:1-77](file://src/main/stt/native/macos/BridgeModels.swift#L1-L77)
- [BridgeAudioDevices.swift:1-249](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L1-L249)
- [main.swift:1-14](file://src/main/stt/native/macos/main.swift#L1-L14)

**章节来源**
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)

## 核心组件
- MacSpeechSttService：主进程中的STT服务门面，统一管理权限预检、授权探测、桥接运行时启动/停止/更新配置
- authProbe：授权探测器，通过直接调用或以应用方式启动辅助桥接程序，读取JSON格式的授权状态
- permissionWorkflow：权限工作流，负责在启动前确保麦克风与语音识别权限已就绪，并处理不同架构下的授权策略差异
- bridgeRuntime：桥接运行时，负责spawn原生桥接程序、解析其标准输出消息、转发部分/最终文本与错误事件
- Swift原生模块：SpeechBridge负责SFSpeech/AVFoundation流水线；SpeechBridgeAppController负责应用生命周期与授权；BridgeAudioDevices负责音频设备发现与路由稳定

**章节来源**
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)

## 架构总览
下图展示从IPC请求到原生识别再到事件回传的完整流程。

```mermaid
sequenceDiagram
participant Renderer as "渲染进程"
participant IPC as "IPC处理器"
participant Service as "MacSpeechSttService"
participant Preflight as "权限工作流"
participant Probe as "授权探测"
participant Runtime as "桥接运行时"
participant Bridge as "原生桥接(SpeechBridge)"
Renderer->>IPC : 调用 start(config)
IPC->>Service : start(config)
Service->>Preflight : ensurePermissionReady()
Preflight->>Probe : probeAuthorizationStatus()
Probe-->>Preflight : 返回授权状态
Preflight-->>Service : 权限就绪/拒绝
Service->>Runtime : start(config, skipSpeechAuthCheck)
Runtime->>Bridge : spawn(桥接二进制/脚本)
Bridge-->>Runtime : 输出partial/final/error消息
Runtime-->>Service : onPartial/onFinal/onError
Service-->>Renderer : 广播partial/final/error
```

**图表来源**
- [registerMacSpeechSttIpc.ts:24-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L111)
- [MacSpeechSttService.ts:99-136](file://src/main/stt/MacSpeechSttService.ts#L99-L136)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)

## 详细组件分析

### MacSpeechSttService 类设计
- 角色定位：主进程门面，协调权限、探测与运行时
- 关键职责：
  - 获取与请求授权状态
  - 启动/停止/更新配置
  - 运行权限预检与授权探测
  - 将原生桥接输出事件转发给渲染层
- 设计要点：
  - 使用私有运行时实例与事件处理器，避免跨模块耦合
  - 对“speech未确定”状态进行二次探测，提升可靠性
  - 支持跳过语音授权检查的策略（特定架构与场景）

```mermaid
classDiagram
class MacSpeechSttService {
-handlers : SttEventHandlers
-runtime : MacSpeechBridgeRuntime
-permissionState : MacSpeechPermissionState
-probeLogState : MacSpeechProbeLogState
-authLogVerbose : boolean
+getAuthorizationStatus() Promise~MacosSttAuthorizationStatus~
+requestAuthorization() Promise~MacosSttAuthorizationStatus~
+start(config) Promise~void~
+stop() Promise~void~
+shutdown() Promise~void~
+updateConfig(config) Promise~void~
-runAuthorizationProbe()
-runPermissionPreflight()
-delay(ms) Promise~void~
}
class MacSpeechBridgeRuntime {
-process : ChildProcess
-suppressLogs : boolean
-hasReportedBridgeError : boolean
+isRunning() boolean
+start(config, skipSpeechAuthCheck) Promise~void~
+stop() Promise~void~
+shutdown() Promise~void~
+updateConfig(config) Promise~void~
-reportBridgeError(child, error) void
}
class SttEventHandlers {
+logger : Logger
+onPartial(text) void
+onFinal(text) void
+onError(error) void
}
MacSpeechSttService --> MacSpeechBridgeRuntime : "组合"
MacSpeechSttService --> SttEventHandlers : "依赖"
```

**图表来源**
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)
- [bridgeRuntime.ts:12-181](file://src/main/stt/macSpeech/bridgeRuntime.ts#L12-L181)
- [types.ts:5-22](file://src/main/stt/macSpeech/types.ts#L5-L22)

**章节来源**
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)

### 授权探测机制（authProbe）
- 目标：可靠获取麦克风与语音识别授权状态
- 策略：
  - 优先使用直接命令探测；若失败则尝试以应用方式启动辅助桥接程序
  - 记录身份签名与结果签名，避免重复日志
  - 解析标准输出中的JSON，提取麦克风/语音状态与授权布尔值
- 失败处理：stderr中非关键信息会被抑制，仅记录异常片段

```mermaid
flowchart TD
Start(["开始探测"]) --> Resolve["解析桥接命令/参数"]
Resolve --> SameIdentity{"同一身份?"}
SameIdentity --> |是| DirectProbe["直接探测"]
SameIdentity --> |否| AuthBridge["解析授权桥接"]
DirectProbe --> DirectResult{"探测成功?"}
DirectResult --> |是| LogDirect["记录直接探测结果"]
DirectResult --> |否| LaunchApp["以应用方式启动授权桥接"]
AuthBridge --> LaunchApp
LaunchApp --> AppResult{"返回JSON?"}
AppResult --> |是| LogApp["记录应用探测结果"]
AppResult --> |否| ReturnNull["返回空"]
LogDirect --> End(["结束"])
LogApp --> End
ReturnNull --> End
```

**图表来源**
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [authProbe.ts:137-246](file://src/main/stt/macSpeech/authProbe.ts#L137-L246)

**章节来源**
- [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- [authProbe.ts:137-246](file://src/main/stt/macSpeech/authProbe.ts#L137-L246)

### 权限工作流（permissionWorkflow）
- 目标：在启动识别前确保权限就绪，处理x64与arm64的差异化行为
- 关键逻辑：
  - 若初始探测已满足，直接标记就绪并根据架构决定是否跳过语音授权检查
  - 否则以应用方式启动授权桥接，等待退出码判断成功/失败
  - 在x64上对“speech未确定”做短暂延时后重探；在arm64上直接拒绝
  - 最终根据结果更新permissionState并抛出相应错误

```mermaid
flowchart TD
Start(["权限预检开始"]) --> InitialProbe["初始授权探测"]
InitialProbe --> Granted{"麦克风+语音已授权?"}
Granted --> |是| SetReady["标记permissionReady=true<br/>设置skipSpeechAuthCheck"]
Granted --> |否| ResolveAuthBridge["解析授权桥接命令"]
ResolveAuthBridge --> Launch["以应用方式启动授权桥接"]
Launch --> WaitExit["等待退出码"]
WaitExit --> ExitCode{"退出码"}
ExitCode --> |0| ReProbe["再次探测授权状态"]
ExitCode --> |信号| Retryable["抛出retryable错误"]
ExitCode --> |其他| Denied["抛出permission_denied错误"]
ReProbe --> ReGranted{"麦克风+语音已授权?"}
ReGranted --> |是| SetReady
ReGranted --> |否| Delay["x64延时后重探"]
Delay --> FinalProbe["最终探测"]
FinalProbe --> FinalGranted{"麦克风+语音已授权?"}
FinalGranted --> |是| SetReady
FinalGranted --> |否| Decision{"speech未确定?"}
Decision --> |x64| KeepReady["保持就绪并跳过检查"]
Decision --> |arm64| Deny["抛出permission_denied错误"]
SetReady --> End(["结束"])
KeepReady --> End
Deny --> End
Retryable --> End
Denied --> End
```

**图表来源**
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)

**章节来源**
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)

### 桥接运行时（bridgeRuntime）
- 职责：管理原生桥接进程生命周期，解析其输出消息，转发事件并处理错误
- 特性：
  - 标准输出按行解析，识别partial/final/error三类消息
  - 标准错误中过滤debug/warning，其余作为错误上报
  - 支持动态更新配置（如静默提交延迟），通过stdin发送JSON

```mermaid
sequenceDiagram
participant Runtime as "MacSpeechBridgeRuntime"
participant Child as "原生桥接进程"
Runtime->>Child : spawn(命令+参数)
Child-->>Runtime : stdout(多行文本)
Runtime->>Runtime : 行缓冲/逐行解析
Runtime-->>Runtime : 分发partial/final/error
Child-->>Runtime : stderr(错误/调试)
Runtime->>Runtime : 过滤调试信息
Runtime-->>Runtime : 错误映射与上报
Runtime->>Child : stdin写入配置(JSON)
```

**图表来源**
- [bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)

**章节来源**
- [bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)

### Swift原生模块

#### SpeechBridge桥接类
- 功能：封装SFSpeechRecognizer与AVAudioEngine，实现音频采集、单声道下混、部分/最终文本输出与错误映射
- 关键点：
  - 自动检测输入通道数并进行单声道下混，选择能量最高的通道
  - 通过定时器实现“静默超时即终态”的容错策略
  - 错误映射覆盖权限、网络、识别器等典型场景

```mermaid
classDiagram
class SpeechBridge {
-recognizer : SFSpeechRecognizer
-audioEngine : AVAudioEngine
-request : SFSpeechAudioBufferRecognitionRequest
-finalizeDelaySeconds : TimeInterval
-recognitionTask : SFSpeechRecognitionTask
-lastTranscript : String
-lastFinalTranscript : String
-hasFinal : Bool
-finalizeTimer : Timer
+start(deviceUID) throws
+stop()
+updateFinalizeDelay(seconds)
-buildMonoBuffer(buffer, format)
-scheduleFinalization()
-extractNewFinalText(text)
-mapError(error)
}
```

**图表来源**
- [SpeechBridge.swift:6-315](file://src/main/stt/native/macos/SpeechBridge.swift#L6-L315)

**章节来源**
- [SpeechBridge.swift:41-124](file://src/main/stt/native/macos/SpeechBridge.swift#L41-L124)
- [SpeechBridge.swift:126-210](file://src/main/stt/native/macos/SpeechBridge.swift#L126-L210)
- [SpeechBridge.swift:248-270](file://src/main/stt/native/macos/SpeechBridge.swift#L248-L270)

#### AppController应用控制器
- 功能：应用生命周期控制、麦克风与语音授权请求、启动识别桥接
- 关键点：
  - 在setup模式下一次性完成麦克风与语音授权
  - 在streaming模式下按需检查语音授权；x64跳过请求，arm64要求明确授权
  - 通过BridgeConfigChannel接收配置更新（静默超时）

```mermaid
sequenceDiagram
participant App as "NSApplication"
participant Controller as "SpeechBridgeAppDelegate"
participant Mic as "麦克风授权"
participant Speech as "语音授权"
App->>Controller : didFinishLaunching
Controller->>Mic : requestMicAuthorization
Mic-->>Controller : 授权结果
alt setup模式
Controller->>Speech : requestSpeechAuthorization
Speech-->>Controller : 授权结果
Controller-->>App : 退出
else streaming模式
Controller->>Speech : checkSpeechAuthorization
Speech-->>Controller : 授权结果/原因
Controller->>Controller : 根据架构决定是否跳过请求
Controller->>SpeechBridge : start(deviceUID)
end
```

**图表来源**
- [SpeechBridgeAppController.swift:32-81](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L32-L81)
- [SpeechBridgeAppController.swift:99-156](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L99-L156)
- [SpeechBridgeAppController.swift:179-204](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L179-L204)

**章节来源**
- [SpeechBridgeAppController.swift:32-81](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L32-L81)
- [SpeechBridgeAppController.swift:99-156](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L99-L156)
- [SpeechBridgeAppController.swift:179-204](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L179-L204)

#### 音频设备管理
- 功能：枚举系统输入设备、设置默认输入设备、稳定输入路由
- 关键点：
  - 通过CoreAudio查询系统设备列表，筛选具备输入通道的设备
  - 设置默认输入设备并轮询确认，超时后仍继续后续流程

**章节来源**
- [BridgeAudioDevices.swift:5-47](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L5-L47)
- [BridgeAudioDevices.swift:49-111](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L49-L111)
- [BridgeAudioDevices.swift:135-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L135-L150)

### IPC与设备枚举
- IPC注册：将start/stop/updateConfig/listDevices/authStatus/requestAuth等接口暴露给渲染层
- 设备枚举：优先调用原生桥接程序的设备列表功能，失败时回退到system_profiler

**章节来源**
- [registerMacSpeechSttIpc.ts:24-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L111)
- [listMacAudioInputDevices.ts:90-160](file://src/main/stt/listMacAudioInputDevices.ts#L90-L160)

## 依赖关系分析
- 主进程服务依赖：
  - 权限探测与工作流：authProbe、permissionWorkflow
  - 桥接运行时：bridgeRuntime
  - 工具函数：macSpeechBridgeUtils（命令解析、消息解析、错误归一化）
- 原生桥接依赖：
  - SpeechBridge与AppController共同构成识别与授权主流程
  - BridgeModels提供命令行参数与消息模型
  - BridgeAudioDevices提供设备管理能力
  - main.swift作为入口点，分派到授权状态打印、设备列表或应用运行

```mermaid
graph LR
Service["MacSpeechSttService"] --> Probe["authProbe"]
Service --> Preflight["permissionWorkflow"]
Service --> Runtime["bridgeRuntime"]
Runtime --> Utils["macSpeechBridgeUtils"]
Runtime --> Bridge["SpeechBridge"]
Bridge --> AppCtl["SpeechBridgeAppController"]
AppCtl --> Models["BridgeModels"]
AppCtl --> Audio["BridgeAudioDevices"]
Entry["main.swift"] --> AppCtl
```

**图表来源**
- [MacSpeechSttService.ts:13-15](file://src/main/stt/MacSpeechSttService.ts#L13-L15)
- [bridgeRuntime.ts:6](file://src/main/stt/macSpeech/bridgeRuntime.ts#L6)
- [macSpeechBridgeUtils.ts:72-106](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L106)
- [SpeechBridge.swift:1-5](file://src/main/stt/native/macos/SpeechBridge.swift#L1-L5)
- [SpeechBridgeAppController.swift:22-30](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L22-L30)
- [BridgeModels.swift:4-16](file://src/main/stt/native/macos/BridgeModels.swift#L4-L16)
- [BridgeAudioDevices.swift:1-5](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L1-L5)
- [main.swift:4](file://src/main/stt/native/macos/main.swift#L4)

**章节来源**
- [MacSpeechSttService.ts:13-15](file://src/main/stt/MacSpeechSttService.ts#L13-L15)
- [bridgeRuntime.ts:6](file://src/main/stt/macSpeech/bridgeRuntime.ts#L6)
- [macSpeechBridgeUtils.ts:72-106](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L106)

## 性能考虑
- 静默超时终态：通过finalizeDelaySeconds与定时器实现，避免长时间无语音导致的文本滞留
- 单声道下混：针对多声道输入自动选择能量最高的单通道，减少识别负担
- 日志抑制：运行时对调试/警告信息进行过滤，降低日志噪声
- 权限预检：在启动前完成授权，避免运行时因权限缺失而失败重试
- 设备路由稳定：设置默认输入设备后进行轮询确认，减少路由抖动

[本节为通用指导，无需具体文件来源]

## 故障排查指南
- 常见错误类型与映射：
  - 权限相关：映射为permission_denied
  - 网络不可用：映射为retryable（speech_service_network_unavailable）
  - 识别器错误：映射为retryable（speech_recognition_failed）
  - 其他：映射为retryable（speech_runtime_error）
- 授权状态不一致：
  - 若speech为not_determined且在arm64上，直接拒绝
  - 在x64上允许继续，但需确保后续授权流程正确
- 日志与调试：
  - 开启AUTH_LOG_VERBOSE环境变量以启用详细授权日志
  - 检查stderr中的非调试信息，关注错误片段
- IPC与设备：
  - 确认IPC通道已注册且平台为darwin
  - 设备枚举失败时回退到system_profiler，检查系统权限

**章节来源**
- [bridgeRuntime.ts:73-80](file://src/main/stt/macSpeech/bridgeRuntime.ts#L73-L80)
- [SpeechBridge.swift:229-246](file://src/main/stt/native/macos/SpeechBridge.swift#L229-L246)
- [permissionWorkflow.ts:164-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L164-L189)
- [MacSpeechSttService.test.ts:108-144](file://src/main/stt/__test__/MacSpeechSttService.test.ts#L108-L144)

## 结论
该macOS原生STT集成通过清晰的分层设计实现了从主进程到原生识别的无缝衔接：
- MacSpeechSttService统一协调权限、探测与运行时
- authProbe与permissionWorkflow确保授权状态可靠且符合架构差异
- bridgeRuntime负责进程生命周期与事件分发
- Swift原生模块直接利用Speech.framework，具备良好的稳定性与性能
- IPC层提供完整的设备枚举与授权状态查询能力

[本节为总结，无需具体文件来源]

## 附录

### 配置参数与环境变量
- 环境变量
  - MAC_SPEECH_STT_BINARY：指定原生桥接二进制路径
  - MAC_SPEECH_STT_APP：指定打包的.app路径，内部会拼接可执行文件
  - MAC_SPEECH_STT_SCRIPT：指定Swift脚本路径（默认使用内置脚本）
  - AUTH_LOG_VERBOSE：启用授权日志详细输出
- 命令行参数（由原生桥接解析）
  - --language：语言标识
  - --device-id：音频输入设备UID
  - --silence-ms：静默超时毫秒数
  - --setup：授权设置模式
  - --list-devices：列出输入设备
  - --auth-status：打印授权状态
  - --skip-speech-auth-check：跳过语音授权检查（用于streaming）

**章节来源**
- [macSpeechBridgeUtils.ts:72-98](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L98)
- [BridgeModels.swift:42-76](file://src/main/stt/native/macos/BridgeModels.swift#L42-L76)
- [main.swift:4-13](file://src/main/stt/native/macos/main.swift#L4-L13)

### 代码示例路径参考
- 权限预检与授权请求
  - [MacSpeechSttService.ts:69-97](file://src/main/stt/MacSpeechSttService.ts#L69-L97)
  - [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- 授权探测
  - [authProbe.ts:26-103](file://src/main/stt/macSpeech/authProbe.ts#L26-L103)
- 桥接运行时启动与事件分发
  - [bridgeRuntime.ts:23-130](file://src/main/stt/macSpeech/bridgeRuntime.ts#L23-L130)
- 原生识别启动与错误映射
  - [SpeechBridgeAppController.swift:62-81](file://src/main/stt/native/macos/SpeechBridgeAppController.swift#L62-L81)
  - [SpeechBridge.swift:229-246](file://src/main/stt/native/macos/SpeechBridge.swift#L229-L246)
- IPC注册与设备枚举
  - [registerMacSpeechSttIpc.ts:24-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L111)
  - [listMacAudioInputDevices.ts:90-160](file://src/main/stt/listMacAudioInputDevices.ts#L90-L160)

### 测试用例参考
- 事件转发与错误传播
  - [MacSpeechSttService.test.ts:88-144](file://src/main/stt/__test__/MacSpeechSttService.test.ts#L88-L144)
- 权限预检与架构差异
  - [MacSpeechSttService.test.ts:271-317](file://src/main/stt/__test__/MacSpeechSttService.test.ts#L271-L317)
  - [permissionWorkflow.test.ts:6-33](file://src/main/stt/__test__/permissionWorkflow.test.ts#L6-L33)