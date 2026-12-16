# STT服务集成

<cite>
**本文引用的文件**
- [sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [sttIpcBridge.ts](file://src/preload/stt/api/sttIpcBridge.ts)
- [sttEventHandlers.ts](file://src/preload/stt/api/sttEventHandlers.ts)
- [sttStateSync.ts](file://src/preload/stt/api/sttStateSync.ts)
- [batchController.ts](file://src/preload/stt/orchestration/batch/controller/batchController.ts)
- [vadStateMachine.ts](file://src/preload/stt/runtime/online/vadStateMachine.ts)
- [buffer.ts](file://src/preload/stt/orchestration/batch/infra/buffer.ts)
- [cloudTrack.ts](file://src/preload/stt/runtime/online/cloudTrack.ts)
- [sttStreamingController.ts](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts)
- [resolver.ts](file://src/preload/stt/config/resolver.ts)
- [lifecycle.ts](file://src/preload/stt/controlPlane/lifecycle.ts)
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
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
本文件系统性阐述预加载层（preload）中语音转文字（STT）服务的完整实现，覆盖以下关键主题：
- STT API封装与事件处理器
- 渲染进程与主进程之间的IPC桥接机制
- STT配置解析与控制平面生命周期管理
- 批处理控制器与在线VAD状态机
- 音频缓冲区管理与实时转写流程
- 提供商适配（macOS Speech、OpenAI Whisper、腾讯云ASR）
- 错误处理与性能优化策略
- 具体的渲染进程调用示例与最佳实践

## 项目结构
预加载层的STT子系统由“API层 → 事件处理器 → 控制器 → 运行时”四层构成，并通过IPC桥接主进程的macOS Speech服务；同时提供批处理模式以支持云端提供商。

```mermaid
graph TB
subgraph "预加载层"
API["sttApi.ts<br/>对外API封装"]
EH["sttEventHandlers.ts<br/>事件处理器"]
SS["sttStateSync.ts<br/>状态同步与订阅"]
SC["sttStreamingController.ts<br/>macOS流式控制"]
BC["batchController.ts<br/>批处理控制器"]
BUF["buffer.ts<br/>音频缓冲区"]
VAD["vadStateMachine.ts<br/>在线VAD状态机"]
CT["cloudTrack.ts<br/>云端音频轨"]
CFG["resolver.ts<br/>配置解析"]
end
subgraph "主进程"
MS["MacSpeechSttService.ts<br/>macOS Speech服务"]
end
subgraph "共享类型"
TYP["types.ts<br/>STT类型与接口"]
end
API --> EH
API --> SS
API --> SC
API --> BC
SC --> MS
BC --> BUF
BC --> VAD
BC --> CT
API --> CFG
API --> TYP
SC --> TYP
BC --> TYP
MS --> TYP
```

**图表来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)
- [sttStreamingController.ts:17-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L40)
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [resolver.ts:13-25](file://src/preload/stt/config/resolver.ts#L13-L25)
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)
- [types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

**章节来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [sttStreamingController.ts:17-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L40)
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [resolver.ts:13-25](file://src/preload/stt/config/resolver.ts#L13-L25)
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)
- [types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

## 核心组件
- STT API封装：统一暴露start/stop/list devices等方法，内部根据提供商选择不同路径（macOS流式或云端批处理）。
- 事件处理器：集中管理partial/final/error/level事件的订阅与派发。
- 状态同步：按提供商动态绑定/解绑事件监听，确保渲染层订阅正确路由到对应源。
- 批处理控制器：负责云端提供商的会话生命周期、VAD切句、缓冲区管理、重精炼与遥测。
- 在线VAD状态机：将连续音频帧转换为离散语音段，支撑句子窗口提交与预览。
- 音频缓冲区：按秒裁剪，支持尾部采样与VAD统计输出。
- 云端音频轨：维护可替换/删除范围的PCM片段，用于预览与重精炼。
- 配置解析：默认采样率/通道/模式，设备ID解析为采集模式。
- macOS流式控制器：封装IPC调用，屏蔽权限检查与错误映射。
- 主进程服务：封装macOS Speech框架，提供授权状态查询与请求。

**章节来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [sttStreamingController.ts:17-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L40)
- [resolver.ts:13-25](file://src/preload/stt/config/resolver.ts#L13-L25)
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)

## 架构总览
下图展示了从渲染进程发起STT到主进程执行以及云端批处理的端到端流程。

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant P as "预加载层(sttApi)"
participant S as "流式控制器(macOS)"
participant M as "主进程(MacSpeechSttService)"
participant B as "批处理控制器(云端)"
participant C as "云端提供商"
R->>P : 调用 startListening(config)
alt provider=macos
P->>S : startMacosListening(config)
S->>M : IPC invoke start
M-->>S : 授权检查/启动成功
S-->>P : 返回
M-->>P : 通过IPC推送 partial/final/error
P-->>R : 分发到订阅者
else provider=openai/tencent-asr
P->>B : batchController.start(config)
B->>B : VAD切句/缓冲区管理
B->>C : transcribe(audio/wav)
C-->>B : 文本/片段/用量
B-->>P : emitPartial/emitFinal
P-->>R : 分发到订阅者
end
```

**图表来源**
- [sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
- [sttStreamingController.ts:18-29](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L18-L29)
- [MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [batchController.ts:454-461](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L454-L461)

**章节来源**
- [sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
- [sttStreamingController.ts:18-29](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L18-L29)
- [MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [batchController.ts:454-461](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L454-L461)

## 详细组件分析

### STT API封装与事件处理
- API职责
  - 统一入口：提供startListening/stopListening/commitWindowNow等方法。
  - 权限前置：对非macOS提供商，先通过ensureAudioAccess进行权限检查。
  - 提供商切换：运行中禁止切换，避免状态不一致。
  - 订阅转发：通过stateSync将事件路由到渲染层订阅者。
- 事件处理器
  - 支持partial/final/error/level多类事件，内部以集合存储订阅者并广播。
  - 对macOS事件提供专门的ipc监听绑定。
- 状态同步
  - 动态绑定/解绑事件监听，按提供商区分订阅源。
  - 当有订阅者时自动绑定，无订阅时解绑，降低开销。

```mermaid
classDiagram
class SttApi {
+getProvider()
+setProvider(provider)
+startListening(config)
+stopListening()
+commitWindowNow()
+clearWindowNow()
+previewWindowAudio(input)
+debugRefineWindowNow()
+updateConfig(config)
+listInputDevices()
+getMacosAuthorizationStatus()
+requestMacosAuthorization()
+onPartial(fn)
+onFinal(fn)
+onError(fn)
+onLevel(fn)
}
class SttEventHandlers {
+emitPartial(text)
+emitFinal(text)
+emitError(err)
+emitLevel(payload)
+handlePartial(fn)
+handleFinal(fn)
+handleError(fn)
+handleLevel(fn)
+handleMacosPartial(fn)
+handleMacosFinal(fn)
+handleMacosError(fn)
}
class SttStateSync {
+setProvider(provider)
+onPartial(fn)
+onFinal(fn)
+onError(fn)
+onLevel(fn)
}
SttApi --> SttEventHandlers : "创建并使用"
SttApi --> SttStateSync : "创建并使用"
```

**图表来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)

**章节来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)

### IPC桥接机制（渲染↔主进程）
- 权限检查：根据provider与设备使用情况决定请求麦克风或屏幕权限。
- macOS专用：封装start/stop/update/list/auth等IPC调用，统一错误码映射。
- 失败兜底：若授权状态异常，尝试读取authStatus并抛出明确错误。

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant BR as "sttIpcBridge"
participant MP as "主进程"
R->>BR : ensureAudioAccess(provider, config)
alt provider=macos
BR->>MP : invoke 获取麦克风权限
else 使用特定设备
BR->>MP : invoke 获取麦克风权限
else 屏幕录制
BR->>MP : invoke 获取屏幕权限
end
BR-->>R : 成功或抛出权限错误
```

**图表来源**
- [sttIpcBridge.ts:15-49](file://src/preload/stt/api/sttIpcBridge.ts#L15-L49)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)

**章节来源**
- [sttIpcBridge.ts:15-49](file://src/preload/stt/api/sttIpcBridge.ts#L15-L49)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)

### 批处理控制器与控制平面生命周期
- 批处理控制器
  - 维护缓冲区、在线VAD、云端音频轨、调度器与重精炼运行时。
  - 支持OpenAI/Tencent两种提供商，Tencent支持server/byok两种执行模式。
  - 提供commit/preview/clear/previewNow等窗口操作。
- 控制平面生命周期
  - 封装“准备请求→调用提供商→成功/失败收尾”的完整链路，记录trace与用量。

```mermaid
flowchart TD
Start(["开始"]) --> Prepare["准备请求(prepare)"]
Prepare --> Transcribe["调用提供商(transcribe)"]
Transcribe --> Success{"是否成功?"}
Success --> |是| FinalizeOk["成功收尾(finalizeSuccess)"]
Success --> |否| FinalizeFail["失败收尾(finalizeFailure)"]
FinalizeOk --> End(["结束"])
FinalizeFail --> End
```

**图表来源**
- [lifecycle.ts:16-49](file://src/preload/stt/controlPlane/lifecycle.ts#L16-L49)

**章节来源**
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [lifecycle.ts:16-49](file://src/preload/stt/controlPlane/lifecycle.ts#L16-L49)

### 在线VAD状态机与音频缓冲区
- 在线VAD状态机
  - 状态：idle/in_speech/hangover；支持preRoll/mergeGap/hangover/minSpeech等参数。
  - 输出：按帧处理返回可提交的语音段列表，支持flush强制收尾。
- 音频缓冲区
  - 按秒裁剪，支持尾部采样与VAD统计；编码为WAV PCM16。
- 云端音频轨
  - 维护可变长PCM片段，支持追加、范围替换、范围删除、版本号递增与快照导出。

```mermaid
flowchart TD
Frame["接收音频帧(ts, speechActive)"] --> Mode{"当前模式"}
Mode --> |idle| Idle["检测到speechActive?"]
Idle --> |是| InSpeech["进入in_speech<br/>记录segmentStart"]
Idle --> |否| Wait["保持idle"]
Mode --> |in_speech| InSpeech
InSpeech --> SpeechDetected{"仍检测到speechActive?"}
SpeechDetected --> |是| InSpeech
SpeechDetected --> |否| Hangover["进入hangover<br/>记录hangoverStart"]
Mode --> |hangover| Hangover
Hangover --> SpeechAgain{"再次speechActive?"}
SpeechAgain --> |是| InSpeech
SpeechAgain --> |否| DurationCheck{"超过hangover阈值?"}
DurationCheck --> |是| Emit["生成语音段并发出"]
DurationCheck --> |否| Wait
```

**图表来源**
- [vadStateMachine.ts:82-155](file://src/preload/stt/runtime/online/vadStateMachine.ts#L82-L155)

**章节来源**
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)

### 配置解析与提供商适配
- 配置解析
  - 默认采样率/通道/块大小；根据deviceId决定采集模式（system/device）。
- 提供商适配
  - macOS：通过流式控制器与主进程服务直接转写。
  - OpenAI/Tencent：通过批处理控制器走云端，支持语言、凭证与执行模式配置。

**章节来源**
- [resolver.ts:13-25](file://src/preload/stt/config/resolver.ts#L13-L25)
- [sttApi.ts:82-124](file://src/preload/stt/api/sttApi.ts#L82-L124)

### 实时转写流程（渲染进程控制示例）
以下为在渲染进程中控制语音识别功能的典型调用序列（步骤化说明，不含具体代码）：
1. 初始化
   - 通过预加载API创建STT实例（可传入鉴权存储、预留用量等选项）。
2. 设置提供商
   - 若需要切换提供商，请在未监听状态下设置；运行中设置将被缓存至停止后生效。
3. 启动监听
   - macOS：直接调用startListening，内部自动检查麦克风权限并调用主进程服务。
   - 云端：先resolveCaptureConfig，再调用ensureAudioAccess（可能请求麦克风或屏幕），最后启动批处理控制器。
4. 订阅事件
   - onPartial/onFinal/onError/onLevel分别订阅实时文本、最终文本、错误与音量/波形等指标。
5. 设备与授权
   - listInputDevices获取可用输入设备；getMacosAuthorizationStatus/requestAuthorization用于macOS授权。
6. 窗口操作（仅适用于腾讯云ASR）
   - commitNow：立即提交当前窗口音频。
   - clearNow：清空当前窗口。
   - previewNow：预览窗口音频播放。
   - debugRefineNow：调试重精炼。
7. 停止监听
   - 停止后如存在待生效提供商，将立即切换并同步状态。

**章节来源**
- [sttApi.ts:72-272](file://src/preload/stt/api/sttApi.ts#L72-L272)
- [sttIpcBridge.ts:35-92](file://src/preload/stt/api/sttIpcBridge.ts#L35-L92)
- [sttStreamingController.ts:17-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L40)

## 依赖关系分析
- 组件耦合
  - sttApi对事件处理器与状态同步强依赖，对流式/批处理控制器弱依赖（按提供商分支）。
  - 批处理控制器内部高度内聚：缓冲区/VAD/云端轨/调度器/重精炼/遥测。
- 外部依赖
  - 主进程macOS Speech服务用于本地流式转写。
  - 云端提供商（OpenAI/Tencent）用于批处理模式。
- 循环依赖
  - 未发现循环依赖；事件与状态同步通过函数回调解耦。

```mermaid
graph LR
API["sttApi.ts"] --> EH["sttEventHandlers.ts"]
API --> SS["sttStateSync.ts"]
API --> SC["sttStreamingController.ts"]
API --> BC["batchController.ts"]
SC --> MS["MacSpeechSttService.ts"]
BC --> BUF["buffer.ts"]
BC --> VAD["vadStateMachine.ts"]
BC --> CT["cloudTrack.ts"]
API --> CFG["resolver.ts"]
API --> TYP["types.ts"]
SC --> TYP
BC --> TYP
MS --> TYP
```

**图表来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [sttEventHandlers.ts:32-134](file://src/preload/stt/api/sttEventHandlers.ts#L32-L134)
- [sttStateSync.ts:26-164](file://src/preload/stt/api/sttStateSync.ts#L26-L164)
- [sttStreamingController.ts:17-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L40)
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [buffer.ts:26-194](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L26-L194)
- [vadStateMachine.ts:57-197](file://src/preload/stt/runtime/online/vadStateMachine.ts#L57-L197)
- [cloudTrack.ts:96-276](file://src/preload/stt/runtime/online/cloudTrack.ts#L96-L276)
- [resolver.ts:13-25](file://src/preload/stt/config/resolver.ts#L13-L25)
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)
- [types.ts:6-200](file://src/shared/stt/types.ts#L6-L200)

**章节来源**
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)
- [batchController.ts:61-491](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L61-L491)
- [sttStreamingController.ts:17-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L17-L40)
- [MacSpeechSttService.ts:30-150](file://src/main/stt/MacSpeechSttService.ts#L30-L150)

## 性能考量
- 缓冲区裁剪
  - 按最大秒数裁剪，避免内存无限增长；尾部采样用于窗口提交与预览。
- VAD参数调优
  - preRollMs/hangoverMs/mergeGapMs/minSpeechMs影响切句质量与延迟。
- 云端轨与波形bin
  - 云端轨支持范围替换/删除，配合波形bin用于UX反馈与重精炼。
- 调度与重精炼
  - 调度器按事件驱动与定时器策略发送请求；重精炼运行时具备退化保护与健康状态统计。
- 编码与采样
  - 默认WAV PCM16编码，采样率/通道固定，减少转码成本。

**章节来源**
- [buffer.ts:118-152](file://src/preload/stt/orchestration/batch/infra/buffer.ts#L118-L152)
- [vadStateMachine.ts:30-55](file://src/preload/stt/runtime/online/vadStateMachine.ts#L30-L55)
- [cloudTrack.ts:115-138](file://src/preload/stt/runtime/online/cloudTrack.ts#L115-L138)
- [batchController.ts:176-205](file://src/preload/stt/orchestration/batch/controller/batchController.ts#L176-L205)

## 故障排查指南
- 权限问题
  - macOS：若麦克风或语音授权未授予，请求授权或引导用户前往系统设置。
  - 非macOS：根据设备使用情况请求麦克风或屏幕权限。
- 错误映射
  - IPC桥接层将常见错误字符串映射为标准化错误码，便于上层统一处理。
- 授权状态探测
  - 主进程服务提供授权状态探测与延时重探，提升首次授权稳定性。
- 日志与追踪
  - 关键路径记录info/warn日志，包含providerId、设备、用量等上下文，便于定位问题。

**章节来源**
- [sttIpcBridge.ts:15-49](file://src/preload/stt/api/sttIpcBridge.ts#L15-L49)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
- [MacSpeechSttService.ts:49-97](file://src/main/stt/MacSpeechSttService.ts#L49-L97)

## 结论
该预加载层STT实现通过清晰的分层与IPC桥接，实现了从渲染进程到主进程再到云端提供商的完整链路。其核心优势在于：
- 统一API与事件模型，简化渲染层接入复杂度
- 在线VAD与云端轨结合，兼顾低延迟与高精度
- 批处理控制器与控制平面生命周期，保障云端调用的可靠性与可观测性
- 完善的错误处理与权限管理，提升用户体验与稳定性

## 附录
- 渲染进程调用要点
  - 在未监听状态下设置提供商，避免运行中切换导致的状态不一致。
  - 订阅onPartial/onFinal/onError/onLevel，以便实时展示与错误提示。
  - 腾讯云ASR窗口操作仅在相应提供商下可用，需先验证凭据与鉴权状态。
- 最佳实践
  - 合理设置VAD参数，平衡延迟与准确性。
  - 使用尾部采样与云端轨进行预览与重精炼，提升交互体验。
  - 对云端调用进行重试与退化策略，结合遥测持续优化。