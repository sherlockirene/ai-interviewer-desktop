# 音频捕获API

<cite>
**本文档引用的文件**
- [audioCaptureAPI.ts](file://src/preload/audio/audioCaptureAPI.ts)
- [SystemAudioInput.ts](file://src/preload/audio/SystemAudioInput.ts)
- [AudioCaptureSession.ts](file://src/lib/audio/capture/AudioCaptureSession.ts)
- [AudioInput.ts](file://src/lib/audio/capture/AudioInput.ts)
- [types.ts](file://src/shared/audio/types.ts)
- [audioStreamSources.ts](file://src/preload/audio/audioStreamSources.ts)
- [pcmChunkBuffer.ts](file://src/preload/audio/pcmChunkBuffer.ts)
- [pcm16Processor.ts](file://src/preload/audio/worklets/pcm16Processor.ts)
- [pcm16ProcessorSource.ts](file://src/preload/audio/worklets/pcm16ProcessorSource.ts)
- [SystemAudioInput.test.ts](file://src/preload/audio/__test__/SystemAudioInput.test.ts)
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

## 简介
本文件面向AI面试官项目的音频捕获API，系统性阐述其接口设计、配置参数、生命周期管理与状态控制机制。重点覆盖以下方面：
- 接口设计与暴露方式
- 捕获参数配置与验证
- 启动、暂停、恢复、停止的实现细节
- 音频格式协商与捕获质量控制
- 性能优化、资源释放与异常处理最佳实践

该API在渲染进程通过轻量包装暴露给上层业务，内部以会话为中心协调输入设备与音频管线，支持系统音频与麦克风设备两种模式，并提供工作线程与脚本处理器双通道的PCM16输出。

## 项目结构
音频捕获相关代码主要分布在preload层与lib层：
- preload/audio：渲染进程侧实现，负责设备访问、音频管线构建、缓冲与事件分发
- lib/audio/capture：跨进程抽象与会话编排
- shared/audio：跨进程共享的音频数据与配置类型

```mermaid
graph TB
subgraph "渲染进程(preload)"
A["audioCaptureAPI.ts<br/>创建并导出API表面"]
B["SystemAudioInput.ts<br/>系统/设备音频输入实现"]
C["audioStreamSources.ts<br/>系统/设备流获取"]
D["pcmChunkBuffer.ts<br/>PCM分块缓冲"]
E["worklets/<br/>AudioWorklet处理器"]
end
subgraph "通用(lib)"
F["AudioCaptureSession.ts<br/>会话编排"]
G["AudioInput.ts<br/>输入接口契约"]
end
subgraph "共享(shared)"
H["types.ts<br/>音频类型定义"]
end
A --> F
F --> G
F --> B
B --> C
B --> D
B --> E
A --> H
F --> H
B --> H
```

图表来源
- [audioCaptureAPI.ts:1-35](file://src/preload/audio/audioCaptureAPI.ts#L1-L35)
- [SystemAudioInput.ts:1-343](file://src/preload/audio/SystemAudioInput.ts#L1-L343)
- [AudioCaptureSession.ts:1-84](file://src/lib/audio/capture/AudioCaptureSession.ts#L1-L84)
- [AudioInput.ts:1-13](file://src/lib/audio/capture/AudioInput.ts#L1-L13)
- [types.ts:1-31](file://src/shared/audio/types.ts#L1-L31)

章节来源
- [audioCaptureAPI.ts:1-35](file://src/preload/audio/audioCaptureAPI.ts#L1-L35)
- [SystemAudioInput.ts:1-343](file://src/preload/audio/SystemAudioInput.ts#L1-L343)
- [AudioCaptureSession.ts:1-84](file://src/lib/audio/capture/AudioCaptureSession.ts#L1-L84)
- [AudioInput.ts:1-13](file://src/lib/audio/capture/AudioInput.ts#L1-L13)
- [types.ts:1-31](file://src/shared/audio/types.ts#L1-L31)

## 核心组件
- 音频捕获API表面：在渲染进程创建并导出，封装会话调用，提供start/stop/onData/getState等方法。
- 会话编排器：统一管理状态、监听器注册与输入设备的生命周期，负责错误状态回滚与状态机转换。
- 输入实现：SystemAudioInput负责系统音频或设备音频的采集、音频上下文构建、节点连接与PCM16分块输出。
- 工作线程处理器：AudioWorklet将浮点音频转为Int16 PCM，支持聚合帧数、刷新与丢弃握手。
- 分块缓冲器：按目标帧数聚合PCM样本，提供快速路径与内存紧凑策略。
- 流源选择：根据平台能力选择desktopCapturer或getDisplayMedia进行系统音频捕获，或通过getUserMedia选择设备音频。

章节来源
- [audioCaptureAPI.ts:12-34](file://src/preload/audio/audioCaptureAPI.ts#L12-L34)
- [AudioCaptureSession.ts:10-84](file://src/lib/audio/capture/AudioCaptureSession.ts#L10-L84)
- [SystemAudioInput.ts:38-343](file://src/preload/audio/SystemAudioInput.ts#L38-L343)
- [pcmChunkBuffer.ts:9-132](file://src/preload/audio/pcmChunkBuffer.ts#L9-L132)
- [pcm16ProcessorSource.ts:4-140](file://src/preload/audio/worklets/pcm16ProcessorSource.ts#L4-L140)

## 架构总览
音频捕获从渲染进程API进入，经由会话编排器调度具体输入实现；输入实现根据配置选择系统或设备音频源，构建Web Audio管线，最终输出PCM16分块并分发给订阅者。

```mermaid
sequenceDiagram
participant UI as "调用方"
participant API as "audioCaptureAPI"
participant Sess as "AudioCaptureSession"
participant Input as "SystemAudioInput"
participant Ctx as "AudioContext"
participant W as "AudioWorklet/ScriptProcessor"
UI->>API : 调用 start(config)
API->>Sess : start(config)
Sess->>Input : start(合并后的配置)
Input->>Ctx : 创建上下文(采样率)
alt 支持AudioWorklet
Input->>W : addModule并创建节点
W-->>Input : onmessage(chunk/flush_ack/discard_ack)
else 回退到ScriptProcessor
Input->>W : createScriptProcessor
W-->>Input : onaudioprocess输出PCM16
end
Input-->>Sess : 注册onData回调
Sess-->>UI : 返回成功
UI->>API : onData(cb)
API->>Sess : onData(cb)
Sess-->>UI : 返回取消订阅函数
UI->>API : 调用 stop()
API->>Sess : stop()
Sess->>Input : stop()
Input->>W : flush/discard握手
Input-->>Sess : 断开节点/关闭上下文
Sess-->>UI : 返回停止完成
```

图表来源
- [audioCaptureAPI.ts:14-33](file://src/preload/audio/audioCaptureAPI.ts#L14-L33)
- [AudioCaptureSession.ts:36-67](file://src/lib/audio/capture/AudioCaptureSession.ts#L36-L67)
- [SystemAudioInput.ts:63-255](file://src/preload/audio/SystemAudioInput.ts#L63-L255)
- [pcm16Processor.ts:15-49](file://src/preload/audio/worklets/pcm16Processor.ts#L15-L49)

## 详细组件分析

### 接口设计与暴露
- 渲染进程API通过工厂函数创建，返回start/stop/onData/getState方法，内部对错误进行预加载错误格式化。
- 会话编排器持有AudioInput实例，维护状态机与订阅者集合，负责启动前的幂等检查与异常回滚。

```mermaid
classDiagram
class AudioInput {
+start(config) Promise~void~
+stop() Promise~void~
+onData(listener) void
+offData(listener) void
+discardPendingAudio() Promise~void~*
}
class AudioCaptureSession {
-state : "idle"|"running"|"stopped"|"error"
-input : AudioInput
-listeners : Set
+getState() "idle"|"running"|"stopped"|"error"
+onData(listener) void
+offData(listener) void
+start(config) Promise~void~
+stop() Promise~void~
+discardPendingAudio() Promise~void~
}
class SystemAudioInput {
-mediaStream : MediaStream
-audioContext : AudioContext
-processor : ScriptProcessorNode
-workletNode : AudioWorkletNode
-gainNode : GainNode
-sourceNode : MediaStreamAudioSourceNode
+start(config) Promise~void~
+stop() Promise~void~
+onData(listener) void
+offData(listener) void
+discardPendingAudio() Promise~void~
}
AudioCaptureSession --> AudioInput : "依赖"
SystemAudioInput ..|> AudioInput : "实现"
```

图表来源
- [AudioInput.ts:6-12](file://src/lib/audio/capture/AudioInput.ts#L6-L12)
- [AudioCaptureSession.ts:10-84](file://src/lib/audio/capture/AudioCaptureSession.ts#L10-L84)
- [SystemAudioInput.ts:38-343](file://src/preload/audio/SystemAudioInput.ts#L38-L343)

章节来源
- [audioCaptureAPI.ts:12-34](file://src/preload/audio/audioCaptureAPI.ts#L12-L34)
- [AudioCaptureSession.ts:10-84](file://src/lib/audio/capture/AudioCaptureSession.ts#L10-L84)
- [AudioInput.ts:6-12](file://src/lib/audio/capture/AudioInput.ts#L6-L12)

### 捕获参数配置与验证
- 配置项包括采样率、声道数、分块大小、设备ID与捕获模式（系统/设备）。默认值在输入实现中生效，且会进行下限保护与最小帧数约束。
- 采样率通过AudioContext构造时指定；分块大小影响AudioWorklet聚合帧数或ScriptProcessor缓冲长度。
- 设备模式优先使用系统音频（桌面捕获），否则回退到设备音频（getUserMedia）。

章节来源
- [types.ts:15-21](file://src/shared/audio/types.ts#L15-L21)
- [SystemAudioInput.ts:63-78](file://src/preload/audio/SystemAudioInput.ts#L63-L78)
- [audioStreamSources.ts:4-68](file://src/preload/audio/audioStreamSources.ts#L4-L68)

### 启动、暂停、恢复与停止
- 启动：会话标记运行态后委托输入实现启动；输入实现根据模式获取媒体流并建立音频管线；AudioWorklet优先，失败则回退ScriptProcessor。
- 暂停：通过丢弃挂起音频（discardPendingAudio）与清空缓冲，确保后续数据不被重复发出。
- 恢复：当前实现未提供显式“暂停”操作，可通过停止后重新启动达到相同效果。
- 停止：先等待工作线程flush确认，再断开所有节点与关闭上下文，最后释放媒体轨道。

```mermaid
flowchart TD
Start(["开始"]) --> CheckStarted{"是否已启动？"}
CheckStarted --> |是| ThrowErr["抛出错误：已在运行"]
CheckStarted --> |否| SetRunning["标记运行态"]
SetRunning --> InputStart["输入.start(config)"]
InputStart --> BuildPipeline["构建AudioContext与节点"]
BuildPipeline --> WorkletAvail{"AudioWorklet可用？"}
WorkletAvail --> |是| UseWorklet["使用AudioWorklet处理器"]
WorkletAvail --> |否| UseScriptProc["回退ScriptProcessor"]
UseWorklet --> EmitLoop["接收chunk并分发"]
UseScriptProc --> EmitLoop
EmitLoop --> StopCall{"收到停止请求？"}
StopCall --> |否| EmitLoop
StopCall --> |是| FlushWait["等待flush_ack或超时"]
FlushWait --> Disconnect["断开节点/关闭上下文/释放轨道"]
Disconnect --> ResetState["重置内部状态"]
ResetState --> End(["结束"])
```

图表来源
- [AudioCaptureSession.ts:36-67](file://src/lib/audio/capture/AudioCaptureSession.ts#L36-L67)
- [SystemAudioInput.ts:226-255](file://src/preload/audio/SystemAudioInput.ts#L226-L255)
- [pcm16ProcessorSource.ts:20-33](file://src/preload/audio/worklets/pcm16ProcessorSource.ts#L20-L33)

章节来源
- [AudioCaptureSession.ts:36-67](file://src/lib/audio/capture/AudioCaptureSession.ts#L36-L67)
- [SystemAudioInput.ts:63-255](file://src/preload/audio/SystemAudioInput.ts#L63-L255)

### 音频格式协商与捕获质量控制
- 输出格式固定为16位PCM，采样率与声道数来自AudioContext与输入流；分块大小决定每帧样本数量。
- 缓冲器支持快速路径：当输入帧数恰好等于目标帧数且格式稳定时，直接透传避免拷贝。
- 工作线程通过epoch机制保证丢弃命令的时效性，防止过期chunk污染新会话数据。

章节来源
- [types.ts:2-6](file://src/shared/audio/types.ts#L2-L6)
- [pcmChunkBuffer.ts:27-66](file://src/preload/audio/pcmChunkBuffer.ts#L27-L66)
- [pcm16ProcessorSource.ts:19-32](file://src/preload/audio/worklets/pcm16ProcessorSource.ts#L19-L32)
- [SystemAudioInput.ts:148-157](file://src/preload/audio/SystemAudioInput.ts#L148-L157)

### 事件处理与订阅管理
- 会话层维护订阅者集合，将输入层产生的音频块广播给所有订阅者。
- 渲染进程API提供onData注册方法，返回取消订阅函数，便于组件卸载时清理。

章节来源
- [AudioCaptureSession.ts:28-34](file://src/lib/audio/capture/AudioCaptureSession.ts#L28-L34)
- [audioCaptureAPI.ts:28-31](file://src/preload/audio/audioCaptureAPI.ts#L28-L31)

### 系统音频与设备音频模式
- 系统音频：优先使用desktopCapturer获取屏幕源，再通过getUserMedia拉取音频轨道；若平台不支持，则尝试getDisplayMedia。
- 设备音频：通过getUserMedia并指定deviceId或默认设备。

章节来源
- [audioStreamSources.ts:4-68](file://src/preload/audio/audioStreamSources.ts#L4-L68)
- [SystemAudioInput.ts:74-78](file://src/preload/audio/SystemAudioInput.ts#L74-L78)

### 工作线程与脚本处理器
- AudioWorklet：将浮点样本转为Int16并按聚合帧数打包，支持flush与discard握手，带epoch去重。
- ScriptProcessor：在audioprocess回调中完成采样量化与交错，按配置chunkSize输出。

章节来源
- [pcm16Processor.ts:15-49](file://src/preload/audio/worklets/pcm16Processor.ts#L15-L49)
- [SystemAudioInput.ts:176-214](file://src/preload/audio/SystemAudioInput.ts#L176-L214)

### 分块缓冲与内存优化
- 按目标帧数聚合，支持快速路径透传；当格式变化或缓冲累积超过阈值时强制flush。
- 提供紧凑策略：当pendingChunks头部占用较大比例时进行数组压缩，降低内存碎片。

章节来源
- [pcmChunkBuffer.ts:27-93](file://src/preload/audio/pcmChunkBuffer.ts#L27-L93)
- [pcmChunkBuffer.ts:121-130](file://src/preload/audio/pcmChunkBuffer.ts#L121-L130)

## 依赖关系分析
- 渲染进程API依赖会话编排器与输入实现；会话编排器依赖输入接口契约；输入实现依赖共享类型、流源与工作线程模块。
- 关键耦合点：AudioContext生命周期、节点连接顺序、工作线程消息协议与缓冲器状态。

```mermaid
graph LR
API["audioCaptureAPI.ts"] --> Sess["AudioCaptureSession.ts"]
Sess --> Input["AudioInput.ts"]
Input --> Types["types.ts"]
Input --> Stream["audioStreamSources.ts"]
Input --> Buffer["pcmChunkBuffer.ts"]
Input --> Worklet["pcm16ProcessorSource.ts"]
```

图表来源
- [audioCaptureAPI.ts:3-7](file://src/preload/audio/audioCaptureAPI.ts#L3-L7)
- [AudioCaptureSession.ts:2-8](file://src/lib/audio/capture/AudioCaptureSession.ts#L2-L8)
- [AudioInput.ts:2-12](file://src/lib/audio/capture/AudioInput.ts#L2-L12)
- [types.ts:2-6](file://src/shared/audio/types.ts#L2-L6)
- [audioStreamSources.ts:2](file://src/preload/audio/audioStreamSources.ts#L2)
- [pcmChunkBuffer.ts:2](file://src/preload/audio/pcmChunkBuffer.ts#L2)
- [pcm16ProcessorSource.ts:2](file://src/preload/audio/worklets/pcm16ProcessorSource.ts#L2)

章节来源
- [audioCaptureAPI.ts:3-7](file://src/preload/audio/audioCaptureAPI.ts#L3-L7)
- [AudioCaptureSession.ts:2-8](file://src/lib/audio/capture/AudioCaptureSession.ts#L2-L8)
- [AudioInput.ts:2-12](file://src/lib/audio/capture/AudioInput.ts#L2-L12)
- [types.ts:2-6](file://src/shared/audio/types.ts#L2-L6)

## 性能考虑
- 优先使用AudioWorklet：减少主线程压力，提升吞吐与稳定性；失败回退ScriptProcessor。
- 合理设置chunkSize：兼顾延迟与CPU占用，避免过小导致频繁分块与GC压力。
- 控制采样率与声道数：与下游STT需求匹配，避免不必要的上采样或降噪。
- 缓冲器优化：利用快速路径透传，减少拷贝；及时compact减少内存占用。
- 资源释放：停止时严格断开节点、关闭上下文、释放媒体轨道，防止内存泄漏。

## 故障排除指南
- 启动失败
  - 系统音频不可用：检查desktopCapturer或getDisplayMedia能力；确认权限与可用源。
  - 设备音频不可用：检查设备ID有效性与权限。
- 停止卡顿
  - 等待flush_ack超时：工作线程可能未及时响应，API内置超时保障。
- 数据丢失或重复
  - 丢弃命令未及时生效：通过discardPendingAudio触发丢弃并等待ack；epoch机制确保过期chunk被丢弃。
- 内存增长
  - 检查chunkSize与缓冲策略；确保及时停止并释放资源。

章节来源
- [audioStreamSources.ts:47-58](file://src/preload/audio/audioStreamSources.ts#L47-L58)
- [SystemAudioInput.ts:262-282](file://src/preload/audio/SystemAudioInput.ts#L262-L282)
- [SystemAudioInput.ts:284-307](file://src/preload/audio/SystemAudioInput.ts#L284-L307)
- [SystemAudioInput.test.ts:325-382](file://src/preload/audio/__test__/SystemAudioInput.test.ts#L325-L382)
- [SystemAudioInput.test.ts:384-490](file://src/preload/audio/__test__/SystemAudioInput.test.ts#L384-L490)

## 结论
音频捕获API以会话为中心，结合系统/设备双模式与AudioWorklet/ScriptProcessor双通道，提供了高可靠、可扩展的音频采集能力。通过严格的生命周期管理、缓冲与握手机制以及完善的错误处理，满足实时STT场景下的质量与性能要求。建议在实际集成中关注配置合理性、资源释放与异常监控，以获得最佳体验。