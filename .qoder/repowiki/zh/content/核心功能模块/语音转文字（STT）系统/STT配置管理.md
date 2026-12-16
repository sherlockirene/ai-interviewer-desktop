# STT配置管理

<cite>
**本文档引用的文件**
- [sttTuningConfig.ts](file://src/shared/stt/sttTuningConfig.ts)
- [sttTuningPresets.ts](file://src/shared/stt/sttTuningPresets.ts)
- [resolver.ts](file://src/preload/stt/config/resolver.ts)
- [tencentByokValidation.ts](file://src/preload/stt/config/tencentByokValidation.ts)
- [listMacAudioInputDevices.ts](file://src/main/stt/listMacAudioInputDevices.ts)
- [MacSpeechSttService.ts](file://src/main/stt/MacSpeechSttService.ts)
- [permissionWorkflow.ts](file://src/main/stt/macSpeech/permissionWorkflow.ts)
- [sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [types.ts](file://src/shared/stt/types.ts)
- [aiProviderConfigMigration.ts](file://src/shared/settings/aiProviderConfigMigration.ts)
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
本文件面向STT（语音转文本）配置管理，系统性阐述以下主题：
- 配置解析器：如何将用户配置规范化为可执行的采集参数
- 提供商解析与腾讯云BYOK验证：如何在不同提供商间切换并验证密钥有效性
- 调优配置与预设：如何通过sttTuningConfig与sttTuningPresets进行参数化调优
- 音频输入设备管理：如何枚举与选择macOS输入设备
- 配置验证、动态更新与迁移策略：如何保证配置安全、稳定与向前兼容
- 实操建议：配置示例、验证规则、优化建议与最佳实践

## 项目结构
围绕STT配置管理的关键目录与文件如下：
- 共享层（shared/stt）：定义调优配置模型、预设与通用类型
- 预加载层（preload/stt）：提供配置解析、腾讯云BYOK验证、API封装
- 主进程（main/stt）：macOS语音桥接服务、权限工作流、设备枚举
- 类型定义（shared/stt/types.ts）：统一的STT配置、事件与错误模型

```mermaid
graph TB
subgraph "共享层"
CFG["sttTuningConfig.ts"]
PRESET["sttTuningPresets.ts"]
TYPES["types.ts"]
end
subgraph "预加载层"
RESOLVER["config/resolver.ts"]
BYOK["config/tencentByokValidation.ts"]
API["api/sttApi.ts"]
end
subgraph "主进程"
MACSERVICE["MacSpeechSttService.ts"]
PERMWF["macSpeech/permissionWorkflow.ts"]
LISTDEV["listMacAudioInputDevices.ts"]
end
CFG --> API
PRESET --> API
TYPES --> API
RESOLVER --> API
BYOK --> API
API --> MACSERVICE
API --> PERMWF
MACSERVICE --> LISTDEV
```

**图表来源**
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)
- [sttTuningPresets.ts:1-92](file://src/shared/stt/sttTuningPresets.ts#L1-L92)
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)

**章节来源**
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)
- [sttTuningPresets.ts:1-92](file://src/shared/stt/sttTuningPresets.ts#L1-L92)
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

## 核心组件
- 调优配置模型与默认值：提供数值边界与布尔开关的规范化函数，确保配置在合理范围内且类型正确
- 预设配置：内置“均衡”“嘈杂房间”“轻声细语”“低延迟”等场景化预设，并支持从当前配置反推预设ID
- 配置解析器：将SttListenConfig解析为采集参数（采样率、通道数、分块大小、采集模式）
- 腾讯云BYOK验证：对SecretId/SecretKey进行TC3签名验证，映射错误码到应用错误模型
- 设备枚举：通过辅助程序或系统工具枚举macOS输入设备，去重并生成标准化设备列表
- 权限工作流：在启动前检查麦克风与语音授权，必要时引导用户打开系统设置
- API封装：统一路由macOS、OpenAI、腾讯云ASR三种提供商，暴露启动/停止、设备枚举、授权查询与凭据验证等能力

**章节来源**
- [sttTuningConfig.ts:3-196](file://src/shared/stt/sttTuningConfig.ts#L3-L196)
- [sttTuningPresets.ts:5-92](file://src/shared/stt/sttTuningPresets.ts#L5-L92)
- [resolver.ts:4-25](file://src/preload/stt/config/resolver.ts#L4-L25)
- [tencentByokValidation.ts:96-154](file://src/preload/stt/config/tencentByokValidation.ts#L96-L154)
- [listMacAudioInputDevices.ts:90-160](file://src/main/stt/listMacAudioInputDevices.ts#L90-L160)
- [permissionWorkflow.ts:34-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L216)
- [sttApi.ts:45-272](file://src/preload/stt/api/sttApi.ts#L45-L272)

## 架构总览
下图展示从渲染进程发起STT请求到主进程执行的完整路径，以及关键配置参与点。

```mermaid
sequenceDiagram
participant Renderer as "渲染进程"
participant Preload as "预加载层(sttApi)"
participant Resolver as "配置解析(resolver)"
participant BYOK as "腾讯云验证(tencentByokValidation)"
participant Main as "主进程(macOS服务)"
participant Perm as "权限工作流(permissionWorkflow)"
participant Devices as "设备枚举(listMacAudioInputDevices)"
Renderer->>Preload : "startListening(config)"
Preload->>Resolver : "resolveCaptureConfig(config)"
Resolver-->>Preload : "采集参数(系统/设备)"
alt 腾讯云ASR
Preload->>BYOK : "validateTencentByokCredential()"
BYOK-->>Preload : "{ok|error}"
end
Preload->>Main : "启动/更新会话"
Main->>Perm : "ensurePermissionReady()"
Perm-->>Main : "授权状态"
Main->>Devices : "listInputDevices()"
Devices-->>Main : "设备列表"
Main-->>Renderer : "事件 : partial/final/error"
```

**图表来源**
- [sttApi.ts:82-124](file://src/preload/stt/api/sttApi.ts#L82-L124)
- [resolver.ts:13-24](file://src/preload/stt/config/resolver.ts#L13-L24)
- [tencentByokValidation.ts:96-154](file://src/preload/stt/config/tencentByokValidation.ts#L96-L154)
- [MacSpeechSttService.ts:99-113](file://src/main/stt/MacSpeechSttService.ts#L99-L113)
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)
- [listMacAudioInputDevices.ts:90-160](file://src/main/stt/listMacAudioInputDevices.ts#L90-L160)

## 详细组件分析

### 组件A：调优配置与预设（sttTuningConfig 与 sttTuningPresets）
- 设计要点
  - 使用类型约束与默认值保障健壮性
  - 数值字段采用边界夹取与整数约束，布尔字段进行显式归一化
  - 预设通过与默认值合并形成场景化配置，并提供“自定义”识别逻辑
- 关键流程
  - 归一化：遍历字段，分别调用布尔归一化或数值夹取
  - 预设匹配：逐项比较当前配置与预设，若完全一致则返回对应ID，否则标记为custom

```mermaid
flowchart TD
Start(["开始"]) --> Normalize["遍历字段<br/>布尔归一化/数值夹取"]
Normalize --> Defaults["应用默认值"]
Defaults --> PresetMatch{"是否匹配任一预设?"}
PresetMatch --> |是| ReturnPreset["返回预设ID"]
PresetMatch --> |否| ReturnCustom["返回'custom'"]
ReturnPreset --> End(["结束"])
ReturnCustom --> End
```

**图表来源**
- [sttTuningConfig.ts:98-196](file://src/shared/stt/sttTuningConfig.ts#L98-L196)
- [sttTuningPresets.ts:69-92](file://src/shared/stt/sttTuningPresets.ts#L69-L92)

**章节来源**
- [sttTuningConfig.ts:3-196](file://src/shared/stt/sttTuningConfig.ts#L3-L196)
- [sttTuningPresets.ts:5-92](file://src/shared/stt/sttTuningPresets.ts#L5-L92)

### 组件B：配置解析器（resolver）
- 功能：根据SttListenConfig决定采集模式（系统或指定设备），并提供默认采样率、通道数与分块大小
- 关键点：当deviceId非“system”时切换为device模式；否则保持系统模式

```mermaid
flowchart TD
A["输入: SttListenConfig"] --> B{"deviceId 是否存在且不为 'system'?"}
B --> |是| C["mode= 'device'<br/>附加 deviceId"]
B --> |否| D["mode= 'system'<br/>使用默认参数"]
C --> E["输出: 采集配置"]
D --> E
```

**图表来源**
- [resolver.ts:13-24](file://src/preload/stt/config/resolver.ts#L13-L24)

**章节来源**
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [types.ts:47-79](file://src/shared/stt/types.ts#L47-L79)

### 组件C：腾讯云BYOK验证（tencentByokValidation）
- 功能：对SecretId/SecretKey进行TC3-HMAC-SHA256签名，调用STS GetCallerIdentity进行验证
- 错误映射：将特定错误码映射为应用错误模型中的“未配置/鉴权失败/时钟偏差”等
- 返回：成功/失败及对应的错误对象

```mermaid
flowchart TD
S["输入: secretId, secretKey"] --> Trim["去空白"]
Trim --> Empty{"为空?"}
Empty --> |是| Err["返回: provider_not_configured"]
Empty --> |否| Sign["构建Authorization头"]
Sign --> Call["POST sts.tencentcloudapi.com"]
Call --> Resp{"响应ok且无错误码?"}
Resp --> |是| Ok["返回: ok=true"]
Resp --> |否| Map["映射错误码为AppError"]
Map --> Err2["返回: ok=false, error"]
```

**图表来源**
- [tencentByokValidation.ts:96-154](file://src/preload/stt/config/tencentByokValidation.ts#L96-L154)

**章节来源**
- [tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)

### 组件D：音频输入设备枚举（listMacAudioInputDevices）
- 功能：优先使用辅助可执行文件列出设备；失败时回退至system_profiler，解析SPAudioDataType并去重
- 输出：标准化设备列表（deviceId、label）

```mermaid
flowchart TD
Start["开始"] --> Helper["解析辅助可执行文件路径"]
Helper --> HasHelper{"存在辅助程序?"}
HasHelper --> |是| Exec["execFile 辅助程序 --list-devices"]
Exec --> Parse{"解析JSON成功?"}
Parse --> |是| Return1["返回设备列表"]
Parse --> |否| Fallback["execFile system_profiler SPAudioDataType -json"]
HasHelper --> |否| Fallback
Fallback --> Parse2{"解析JSON成功?"}
Parse2 --> |是| Dedup["去重并返回"]
Parse2 --> |否| Empty["返回空数组"]
```

**图表来源**
- [listMacAudioInputDevices.ts:90-160](file://src/main/stt/listMacAudioInputDevices.ts#L90-L160)

**章节来源**
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)

### 组件E：macOS权限工作流（permissionWorkflow）
- 功能：在启动前探测授权状态，必要时调起授权桥接程序，等待授权完成，最后验证麦克风与语音授权
- 特殊处理：针对x64架构与首次授权尝试的跳过策略

```mermaid
flowchart TD
P0["探测初始授权"] --> Check{"麦克风&语音已授权?"}
Check --> |是| Ready["标记permissionReady=true<br/>按架构决定跳过策略"]
Check --> |否| Launch["解析授权桥接命令/参数"]
Launch --> Spawn["spawn 执行授权流程"]
Spawn --> Exit{"退出码=0?"}
Exit --> |是| Verify["再次探测授权"]
Verify --> Final{"麦克风&语音已授权?"}
Final --> |是| Ready
Final --> |否| Handle["记录日志并抛出权限拒绝错误"]
Exit --> |否| Signal{"是否有信号?"}
Signal --> |是| Retry["抛出可重试错误"]
Signal --> |否| Deny["抛出权限拒绝错误"]
```

**图表来源**
- [permissionWorkflow.ts:34-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L34-L189)

**章节来源**
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)

### 组件F：STT API封装（sttApi）
- 功能：统一暴露start/stop/update/listDevices/getAuthStatus/requestAuth/validateByok等方法
- 逻辑要点：
  - 根据provider选择控制器（macOS流式或批量控制器）
  - 对腾讯云ASR进行鉴权前置检查
  - 解析采集配置并确保音频访问
  - 暴露事件订阅接口（部分/最终/错误/音量）

```mermaid
sequenceDiagram
participant R as "调用方"
participant API as "sttApi"
participant C as "控制器"
participant M as "macOS服务"
R->>API : "setProvider/startListening(config)"
API->>C : "根据provider初始化控制器"
API->>API : "resolveCaptureConfig/ensureAudioAccess"
API->>C : "start(config)"
C->>M : "启动/更新/枚举设备"
M-->>C : "事件 : partial/final/error"
C-->>API : "事件转发"
API-->>R : "事件回调"
```

**图表来源**
- [sttApi.ts:72-272](file://src/preload/stt/api/sttApi.ts#L72-L272)

**章节来源**
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)

## 依赖关系分析
- 预加载层依赖共享层的类型与配置模型
- 预加载层在启动前调用解析器与验证器
- 主进程服务依赖权限工作流与设备枚举
- API层作为门面，协调预加载与主进程

```mermaid
graph LR
Types["types.ts"] --> CFG["sttTuningConfig.ts"]
CFG --> PRESET["sttTuningPresets.ts"]
Types --> API["sttApi.ts"]
CFG --> API
PRESET --> API
API --> RES["resolver.ts"]
API --> BYOK["tencentByokValidation.ts"]
API --> MAC["MacSpeechSttService.ts"]
MAC --> WF["permissionWorkflow.ts"]
MAC --> DEV["listMacAudioInputDevices.ts"]
```

**图表来源**
- [types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [sttTuningConfig.ts:1-196](file://src/shared/stt/sttTuningConfig.ts#L1-L196)
- [sttTuningPresets.ts:1-92](file://src/shared/stt/sttTuningPresets.ts#L1-L92)
- [resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)
- [permissionWorkflow.ts:1-216](file://src/main/stt/macSpeech/permissionWorkflow.ts#L1-L216)
- [listMacAudioInputDevices.ts:1-160](file://src/main/stt/listMacAudioInputDevices.ts#L1-L160)

**章节来源**
- [sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [MacSpeechSttService.ts:1-150](file://src/main/stt/MacSpeechSttService.ts#L1-L150)

## 性能考量
- 采集参数
  - 采样率与通道数影响CPU占用与网络传输开销，建议在低延迟预设中降低采样率与通道数
  - 分块大小影响端到端延迟与内存占用，需在稳定性与延迟之间平衡
- 调优参数
  - 预卷/驻留/合并间隙等参数直接影响VAD效果与断句质量，应结合场景调整
  - 队列上限与降级阈值用于控制资源占用与异常恢复
- 设备枚举
  - 优先使用辅助程序以减少系统调用开销；失败回退时避免重复解析
- 权限工作流
  - 避免频繁触发授权流程；在x64架构下利用跳过策略减少等待

[本节为通用指导，无需具体文件来源]

## 故障排除指南
- 腾讯云BYOK验证失败
  - 现象：返回“未配置/鉴权失败/时钟偏差/网络错误”
  - 排查：确认SecretId/SecretKey有效且无多余空白字符；检查本地时间同步；确认网络可达
  - 参考：错误映射与验证流程
- macOS权限不足
  - 现象：启动时报权限拒绝或授权未确定
  - 排查：通过请求授权接口打开系统设置；确认麦克风与语音授权均已通过
  - 参考：权限工作流与授权状态探测
- 设备列表为空
  - 现象：无法枚举到可用输入设备
  - 排查：确认辅助程序存在且可执行；回退到system_profiler路径；检查系统音频设置
- 配置越界或类型错误
  - 现象：参数被重置为默认值或报错
  - 排查：检查数值范围与整数要求；确认布尔字段类型

**章节来源**
- [tencentByokValidation.ts:17-50](file://src/preload/stt/config/tencentByokValidation.ts#L17-L50)
- [permissionWorkflow.ts:164-189](file://src/main/stt/macSpeech/permissionWorkflow.ts#L164-L189)
- [listMacAudioInputDevices.ts:96-131](file://src/main/stt/listMacAudioInputDevices.ts#L96-L131)
- [sttTuningConfig.ts:32-96](file://src/shared/stt/sttTuningConfig.ts#L32-L96)

## 结论
本文档梳理了STT配置管理的关键构件：调优配置与预设、配置解析、腾讯云BYOK验证、设备枚举与权限工作流，并通过序列图与流程图展示了它们之间的协作关系。遵循本文的最佳实践与故障排除步骤，可在多提供商、多场景下获得稳定、可维护且高性能的STT配置体系。

[本节为总结性内容，无需具体文件来源]

## 附录

### 配置验证规则与边界
- 数值字段边界与整数要求
  - 示例：captureWindowSec、preRollMs、hangoverMs、mergeGapMs、minSpeechMs、maxQueuePending、degradeFailThreshold、recoverProbeSec、patchHighlightMs等均有限制范围与整数约束
- 布尔字段
  - 仅接受布尔值，否则使用默认值
- 预设匹配
  - 当所有字段与某一预设完全一致时，视为该预设；否则为custom

**章节来源**
- [sttTuningConfig.ts:70-96](file://src/shared/stt/sttTuningConfig.ts#L70-L96)
- [sttTuningPresets.ts:69-92](file://src/shared/stt/sttTuningPresets.ts#L69-L92)

### 动态配置更新与迁移策略
- 动态更新
  - macOS提供商支持运行时更新配置（如采样率、通道数、设备ID等）
  - 其他提供商在停止后生效
- 迁移策略
  - 历史遗留的顶层AI提供商配置字段迁移到providerConfigs结构内
  - 支持优先使用新/旧值的策略，确保平滑过渡

**章节来源**
- [sttApi.ts:237-242](file://src/preload/stt/api/sttApi.ts#L237-L242)
- [aiProviderConfigMigration.ts:95-150](file://src/shared/settings/aiProviderConfigMigration.ts#L95-L150)

### 配置示例与最佳实践
- 示例
  - 低延迟场景：降低captureWindowSec、hangoverMs、mergeGapMs，关闭sileroRefineEnabled
  - 嘈杂房间：提高preRollMs、hangoverMs、mergeGapMs与minSpeechMs，增强能量门控
  - 轻声细语：降低minSpeechMs，适度提升sendRefineWaitMs与refineSliceSec
- 最佳实践
  - 在生产环境启用默认边界与布尔归一化，避免异常配置
  - 使用预设作为起点，再微调参数
  - 对腾讯云BYOK在启动前进行显式验证
  - 合理设置队列上限与降级阈值，防止资源耗尽
  - 在x64架构下利用权限跳过策略减少等待

[本节为通用指导，无需具体文件来源]