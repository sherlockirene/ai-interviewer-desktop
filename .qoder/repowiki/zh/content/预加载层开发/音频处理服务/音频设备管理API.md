# 音频设备管理API

<cite>
**本文引用的文件**
- [audioDevicesAPI.ts](file://src/preload/audio/audioDevicesAPI.ts)
- [listAudioInputDevices.ts](file://src/lib/audio/devices/listAudioInputDevices.ts)
- [SystemAudioInput.ts](file://src/preload/audio/SystemAudioInput.ts)
- [audioStreamSources.ts](file://src/preload/audio/audioStreamSources.ts)
- [pcm16Processor.ts](file://src/preload/audio/worklets/pcm16Processor.ts)
- [types.ts](file://src/shared/audio/types.ts)
- [BridgeAudioDevices.swift](file://src/main/stt/native/macos/BridgeAudioDevices.swift)
- [listMacAudioInputDevices.ts](file://src/main/stt/listMacAudioInputDevices.ts)
- [registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [permissionWorkflow.ts](file://src/main/stt/macSpeech/permissionWorkflow.ts)
- [macSpeechBridgeUtils.ts](file://src/main/stt/macSpeechBridgeUtils.ts)
- [types.ts](file://src/shared/stt/types.ts)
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
本技术文档围绕AI面试官项目的音频设备管理API展开，重点说明以下方面：
- 音频设备枚举、设备选择与设备状态监控的实现机制
- audioDevicesAPI的接口设计、设备权限处理与跨平台兼容策略
- macOS音频输入设备列表获取、设备属性查询与设备变更监听的具体实现
- 设备ID管理、采样率适配与通道数配置的代码路径
- 设备权限申请、设备可用性检查与设备故障恢复的解决方案

## 项目结构
音频设备管理涉及渲染进程侧的API封装、共享类型定义，以及主进程侧针对不同平台的设备发现与权限处理逻辑。整体结构如下：

```mermaid
graph TB
subgraph "渲染进程(preload)"
AD["audioDevicesAPI.ts"]
SAI["SystemAudioInput.ts"]
ASS["audioStreamSources.ts"]
W16["pcm16Processor.ts"]
LAT["types.ts(共享音频)"]
end
subgraph "主进程(main)"
LMI["listMacAudioInputDevices.ts"]
RIPC["registerMacSpeechSttIpc.ts"]
MSS["MacSpeechSttService.ts"]
PW["permissionWorkflow.ts"]
MBU["macSpeechBridgeUtils.ts"]
BAD["BridgeAudioDevices.swift"]
STTTypes["types.ts(共享STT)"]
end
AD --> |"枚举设备"| LAT
SAI --> |"捕获音频流"| ASS
ASS --> |"系统/设备流"| SAI
SAI --> |"AudioWorklet处理器"| W16
RIPC --> |"IPC通道"| MSS
MSS --> |"权限预检/授权"| PW
MSS --> |"设备列表"| LMI
LMI --> |"CoreAudio查询"| BAD
RIPC --> |"设备列表/授权状态"| STTTypes
```

图表来源
- [audioDevicesAPI.ts:1-25](file://src/preload/audio/audioDevicesAPI.ts#L1-L25)
- [SystemAudioInput.ts:1-343](file://src/preload/audio/SystemAudioInput.ts#L1-L343)
- [audioStreamSources.ts:1-69](file://src/preload/audio/audioStreamSources.ts#L1-L69)
- [pcm16Processor.ts:1-49](file://src/preload/audio/worklets/pcm16Processor.ts#L1-L49)
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [macSpeechBridgeUtils.ts:1-165](file://src/main/stt/macSpeechBridgeUtils.ts#L1-L165)
- [BridgeAudioDevices.swift:1-249](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L1-L249)
- [types.ts:1-31](file://src/shared/audio/types.ts#L1-L31)
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

章节来源
- [audioDevicesAPI.ts:1-25](file://src/preload/audio/audioDevicesAPI.ts#L1-L25)
- [listAudioInputDevices.ts:1-33](file://src/lib/audio/devices/listAudioInputDevices.ts#L1-L33)
- [SystemAudioInput.ts:1-343](file://src/preload/audio/SystemAudioInput.ts#L1-L343)
- [audioStreamSources.ts:1-69](file://src/preload/audio/audioStreamSources.ts#L1-L69)
- [pcm16Processor.ts:1-49](file://src/preload/audio/worklets/pcm16Processor.ts#L1-L49)
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [macSpeechBridgeUtils.ts:1-165](file://src/main/stt/macSpeechBridgeUtils.ts#L1-L165)
- [BridgeAudioDevices.swift:1-249](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L1-L249)
- [types.ts:1-31](file://src/shared/audio/types.ts#L1-L31)
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

## 核心组件
- 渲染进程侧设备枚举API：通过navigator.mediaDevices枚举设备，并在preload中进行过滤与格式化，供UI选择。
- 系统/设备音频输入管线：支持“系统音频”和“设备音频”两种模式，统一输出PCM16音频块。
- 主进程侧macOS设备列表与权限：提供设备列表查询、默认输入设备切换、权限预检与授权流程。
- 共享类型：统一音频格式、设备选项、STT配置等类型定义。

章节来源
- [audioDevicesAPI.ts:9-24](file://src/preload/audio/audioDevicesAPI.ts#L9-L24)
- [listAudioInputDevices.ts:14-32](file://src/lib/audio/devices/listAudioInputDevices.ts#L14-L32)
- [SystemAudioInput.ts:38-342](file://src/preload/audio/SystemAudioInput.ts#L38-L342)
- [audioStreamSources.ts:4-68](file://src/preload/audio/audioStreamSources.ts#L4-L68)
- [types.ts:15-30](file://src/shared/audio/types.ts#L15-L30)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [BridgeAudioDevices.swift:5-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L5-L150)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)

## 架构总览
渲染进程通过audioDevicesAPI获取设备列表；SystemAudioInput根据配置选择系统或设备音频源，使用AudioWorklet或ScriptProcessor将浮点音频转换为PCM16并按帧切片输出。主进程通过IPC提供macOS设备列表与授权状态，必要时执行权限预检与授权流程。

```mermaid
sequenceDiagram
participant UI as "渲染进程UI"
participant API as "audioDevicesAPI"
participant NW as "navigator.mediaDevices"
participant FMT as "listAudioInputDevices"
participant SEL as "用户选择设备"
UI->>API : 调用 listInputDevices()
API->>NW : enumerateDevices()
NW-->>API : 设备数组
API->>FMT : 过滤/规范化设备
FMT-->>API : AudioInputDevice[]
API-->>UI : 返回设备列表
UI->>SEL : 用户选择deviceId
```

图表来源
- [audioDevicesAPI.ts:11-22](file://src/preload/audio/audioDevicesAPI.ts#L11-L22)
- [listAudioInputDevices.ts:14-32](file://src/lib/audio/devices/listAudioInputDevices.ts#L14-L32)

章节来源
- [audioDevicesAPI.ts:9-24](file://src/preload/audio/audioDevicesAPI.ts#L9-L24)
- [listAudioInputDevices.ts:14-32](file://src/lib/audio/devices/listAudioInputDevices.ts#L14-L32)

## 详细组件分析

### 组件A：渲染进程设备枚举API（audioDevicesAPI）
- 功能：封装设备枚举，过滤出音频输入设备并返回标准化结构。
- 关键点：
  - 使用navigator.mediaDevices.enumerateDevices()获取原始设备列表
  - 通过listAudioInputDevices过滤kind为audioinput且存在deviceId的条目
  - 对无label的设备生成序号占位标签
  - 错误统一格式化后抛出

```mermaid
flowchart TD
Start(["进入 listInputDevices"]) --> CheckEnum["检测 enumerateDevices 是否可用"]
CheckEnum --> |不可用| ThrowErr["抛出错误"]
CheckEnum --> |可用| Enum["调用 enumerateDevices()"]
Enum --> Filter["过滤 kind='audioinput' 且 deviceId 存在"]
Filter --> Normalize["为无 label 的设备生成占位名"]
Normalize --> Return["返回标准化设备数组"]
ThrowErr --> End(["结束"])
Return --> End
```

图表来源
- [audioDevicesAPI.ts:11-22](file://src/preload/audio/audioDevicesAPI.ts#L11-L22)
- [listAudioInputDevices.ts:14-32](file://src/lib/audio/devices/listAudioInputDevices.ts#L14-L32)

章节来源
- [audioDevicesAPI.ts:9-24](file://src/preload/audio/audioDevicesAPI.ts#L9-L24)
- [listAudioInputDevices.ts:14-32](file://src/lib/audio/devices/listAudioInputDevices.ts#L14-L32)

### 组件B：系统/设备音频输入管线（SystemAudioInput）
- 功能：统一系统音频与设备音频的采集与PCM16输出，支持AudioWorklet优先、ScriptProcessor降级。
- 关键点：
  - 支持mode为'system'或'device'
  - 根据配置设置sampleRate，使用AudioContext创建节点链
  - AudioWorklet处理器将Float32输入转换为Int16交错缓冲区
  - 提供onData订阅、stop释放资源、discardPendingAudio丢弃待处理音频
  - 内部缓冲按emitChunkFrames聚合PCM块并逐块回调

```mermaid
classDiagram
class SystemAudioInput {
+onData(listener)
+offData(listener)
+start(config)
+stop()
+discardPendingAudio()
-mediaStream
-audioContext
-processor
-workletNode
-gainNode
-sourceNode
-currentSource
-emitChunkFrames
-pcmBuffer
}
class AudioInput {
<<interface>>
+start(config)
+stop()
+onData(listener)
+offData(listener)
}
SystemAudioInput ..|> AudioInput
```

图表来源
- [SystemAudioInput.ts:38-342](file://src/preload/audio/SystemAudioInput.ts#L38-L342)
- [pcm16Processor.ts:15-49](file://src/preload/audio/worklets/pcm16Processor.ts#L15-L49)
- [audioStreamSources.ts:4-68](file://src/preload/audio/audioStreamSources.ts#L4-L68)
- [types.ts:15-30](file://src/shared/audio/types.ts#L15-L30)

章节来源
- [SystemAudioInput.ts:38-342](file://src/preload/audio/SystemAudioInput.ts#L38-L342)
- [pcm16Processor.ts:15-49](file://src/preload/audio/worklets/pcm16Processor.ts#L15-L49)
- [audioStreamSources.ts:4-68](file://src/preload/audio/audioStreamSources.ts#L4-L68)
- [types.ts:15-30](file://src/shared/audio/types.ts#L15-L30)

### 组件C：macOS设备列表与默认路由（BridgeAudioDevices.swift）
- 功能：通过CoreAudio查询系统输入设备、设置默认输入设备、稳定输入路由。
- 关键点：
  - 列表：遍历kAudioHardwarePropertyDevices，过滤有输入通道的设备，提取UID与名称
  - 设置默认：通过kAudioHardwarePropertyDefaultInputDevice设置
  - 稳定路由：轮询当前默认设备UID，达到目标或超时后返回

```mermaid
flowchart TD
LStart["listInputDevices()"] --> GetIDs["查询系统设备ID列表"]
GetIDs --> ForEach{"遍历每个设备"}
ForEach --> HasIn{"是否具备输入通道"}
HasIn --> |否| Next["下一个设备"]
HasIn --> |是| GetUID["读取设备UID"]
GetUID --> GetName["读取设备名称"]
GetName --> Push["加入结果数组"]
Push --> Next
Next --> |完成| LEnd["返回设备列表"]
subgraph "设置默认输入设备"
S1["解析设备ID列表"] --> Find["查找匹配UID的设备"]
Find --> SetProp["设置 kAudioHardwarePropertyDefaultInputDevice"]
SetProp --> S2["返回/抛错"]
end
subgraph "稳定输入路由"
C1["循环查询当前默认UID"] --> Match{"与目标UID一致?"}
Match --> |是| Done["返回"]
Match --> |否| Sleep["短暂休眠"] --> C1
end
```

图表来源
- [BridgeAudioDevices.swift:5-47](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L5-L47)
- [BridgeAudioDevices.swift:49-111](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L49-L111)
- [BridgeAudioDevices.swift:113-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L113-L150)

章节来源
- [BridgeAudioDevices.swift:5-47](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L5-L47)
- [BridgeAudioDevices.swift:49-111](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L49-L111)
- [BridgeAudioDevices.swift:113-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L113-L150)

### 组件D：主进程设备列表与IPC桥接（listMacAudioInputDevices.ts 与 registerMacSpeechSttIpc.ts）
- 功能：提供macOS设备列表查询与授权状态、请求授权的IPC接口；在非Darwin平台返回空列表与未知状态。
- 关键点：
  - 优先尝试自定义SpeechSttHelper二进制，否则回退到system_profiler
  - IPC通道：STT_IPC_CHANNELS.listDevices、STT_IPC_CHANNELS.authStatus、STT_IPC_CHANNELS.requestAuth
  - MacSpeechSttService封装权限预检、授权与运行时控制

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant I as "registerMacSpeechSttIpc"
participant S as "MacSpeechSttService"
participant L as "listMacAudioInputDevices"
participant B as "BridgeAudioDevices.swift"
R->>I : ipcMain.handle(listDevices)
I->>L : listMacAudioInputDevices()
alt 使用辅助二进制
L->>B : 读取设备列表
B-->>L : 设备数组
else 回退 system_profiler
L-->>I : 设备数组
end
I-->>R : 返回设备列表
R->>I : ipcMain.handle(authStatus/requestAuth)
I->>S : 调用服务方法
S-->>I : 授权状态/结果
I-->>R : 返回授权状态
```

图表来源
- [registerMacSpeechSttIpc.ts:64-102](file://src/main/stt/registerMacSpeechSttIpc.ts#L64-L102)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [MacSpeechSttService.ts:49-97](file://src/main/stt/MacSpeechSttService.ts#L49-L97)
- [BridgeAudioDevices.swift:5-47](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L5-L47)

章节来源
- [registerMacSpeechSttIpc.ts:64-102](file://src/main/stt/registerMacSpeechSttIpc.ts#L64-L102)
- [listMacAudioInputDevices.ts:90-159](file://src/main/stt/listMacAudioInputDevices.ts#L90-L159)
- [MacSpeechSttService.ts:49-97](file://src/main/stt/MacSpeechSttService.ts#L49-L97)

### 组件E：权限处理与授权流程（permissionWorkflow.ts 与 macSpeechBridgeUtils.ts）
- 功能：确保麦克风与语音识别权限已授予；若未满足则引导用户打开系统设置；对不同架构（如x64）做特殊处理。
- 关键点：
  - resolveAuthBridge解析授权桥命令与参数
  - ensurePermissionReady执行预检并等待授权生效
  - requestAuthorizationViaWorkflow在失败时打开系统隐私设置页面
  - normalizeBridgeError将异常归一化为应用错误码

```mermaid
flowchart TD
PStart["ensurePermissionReady()"] --> Probe["probeAuthorizationStatus()"]
Probe --> Granted{"麦克风+语音已授权?"}
Granted --> |是| Ready["标记permissionReady=true"]
Granted --> |否| Resolve["resolveAuthBridge()"]
Resolve --> Spawn["spawn授权桥进程"]
Spawn --> ExitCode{"退出码=0?"}
ExitCode --> |是| FinalProbe["最终probeAuthorizationStatus()"]
FinalProbe --> Verified{"再次确认授权?"}
Verified --> |是| Ready
Verified --> |否| Deny["抛出 permission_denied"]
ExitCode --> |否| Sig{"是否有信号?"}
Sig --> |是| Retry["抛出 retryable"]
Sig --> |否| Deny
```

图表来源
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [macSpeechBridgeUtils.ts:72-98](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L98)
- [macSpeechBridgeUtils.ts:54-70](file://src/main/stt/macSpeechBridgeUtils.ts#L54-L70)

章节来源
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [macSpeechBridgeUtils.ts:72-98](file://src/main/stt/macSpeechBridgeUtils.ts#L72-L98)
- [macSpeechBridgeUtils.ts:54-70](file://src/main/stt/macSpeechBridgeUtils.ts#L54-L70)

## 依赖关系分析
- 渲染进程依赖共享类型与本地工作流，不直接访问系统API
- 主进程负责平台特定能力（CoreAudio、系统隐私设置），并通过IPC暴露给渲染进程
- SystemAudioInput依赖AudioWorklet与Web Audio API，提供稳定的PCM16输出

```mermaid
graph LR
AD["audioDevicesAPI.ts"] --> LAT["shared/audio/types.ts"]
AD --> LID["listAudioInputDevices.ts"]
SAI["SystemAudioInput.ts"] --> ASS["audioStreamSources.ts"]
SAI --> W16["pcm16Processor.ts"]
RIPC["registerMacSpeechSttIpc.ts"] --> MSS["MacSpeechSttService.ts"]
MSS --> PW["permissionWorkflow.ts"]
MSS --> LMI["listMacAudioInputDevices.ts"]
LMI --> BAD["BridgeAudioDevices.swift"]
RIPC --> STTTypes["shared/stt/types.ts"]
```

图表来源
- [audioDevicesAPI.ts:3](file://src/preload/audio/audioDevicesAPI.ts#L3)
- [listAudioInputDevices.ts:2](file://src/lib/audio/devices/listAudioInputDevices.ts#L2)
- [SystemAudioInput.ts:14-21](file://src/preload/audio/SystemAudioInput.ts#L14-L21)
- [audioStreamSources.ts:2](file://src/preload/audio/audioStreamSources.ts#L2)
- [pcm16Processor.ts:2](file://src/preload/audio/worklets/pcm16Processor.ts#L2)
- [registerMacSpeechSttIpc.ts:12-13](file://src/main/stt/registerMacSpeechSttIpc.ts#L12-L13)
- [MacSpeechSttService.ts:14-15](file://src/main/stt/MacSpeechSttService.ts#L14-L15)
- [permissionWorkflow.ts:6](file://src/main/stt/macSpeech/permissionWorkflow.ts#L6)
- [listMacAudioInputDevices.ts:7](file://src/main/stt/listMacAudioInputDevices.ts#L7)
- [BridgeAudioDevices.swift:2](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L2)
- [types.ts:2](file://src/shared/stt/types.ts#L2)

章节来源
- [audioDevicesAPI.ts:3](file://src/preload/audio/audioDevicesAPI.ts#L3)
- [listAudioInputDevices.ts:2](file://src/lib/audio/devices/listAudioInputDevices.ts#L2)
- [SystemAudioInput.ts:14-21](file://src/preload/audio/SystemAudioInput.ts#L14-L21)
- [audioStreamSources.ts:2](file://src/preload/audio/audioStreamSources.ts#L2)
- [pcm16Processor.ts:2](file://src/preload/audio/worklets/pcm16Processor.ts#L2)
- [registerMacSpeechSttIpc.ts:12-13](file://src/main/stt/registerMacSpeechSttIpc.ts#L12-L13)
- [MacSpeechSttService.ts:14-15](file://src/main/stt/MacSpeechSttService.ts#L14-L15)
- [permissionWorkflow.ts:6](file://src/main/stt/macSpeech/permissionWorkflow.ts#L6)
- [listMacAudioInputDevices.ts:7](file://src/main/stt/listMacAudioInputDevices.ts#L7)
- [BridgeAudioDevices.swift:2](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L2)
- [types.ts:2](file://src/shared/stt/types.ts#L2)

## 性能考量
- AudioWorklet优先：在可用时使用AudioWorklet减少主线程压力，提升PCM16转换效率
- 帧聚合：通过emitChunkFrames控制每块PCM帧数量，平衡延迟与内存占用
- 降级策略：AudioWorklet加载失败时回退ScriptProcessor，保证功能可用
- 设备切换稳定性：设置默认输入设备后进行多次轮询确认，避免路由不稳定导致的无声或切换失败

章节来源
- [SystemAudioInput.ts:90-174](file://src/preload/audio/SystemAudioInput.ts#L90-L174)
- [SystemAudioInput.ts:176-224](file://src/preload/audio/SystemAudioInput.ts#L176-L224)
- [BridgeAudioDevices.swift:135-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L135-L150)

## 故障排查指南
- 设备枚举失败
  - 检查navigator.mediaDevices是否存在
  - 确认formatPreloadError后的错误信息
  - 参考路径：[audioDevicesAPI.ts:12-21](file://src/preload/audio/audioDevicesAPI.ts#L12-L21)
- 系统音频捕获失败
  - desktopCapturer或getDisplayMedia不可用时会抛错
  - 参考路径：[audioStreamSources.ts:55-57](file://src/preload/audio/audioStreamSources.ts#L55-L57)
- 设备音频流无法获取
  - 检查deviceId是否有效，constraints中deviceId需精确匹配
  - 参考路径：[audioStreamSources.ts:60-68](file://src/preload/audio/audioStreamSources.ts#L60-L68)
- 权限问题
  - 使用requestAuthorizationViaWorkflow打开系统隐私设置
  - 参考路径：[permissionWorkflow.ts:194-215](file://src/main/stt/macSpeech/permissionWorkflow.ts#L194-L215)
- macOS设备列表为空
  - 检查SpeechSttHelper二进制是否存在，或回退到system_profiler
  - 参考路径：[listMacAudioInputDevices.ts:13-30](file://src/main/stt/listMacAudioInputDevices.ts#L13-L30)
- 默认输入设备切换无效
  - 确认设备UID正确，检查set默认设备与稳定路由逻辑
  - 参考路径：[BridgeAudioDevices.swift:49-111](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L49-L111), [BridgeAudioDevices.swift:135-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L135-L150)

章节来源
- [audioDevicesAPI.ts:12-21](file://src/preload/audio/audioDevicesAPI.ts#L12-L21)
- [audioStreamSources.ts:55-57](file://src/preload/audio/audioStreamSources.ts#L55-L57)
- [audioStreamSources.ts:60-68](file://src/preload/audio/audioStreamSources.ts#L60-L68)
- [permissionWorkflow.ts:194-215](file://src/main/stt/macSpeech/permissionWorkflow.ts#L194-L215)
- [listMacAudioInputDevices.ts:13-30](file://src/main/stt/listMacAudioInputDevices.ts#L13-L30)
- [BridgeAudioDevices.swift:49-111](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L49-L111)
- [BridgeAudioDevices.swift:135-150](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L135-L150)

## 结论
该音频设备管理API通过清晰的职责分离实现了跨平台兼容：渲染进程负责设备枚举与音频采集管线，主进程负责平台特定的设备查询与权限处理。SystemAudioInput提供了高性能、可降级的PCM16输出，配合macOS的CoreAudio能力与权限预检流程，确保了稳定的音频输入体验。建议在实际部署中结合设备ID管理、采样率与通道配置的最佳实践，持续优化用户体验与稳定性。

## 附录
- 设备ID管理
  - 使用设备UID作为唯一标识，避免设备名称变化导致的选择失效
  - 参考路径：[BridgeAudioDevices.swift:192-219](file://src/main/stt/native/macos/BridgeAudioDevices.swift#L192-L219)
- 采样率与通道数配置
  - 通过AudioCaptureConfig.sampleRate与channels控制AudioContext与节点链
  - 参考路径：[SystemAudioInput.ts:81-83](file://src/preload/audio/SystemAudioInput.ts#L81-L83), [types.ts:15-21](file://src/shared/audio/types.ts#L15-L21)
- 设备变更监听
  - 当前实现未提供设备热插拔监听；可在UI层定期重新枚举设备或引入系统事件监听（需平台扩展）