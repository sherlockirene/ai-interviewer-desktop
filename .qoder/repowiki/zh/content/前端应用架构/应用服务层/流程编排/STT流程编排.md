# STT流程编排

<cite>
**本文引用的文件**
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [permissionWorkflow.ts](file://src/main/stt/macSpeech/permissionWorkflow.ts)
- [types.ts](file://src/main/stt/macSpeech/types.ts)
- [sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [sttEventHandlers.ts](file://src/preload/stt/api/sttEventHandlers.ts)
- [SttSessionController.ts](file://src/renderer/application/controllers/SttSessionController.ts)
- [sessionLifecycle.ts](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts)
- [eventReducer.ts](file://src/renderer/application/controllers/sttSession/eventReducer.ts)
- [providerPolicy.ts](file://src/renderer/application/controllers/sttSession/providerPolicy.ts)
- [InterviewApplicationTypes.ts](file://src/renderer/application/types/InterviewApplicationTypes.ts)
- [types.ts](file://src/shared/stt/types.ts)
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
本技术文档围绕“语音转写（STT）流程编排”展开，系统性阐述从音频捕获、授权与权限预检、实时转写到结果归并与UI反馈的完整链路。文档重点覆盖以下方面：
- 状态机设计与状态转换逻辑
- 事件驱动的处理器机制
- 授权与权限预检流程
- 错误处理策略与降级策略
- 流程编排中音频捕获、转写执行与结果反馈的协同
- 具体实现示例与测试策略、性能优化与故障恢复建议

## 项目结构
STT子系统在应用中采用“主进程桥接 + 预加载层编排 + 渲染层状态机”的分层设计：
- 主进程层：通过macOS Speech框架桥接，封装授权探测、权限预检与转写运行时。
- 预加载层：统一暴露STT API，负责设备访问、批次式转写控制、流式转写控制器、事件分发与状态同步。
- 渲染层：维护STT会话状态机，进行部分/最终文本归并、窗口化提交策略与UI展示模式切换。

```mermaid
graph TB
subgraph "渲染层"
R_UI["UI 组件"]
R_CTRL["SttSessionController<br/>状态机与事件归并"]
end
subgraph "预加载层"
P_API["sttApi<br/>统一入口"]
P_EVT["sttEventHandlers<br/>事件分发"]
P_STR["sttStreamingController<br/>流式控制"]
P_BAT["batchController<br/>批次式控制"]
end
subgraph "主进程层"
M_SRV["MacSpeechSttService<br/>授权+运行时"]
M_PERM["permissionWorkflow<br/>权限预检"]
end
R_UI --> R_CTRL
R_CTRL --> P_API
P_API --> P_EVT
P_API --> P_STR
P_API --> P_BAT
P_STR --> M_SRV
M_SRV --> M_PERM
```

图表来源
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [sttEventHandlers.ts:1-134](file://src/preload/stt/api/sttEventHandlers.ts#L1-L134)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)

章节来源
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)

## 核心组件
- 预加载STT API（sttApi）
  - 负责选择STT提供方、启动/停止监听、窗口化提交、设备列表查询、macOS授权状态与请求、事件订阅等。
  - 对外暴露startListening/stopListening/updateConfig/listInputDevices/getMacosAuthorizationStatus/requestMacosAuthorization等方法。
- 事件处理器（sttEventHandlers）
  - 维护部分文本、最终文本、错误、音量/波形等事件的监听集合，并通过IPC转发macOS事件。
- macOS STT服务（MacSpeechSttService）
  - 封装Speech框架桥接，提供授权状态探测、权限预检、启动/停止/更新配置等。
- 权限预检工作流（permissionWorkflow）
  - 执行麦克风与语音转写权限的预检、必要时启动授权桥接程序、根据平台架构决定是否跳过语音授权检查。
- 渲染层STT会话控制器（SttSessionController）
  - 维护连续监听状态与部分/最终文本，进行文本归并、窗口化提交状态管理与显示模式切换。

章节来源
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [sttEventHandlers.ts:1-134](file://src/preload/stt/api/sttEventHandlers.ts#L1-L134)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [SttSessionController.ts:1-254](file://src/renderer/application/controllers/SttSessionController.ts#L1-L254)

## 架构总览
下图展示了从UI触发到主进程授权与转写、再到渲染层状态机与UI反馈的端到端流程。

```mermaid
sequenceDiagram
participant UI as "UI"
participant Ctrl as "SttSessionController"
participant API as "sttApi"
participant EVT as "sttEventHandlers"
participant STR as "sttStreamingController"
participant SRV as "MacSpeechSttService"
participant PERM as "permissionWorkflow"
UI->>Ctrl : 触发开始监听
Ctrl->>API : startListening(config)
API->>STR : startListening(config)
STR->>SRV : start(config)
SRV->>PERM : ensurePermissionReady()
PERM-->>SRV : 权限就绪或抛出错误
SRV-->>STR : 启动成功/失败
STR-->>API : 返回
API-->>EVT : 分发partial/final/error
EVT-->>Ctrl : 更新状态与文本
Ctrl-->>UI : 渲染最新转写
```

图表来源
- [sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)
- [SttSessionController.ts:41-128](file://src/renderer/application/controllers/SttSessionController.ts#L41-L128)

## 详细组件分析

### 状态机与事件归并
- 状态定义
  - 渲染层SttState包含稳定状态（idle/listening）、可选字段（partialText/finalText/formattedFinalText/questionDisplayMode）以及窗口化提交相关字段（windowDurationSec/windowBufferedSec/commitInFlight/commitFailed/lastCommitAt）。
- 状态构建器
  - 提供buildListeningState/buildIdleState/buildListeningPartialState/buildListeningFinalState/buildResetState/buildClearTranscriptState等，用于在不同事件下生成新的SttState。
- 文本归并与去重
  - normalizePartialState与normalizeStreamingText负责去除重复后缀、合并缓冲区、裁剪最终文本；resolveFinalCommitText决定提交的最终文本来源。
- 窗口化策略
  - providerPolicy提供窗口时长与缓冲秒数的边界约束，避免越界。

```mermaid
flowchart TD
Start(["进入事件处理"]) --> CheckListening{"当前状态为 listening ?"}
CheckListening --> |否| Ignore["忽略事件"]
CheckListening --> |是| Normalize["归并部分文本<br/>normalizePartialState/normalizeStreamingText"]
Normalize --> HasChange{"有变化？"}
HasChange --> |否| End(["结束"])
HasChange --> |是| UpdateState["更新SttState<br/>buildListeningPartialState"]
UpdateState --> End
```

图表来源
- [SttSessionController.ts:72-96](file://src/renderer/application/controllers/SttSessionController.ts#L72-L96)
- [eventReducer.ts:28-62](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L28-L62)
- [sessionLifecycle.ts:52-80](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L52-L80)

章节来源
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)
- [eventReducer.ts:1-104](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L1-L104)
- [providerPolicy.ts:1-13](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L1-L13)

### 授权与权限预检
- 授权状态探测
  - MacSpeechSttService通过probeAuthorizationStatus获取麦克风与语音授权状态；若初始状态为not_determined，会进行一次短暂延时后重试。
- 权限预检工作流
  - ensurePermissionReady在未就绪时调用授权桥接程序（支持作为应用打开或直接命令行），监听stdout/stderr，根据退出码区分成功/可重试/拒绝；对x64平台追加延迟；最终再次探测确认。
  - shouldSkipSpeechAuthCheckForStreaming根据架构与授权尝试历史决定是否在流式阶段跳过语音授权检查。
- 请求授权
  - 若预检失败，调用requestAuthorizationViaWorkflow打开系统设置页面引导用户手动授权。

```mermaid
sequenceDiagram
participant S as "MacSpeechSttService"
participant W as "permissionWorkflow"
participant P as "probeAuthorizationStatus"
participant B as "授权桥接程序"
S->>P : 探测授权状态
P-->>S : 初始状态
alt 初始未授权
S->>W : ensurePermissionReady()
W->>B : 启动授权桥接
B-->>W : 退出码/信号
alt 成功
W-->>S : 权限就绪
else 可重试/拒绝
W-->>S : 抛出错误
S->>S : 打开系统设置引导
end
else 已授权
S-->>S : 跳过预检
end
```

图表来源
- [MacSpeechSttService.ts:49-97](file://src/main/stt/MacSpeechSttService.ts#L49-L97)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [types.ts:5-21](file://src/main/stt/macSpeech/types.ts#L5-L21)

章节来源
- [MacSpeechSttService.ts:121-136](file://src/main/stt/MacSpeechSttService.ts#L121-L136)
- [permissionWorkflow.ts:21-29](file://src/main/stt/macSpeech/permissionWorkflow.ts#L21-L29)
- [permissionWorkflow.ts:194-215](file://src/main/stt/macSpeech/permissionWorkflow.ts#L194-L215)

### 预加载层编排与事件分发
- 统一入口
  - sttApi根据providerName选择流式或批次式控制器；对macOS直接委托sttStreamingController，对其他提供方则初始化batchController并设置语言/设备/凭证等。
- 事件分发
  - sttEventHandlers维护多组监听集合，通过ipcRenderer订阅macOS事件（partial/final/error），并向渲染层广播。
- 状态同步
  - 通过createSttStateSync将事件映射到SttState并下发至UI。

```mermaid
classDiagram
class sttApi {
+getProvider()
+setProvider()
+startListening()
+stopListening()
+updateConfig()
+onPartial()
+onFinal()
+onError()
}
class sttEventHandlers {
+emitPartial()
+emitFinal()
+emitError()
+handleMacosPartial()
+handleMacosFinal()
+handleMacosError()
}
class sttStreamingController
class batchController
sttApi --> sttEventHandlers : "事件分发"
sttApi --> sttStreamingController : "macOS"
sttApi --> batchController : "OpenAI/Tencent"
```

图表来源
- [sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)

章节来源
- [sttApi.ts:72-193](file://src/preload/stt/api/sttApi.ts#L72-L193)
- [sttEventHandlers.ts:32-133](file://src/preload/stt/api/sttEventHandlers.ts#L32-L133)

### 主进程桥接与运行时
- MacSpeechSttService
  - 暴露start/stop/shutdown/updateConfig等方法；内部通过MacSpeechBridgeRuntime与授权桥接交互；维护permissionState与probeLogState。
- 运行时控制
  - 在start前执行ensurePermissionReady；根据skipSpeechAuthCheckForStreaming决定是否跳过语音授权检查；stop/shutdown安全释放资源。

章节来源
- [MacSpeechSttService.ts:30-149](file://src/main/stt/MacSpeechSttService.ts#L30-L149)

### 渲染层状态机与UI联动
- 控制器职责
  - SttSessionController提供startListening/stopListening/setPartialText/setFinalText/setFormattedFinalText/toggleQuestionDisplayMode/reset/clearTranscript等方法，配合sessionLifecycle与eventReducer实现状态与文本的正确流转。
- 窗口化提交
  - 通过setWindowDurationSec/setWindowBufferedSec/setCommitInFlight/setCommitFailed/markWindowCommitCompleted管理窗口化提交过程中的状态位，避免重复提交与失败重试风暴。

章节来源
- [SttSessionController.ts:23-253](file://src/renderer/application/controllers/SttSessionController.ts#L23-L253)
- [sessionLifecycle.ts:1-153](file://src/renderer/application/controllers/sttSession/sessionLifecycle.ts#L1-L153)
- [eventReducer.ts:64-79](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L64-L79)

## 依赖关系分析
- 类型与契约
  - shared/stt/types定义了SttProvider/SttStreamingProvider、SttStreamingEvent、SttListenConfig、SttTranscript等关键类型，保证主/预加载/渲染三层之间的契约一致。
- 内部类型
  - main/stt/macSpeech/types定义了SttEventHandlers、MacSpeechPermissionState、MacSpeechProbeLogState等，用于主进程内部事件与状态传递。
- 应用层类型
  - renderer/application/types/InterviewApplicationTypes定义了SttState与InterviewViewState，承载UI渲染所需的稳定状态与扩展字段。

```mermaid
graph LR
SH["shared/stt/types.ts"] --> MP["main/macSpeech/types.ts"]
SH --> RP["renderer/types/InterviewApplicationTypes.ts"]
MP --> MS["MacSpeechSttService.ts"]
MP --> PW["permissionWorkflow.ts"]
SH --> PA["preload/stt/api/sttApi.ts"]
PA --> SE["sttEventHandlers.ts"]
PA --> SSC["SttSessionController.ts"]
```

图表来源
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [types.ts:5-21](file://src/main/stt/macSpeech/types.ts#L5-L21)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)
- [MacSpeechSttService.ts:16-20](file://src/main/stt/MacSpeechSttService.ts#L16-L20)
- [sttApi.ts:4-9](file://src/preload/stt/api/sttApi.ts#L4-L9)

章节来源
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [types.ts:5-21](file://src/main/stt/macSpeech/types.ts#L5-L21)
- [InterviewApplicationTypes.ts:56-77](file://src/renderer/application/types/InterviewApplicationTypes.ts#L56-L77)

## 性能考量
- 窗口化提交节流
  - 通过providerPolicy限制windowDurationSec与windowBufferedSec，避免频繁提交导致的资源浪费与计费压力。
- 文本归并与去重
  - 使用normalizePartialState/normalizeStreamingText减少重复片段与抖动，降低后续处理成本。
- 平台差异优化
  - permissionWorkflow针对x64平台追加延迟，避免授权状态不稳定带来的反复探测；在特定架构下跳过语音授权检查以减少额外开销。
- 音频捕获与格式
  - 预加载层通过AudioCaptureSession与SystemAudioInput统一音频输入，确保格式与采样率符合下游要求，减少转写失败概率。

章节来源
- [providerPolicy.ts:3-12](file://src/renderer/application/controllers/sttSession/providerPolicy.ts#L3-L12)
- [eventReducer.ts:9-26](file://src/renderer/application/controllers/sttSession/eventReducer.ts#L9-L26)
- [permissionWorkflow.ts:143-145](file://src/main/stt/macSpeech/permissionWorkflow.ts#L143-L145)
- [sttApi.ts:114-122](file://src/preload/stt/api/sttApi.ts#L114-L122)

## 故障排查指南
- 常见错误与分类
  - provider_not_configured：提供方未配置或不支持。
  - permission_denied：麦克风或语音授权被拒绝。
  - retryable：授权桥接临时失败，可重试。
  - invalid_audio/unknown：音频无效或未知错误。
- 错误映射与上报
  - 预加载层在startListening失败时记录详细上下文（providerId、code、reason、错误快照等），便于定位问题。
- 授权问题
  - 若授权失败，优先检查permissionWorkflow的输出日志；确认授权桥接程序路径与参数正确；必要时引导用户打开系统设置手动授权。
- 状态异常
  - 若出现commitInFlight长时间为true或commitFailed频繁触发，检查窗口化提交策略与网络/计费状态；必要时降低windowDurationSec或延长autoCommitSilenceMs。

章节来源
- [types.ts:132-137](file://src/shared/stt/types.ts#L132-L137)
- [sttApi.ts:125-167](file://src/preload/stt/api/sttApi.ts#L125-L167)
- [permissionWorkflow.ts:114-141](file://src/main/stt/macSpeech/permissionWorkflow.ts#L114-L141)

## 结论
本STT流程编排通过清晰的分层设计与事件驱动机制，实现了从授权、音频捕获、转写执行到结果归并与UI反馈的完整闭环。状态机与文本归并策略确保了UI体验的稳定性，权限预检与降级策略提升了系统的鲁棒性。结合窗口化提交与平台差异优化，可在保证质量的同时提升性能与可靠性。

## 附录
- 实现示例（步骤化）
  - 初始化：调用sttApi.createSttAPI创建实例，设置providerName为'macos'或目标提供方。
  - 开始监听：调用startListening(config)，内部完成权限预检、设备访问与转写启动。
  - 处理事件：注册onPartial/onFinal/onError回调，渲染层SttSessionController自动更新状态。
  - 停止监听：调用stopListening，释放资源并恢复provider切换。
  - 授权请求：当授权失败时，调用requestMacosAuthorization，引导用户打开系统设置。
- 测试策略建议
  - 单元测试：对eventReducer与providerPolicy进行边界条件测试；对SttSessionController的状态转换进行状态机覆盖测试。
  - 集成测试：模拟权限预检成功/失败、授权桥接程序退出码、macOS事件流，验证错误映射与降级路径。
  - 回归测试：在不同平台架构（x64/arm64）与不同授权状态下验证shouldSkipSpeechAuthCheckForStreaming的行为一致性。
- 性能优化与故障恢复
  - 优化：合理设置windowDurationSec与autoCommitSilenceMs；启用文本去重与缓冲区合并；在x64平台利用跳过语音授权检查的策略。
  - 恢复：对可重试错误（如授权桥接失败）进行指数退避重试；对不可重试错误（如权限拒绝）引导用户修复并提供明确提示。