# STT API接口

<cite>
**本文引用的文件**
- [sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [sttEventHandlers.ts](file://src/preload/stt/api/sttEventHandlers.ts)
- [sttIpcBridge.ts](file://src/preload/stt/api/sttIpcBridge.ts)
- [sttStateSync.ts](file://src/preload/stt/api/sttStateSync.ts)
- [types.ts](file://src/shared/stt/types.ts)
- [ipc.ts](file://src/shared/stt/ipc.ts)
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [SpeechBridge.swift](file://src/main/stt/native/macos/SpeechBridge.swift)
- [resolver.ts](file://src/preload/stt/config/resolver.ts)
- [sttStreamingController.ts](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts)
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
本文件面向STT（语音转文本）API接口模块，提供从预加载进程到主进程的完整技术文档。内容涵盖：
- 设计架构与控制流
- 事件处理机制与错误传播
- 跨进程IPC桥接与数据序列化
- 状态同步与一致性保障
- 接口定义、参数规范与返回值格式
- 使用示例与最佳实践

## 项目结构
STT API位于预加载进程，通过IPC与主进程的macOS Speech服务桥接，最终由原生Swift桥接器驱动AVFoundation/SFSpeech识别引擎。

```mermaid
graph TB
subgraph "预加载进程"
A["sttApi.ts<br/>创建并导出STT API"]
B["sttStateSync.ts<br/>事件订阅与转发"]
C["sttEventHandlers.ts<br/>事件监听器注册"]
D["sttIpcBridge.ts<br/>IPC封装与权限检查"]
E["sttStreamingController.ts<br/>macOS流式控制"]
F["resolver.ts<br/>采集配置解析"]
end
subgraph "共享类型"
T["types.ts<br/>Provider/设备/配置/事件类型"]
P["ipc.ts<br/>IPC通道名常量"]
end
subgraph "主进程"
M["registerMacSpeechSttIpc.ts<br/>注册IPC处理器"]
S["MacSpeechSttService.ts<br/>服务封装与授权流程"]
end
subgraph "原生"
N["SpeechBridge.swift<br/>SFSpeech/AVAudioEngine识别管线"]
end
A --> B --> C --> D
A --> E
A --> F
D --> M
M --> S --> N
A -.使用.-> T
M -.使用.-> P
```

**图表来源**
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [sttStateSync.ts:1-164](file://src/preload/stt/api/sttStateSync.ts#L1-L164)
- [sttEventHandlers.ts:1-134](file://src/preload/stt/api/sttEventHandlers.ts#L1-L134)
- [sttIpcBridge.ts:1-125](file://src/preload/stt/api/sttIpcBridge.ts#L1-L125)
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [ipc.ts:1-14](file://src/shared/stt/ipc.ts#L1-L14)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [SpeechBridge.swift:1-315](file://src/main/stt/native/macos/SpeechBridge.swift#L1-L315)

**章节来源**
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [sttIpcBridge.ts:1-125](file://src/preload/stt/api/sttIpcBridge.ts#L1-L125)
- [sttStateSync.ts:1-164](file://src/preload/stt/api/sttStateSync.ts#L1-L164)
- [sttEventHandlers.ts:1-134](file://src/preload/stt/api/sttEventHandlers.ts#L1-L134)
- [sttStreamingController.ts:1-40](file://src/preload/stt/orchestration/streaming/sttStreamingController.ts#L1-L40)
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [ipc.ts:1-14](file://src/shared/stt/ipc.ts#L1-L14)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [SpeechBridge.swift:1-315](file://src/main/stt/native/macos/SpeechBridge.swift#L1-L315)

## 核心组件
- 预加载API入口：负责提供统一的STT接口、会话生命周期管理、事件订阅与转发、以及对不同Provider的选择与切换。
- 事件处理器：在预加载进程中维护部分/最终文本与错误事件的监听集合，并根据Provider绑定对应事件源。
- 状态同步器：在Provider变化时动态重绑定事件监听，确保订阅者始终收到正确的事件流。
- IPC桥接：封装权限检查、麦克风/屏幕录制权限请求、以及与主进程的invoke/send通信。
- 主进程服务：封装macOS Speech服务，处理授权探针、权限前置流程、启动/停止识别、设备枚举与授权状态查询。
- 原生桥接：基于SFSpeech/AVAudioEngine的音频采集与识别流水线，输出部分/最终文本与错误事件。

**章节来源**
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [sttStateSync.ts:26-163](file://src/preload/stt/api/sttStateSync.ts#L26-L163)
- [sttIpcBridge.ts:35-124](file://src/preload/stt/api/sttIpcBridge.ts#L35-L124)
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)
- [registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)
- [SpeechBridge.swift:6-315](file://src/main/stt/native/macos/SpeechBridge.swift#L6-L315)

## 架构总览
下图展示从渲染进程到预加载、再到主进程与原生识别引擎的完整调用链与事件广播路径。

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant P as "预加载API(sttApi.ts)"
participant S as "状态同步(sttStateSync.ts)"
participant H as "事件处理器(sttEventHandlers.ts)"
participant I as "IPC桥接(sttIpcBridge.ts)"
participant M as "主进程注册(registerMacSpeechSttIpc.ts)"
participant MS as "服务封装(MacSpeechSttService.ts)"
participant N as "原生桥接(SpeechBridge.swift)"
R->>P : 调用 startListening(config)
P->>I : ensureAudioAccess(provider, config)
I->>M : invoke STT_IPC_CHANNELS.start(config)
M->>MS : start(config)
MS->>N : 启动AVAudioEngine+SFSpeech识别
N-->>M : partial/final/error事件
M-->>P : broadcast STT_IPC_CHANNELS.partial/final/error
P->>S : setProvider/ensureBound
S->>H : handleMacosPartial/Final/Error
H-->>R : 触发onPartial/onFinal/onError回调
```

**图表来源**
- [sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [sttStateSync.ts:82-118](file://src/preload/stt/api/sttStateSync.ts#L82-L118)
- [sttEventHandlers.ts:90-118](file://src/preload/stt/api/sttEventHandlers.ts#L90-L118)
- [sttIpcBridge.ts:51-92](file://src/preload/stt/api/sttIpcBridge.ts#L51-L92)
- [registerMacSpeechSttIpc.ts:33-42](file://src/main/stt/registerMacSpeechSttIpc.ts#L33-L42)
- [MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [SpeechBridge.swift:80-106](file://src/main/stt/native/macos/SpeechBridge.swift#L80-L106)

## 详细组件分析

### 组件A：预加载STT API（sttApi.ts）
- 职责
  - 提供统一的startListening/stopListening/updateConfig/listInputDevices等接口
  - 根据Provider选择不同执行路径：macOS流式或第三方批量API
  - 管理会话状态、延迟切换Provider、窗口提交/预览等特定能力
  - 订阅事件并通过状态同步器转发给外部监听者
- 关键点
  - Provider选择与状态机：支持macos/openai/tencent-asr；运行中禁止切换，采用pending队列
  - 权限与认证：针对tencent-asr要求认证状态；macOS通过权限桥接检查
  - 日志与错误：记录关键参数与错误码，便于定位问题
  - 事件绑定：通过stateSync在Provider切换时重新绑定事件监听

```mermaid
flowchart TD
Start(["startListening 入口"]) --> CheckProvider{"Provider 是否为 macos?"}
CheckProvider -- 是 --> StreamStart["调用流式控制器启动"]
CheckProvider -- 否 --> Validate{"是否 openai 或 tencent-asr?"}
Validate -- 否 --> ThrowPC["抛出 provider_not_configured"]
Validate -- 是 --> AuthCheck{"tencent-asr 是否已认证?"}
AuthCheck -- 否 --> ThrowPD["抛出 permission_denied"]
AuthCheck -- 是 --> ResolveCfg["解析采集配置"]
ResolveCfg --> EnsureAudio["ensureAudioAccess"]
EnsureAudio --> BatchStart["批量控制器启动"]
StreamStart --> SetListening["标记 isListening=true"]
BatchStart --> SetListening
SetListening --> End(["返回"])
ThrowPC --> End
ThrowPD --> End
```

**图表来源**
- [sttApi.ts:82-124](file://src/preload/stt/api/sttApi.ts#L82-L124)

**章节来源**
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [resolver.ts:13-24](file://src/preload/stt/config/resolver.ts#L13-L24)

### 组件B：事件处理器与状态同步（sttEventHandlers.ts, sttStateSync.ts）
- 事件处理器
  - 维护文本/错误/音量等级事件集合
  - 提供handleMacosPartial/Final/Error用于绑定IPC事件
- 状态同步器
  - 在Provider变化时解绑旧监听并绑定新监听
  - 懒绑定：仅当存在订阅者时才建立绑定
  - 支持按Provider区分事件源（macOS直连IPC vs 批量Provider事件）

```mermaid
classDiagram
class EventHandlers {
+emitPartial(text)
+emitFinal(text)
+emitError(error)
+emitLevel(payload)
+handlePartial(listener) : () => void
+handleFinal(listener) : () => void
+handleError(listener) : () => void
+handleLevel(listener) : () => void
+handleMacosPartial(listener) : () => void
+handleMacosFinal(listener) : () => void
+handleMacosError(listener) : () => void
}
class StateSync {
-activeProvider : SttProviderId
-stopPartial : Function|null
-stopFinal : Function|null
-stopError : Function|null
-stopLevel : Function|null
+setProvider(provider)
+onPartial(listener) : () => void
+onFinal(listener) : () => void
+onError(listener) : () => void
+onLevel(listener) : () => void
}
StateSync --> EventHandlers : "绑定/解绑事件"
```

**图表来源**
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [sttStateSync.ts:26-163](file://src/preload/stt/api/sttStateSync.ts#L26-L163)

**章节来源**
- [sttEventHandlers.ts:1-134](file://src/preload/stt/api/sttEventHandlers.ts#L1-L134)
- [sttStateSync.ts:1-164](file://src/preload/stt/api/sttStateSync.ts#L1-L164)

### 组件C：IPC桥接与权限（sttIpcBridge.ts, registerMacSpeechSttIpc.ts, MacSpeechSttService.ts）
- IPC桥接
  - 封装权限检查：麦克风/屏幕录制
  - 封装macOS流式启动/停止/更新配置/设备列表/授权状态
  - 对错误进行归一化，提取业务错误码
- 主进程注册
  - 注册STT相关IPC处理器，广播partial/final/error事件
  - 处理设备枚举、授权状态查询与授权请求
- 服务封装
  - 授权探针与权限前置流程
  - 启动/停止/更新配置的统一封装

```mermaid
sequenceDiagram
participant P as "预加载(sttIpcBridge.ts)"
participant M as "主进程(registerMacSpeechSttIpc.ts)"
participant S as "服务(MacSpeechSttService.ts)"
participant N as "原生(SpeechBridge.swift)"
P->>M : invoke STT_IPC_CHANNELS.authStatus
M->>S : getAuthorizationStatus()
S->>N : 探针/授权检查
N-->>S : 授权状态
S-->>M : 授权状态
M-->>P : 返回授权状态
P->>M : invoke STT_IPC_CHANNELS.start(config)
M->>S : start(config)
S->>N : 启动识别
N-->>M : partial/final/error
M-->>P : broadcast partial/final/error
```

**图表来源**
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)
- [registerMacSpeechSttIpc.ts:33-102](file://src/main/stt/registerMacSpeechSttIpc.ts#L33-L102)
- [MacSpeechSttService.ts:49-97](file://src/main/stt/MacSpeechSttService.ts#L49-L97)
- [SpeechBridge.swift:41-107](file://src/main/stt/native/macos/SpeechBridge.swift#L41-L107)

**章节来源**
- [sttIpcBridge.ts:1-125](file://src/preload/stt/api/sttIpcBridge.ts#L1-L125)
- [registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)

### 组件D：原生识别引擎（SpeechBridge.swift）
- 功能
  - 初始化SFSpeechRecognizer与AVAudioEngine
  - 安装输入节点Tap，构建单声道音频缓冲
  - 启动识别任务，区分部分/最终结果
  - 错误映射：权限、网络、识别失败等
  - 定时器触发最终化，避免长时间无终止
- 性能
  - 单声道降混与能量选择，减少通道冗余
  - 识别结果增量输出，降低延迟

```mermaid
flowchart TD
Init["初始化识别器与引擎"] --> Tap["安装输入Tap并降混"]
Tap --> StartTask["启动识别任务"]
StartTask --> Result{"是否有结果?"}
Result -- 部分 --> EmitPartial["emit partial"]
Result -- 最终 --> EmitFinal["emit final 并重置累积文本"]
Result -- 错误 --> MapErr["映射错误码并emit error"]
EmitPartial --> ScheduleFinal["调度定时器"]
ScheduleFinal --> TimerFinal["定时器触发 final"]
TimerFinal --> EmitFinal
MapErr --> End["结束/等待下次回调"]
EmitFinal --> End
```

**图表来源**
- [SpeechBridge.swift:41-107](file://src/main/stt/native/macos/SpeechBridge.swift#L41-L107)
- [SpeechBridge.swift:248-270](file://src/main/stt/native/macos/SpeechBridge.swift#L248-L270)
- [SpeechBridge.swift:229-246](file://src/main/stt/native/macos/SpeechBridge.swift#L229-L246)

**章节来源**
- [SpeechBridge.swift:1-315](file://src/main/stt/native/macos/SpeechBridge.swift#L1-L315)

## 依赖关系分析
- 预加载API依赖事件处理器与状态同步器，间接依赖IPC桥接
- IPC桥接依赖共享的IPC通道名与权限通道名
- 主进程注册依赖服务封装与设备枚举工具
- 服务封装依赖原生桥接与授权探针
- 共享类型贯穿所有层级，确保跨进程数据契约一致

```mermaid
graph LR
Types["shared/stt/types.ts"] --> Api["preload/stt/api/sttApi.ts"]
Types --> Handlers["preload/stt/api/sttEventHandlers.ts"]
Types --> Sync["preload/stt/api/sttStateSync.ts"]
Types --> IpcBridge["preload/stt/api/sttIpcBridge.ts"]
Types --> Resolver["preload/stt/config/resolver.ts"]
Types --> MainReg["main/stt/registerMacSpeechSttIpc.ts"]
Types --> MainSvc["main/stt/MacSpeechSttService.ts"]
Types --> Swift["main/stt/native/macos/SpeechBridge.swift"]
IpcConst["shared/stt/ipc.ts"] --> IpcBridge
IpcConst --> MainReg
Api --> Handlers
Api --> Sync
Api --> IpcBridge
Api --> Resolver
IpcBridge --> MainReg
MainReg --> MainSvc
MainSvc --> Swift
```

**图表来源**
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [ipc.ts:1-14](file://src/shared/stt/ipc.ts#L1-L14)
- [sttApi.ts:1-30](file://src/preload/stt/api/sttApi.ts#L1-L30)
- [sttEventHandlers.ts:1-10](file://src/preload/stt/api/sttEventHandlers.ts#L1-L10)
- [sttStateSync.ts:1-10](file://src/preload/stt/api/sttStateSync.ts#L1-L10)
- [sttIpcBridge.ts:1-13](file://src/preload/stt/api/sttIpcBridge.ts#L1-L13)
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [registerMacSpeechSttIpc.ts:1-13](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L13)
- [MacSpeechSttService.ts:1-20](file://src/main/stt/MacSpeechSttService.ts#L1-L20)
- [SpeechBridge.swift:1-10](file://src/main/stt/native/macos/SpeechBridge.swift#L1-L10)

**章节来源**
- [sttApi.ts:1-30](file://src/preload/stt/api/sttApi.ts#L1-L30)
- [sttIpcBridge.ts:1-13](file://src/preload/stt/api/sttIpcBridge.ts#L1-L13)
- [registerMacSpeechSttIpc.ts:1-13](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L13)
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [ipc.ts:1-14](file://src/shared/stt/ipc.ts#L1-L14)

## 性能考量
- 流式识别延迟
  - 原生层通过部分结果与定时器最终化平衡延迟与准确性
  - 建议合理设置finalize延迟，避免过短导致频繁中断，过长影响实时性
- 音频降混与采样
  - 单声道降混减少后续处理开销；保持16kHz/单声道提升兼容性
- 事件绑定策略
  - 懒绑定避免空闲时的事件转发开销
- 权限前置
  - 启动前完成权限检查，减少运行时阻塞

[本节为通用性能建议，无需具体文件分析]

## 故障排查指南
- 常见错误码
  - permission_denied：麦克风/语音授权未授予或被拒绝
  - provider_not_configured：当前Provider不支持该操作或未正确配置
  - retryable：网络或识别异常，建议重试
- 定位步骤
  - 检查授权状态与权限请求流程
  - 核对Provider与配置项（语言、设备、执行模式）
  - 查看预加载日志中的错误码与原始快照
- 建议
  - 在startListening前调用授权状态查询与请求
  - 对可重试错误进行指数退避重试
  - 对于tencent-asr，确保凭据有效且账户已认证

**章节来源**
- [sttApi.ts:125-167](file://src/preload/stt/api/sttApi.ts#L125-L167)
- [sttIpcBridge.ts:55-91](file://src/preload/stt/api/sttIpcBridge.ts#L55-L91)
- [SpeechBridge.swift:229-246](file://src/main/stt/native/macos/SpeechBridge.swift#L229-L246)

## 结论
STT API通过清晰的分层与事件驱动机制，实现了跨进程的稳定语音转文本能力。预加载API负责统一接口与状态同步，IPC桥接保障权限与事件通路，主进程服务与原生桥接提供高性能识别引擎。遵循本文档的接口规范、事件处理与错误传播机制，可实现可靠、可维护的STT集成。

[本节为总结性内容，无需具体文件分析]

## 附录

### A. 接口定义与参数规范
- Provider标识
  - macos：本地流式识别
  - openai：OpenAI Whisper
  - tencent-asr：腾讯云ASR（支持server/byok两种执行模式）
- 配置项（SttListenConfig）
  - 基础：deviceId、language、autoCommitSilenceMs
  - VAD：sentenceWindowSec、sentenceTrimLeadingSilence、sentenceMinSpeechMs、vadEngine、vadCompactEnabled、sttTuningConfig
  - 腾讯ASR：tencentExecutionMode、tencentSecretId、tencentSecretKey
- 事件类型
  - partial：部分文本片段
  - final：最终文本片段
  - error：结构化错误对象，包含code/message/retryable/appCode

**章节来源**
- [types.ts:69-79](file://src/shared/stt/types.ts#L69-L79)
- [types.ts:48-64](file://src/shared/stt/types.ts#L48-L64)
- [types.ts:132-158](file://src/shared/stt/types.ts#L132-L158)

### B. IPC通道与数据序列化
- 通道名（STT_IPC_CHANNELS）
  - start/stop/updateConfig/authStatus/requestAuth/listDevices/partial/final/error
- 数据契约
  - 文本事件：字符串
  - 错误事件：结构化对象（含业务错误码）
  - 授权状态：布尔组合字段
- 序列化
  - Electron IPC自动序列化JS对象；错误对象通过JSON快照保留

**章节来源**
- [ipc.ts:3-13](file://src/shared/stt/ipc.ts#L3-L13)
- [registerMacSpeechSttIpc.ts:24-102](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L102)
- [sttIpcBridge.ts:51-124](file://src/preload/stt/api/sttIpcBridge.ts#L51-L124)

### C. 状态同步与一致性
- Provider切换
  - 运行中禁止直接切换；通过pending队列在停止后生效
- 事件绑定
  - 仅当存在订阅者时绑定；无订阅者自动解绑
- 一致性保障
  - 通过事件处理器与状态同步器确保订阅者始终接收来自当前Provider的事件

**章节来源**
- [sttApi.ts:74-81](file://src/preload/stt/api/sttApi.ts#L74-L81)
- [sttStateSync.ts:100-118](file://src/preload/stt/api/sttStateSync.ts#L100-L118)

### D. 使用示例与最佳实践
- 示例要点
  - 创建API实例并订阅事件（onPartial/onFinal/onError）
  - 调用startListening前检查授权状态并请求权限
  - 根据场景选择Provider与配置（macOS流式/第三方批量）
  - 对可重试错误进行退避重试
- 最佳实践
  - 合理设置VAD参数与finalize延迟
  - 在停止会话后及时释放资源
  - 使用日志记录关键参数与错误码，便于排障

[本节为概念性指导，无需具体文件分析]