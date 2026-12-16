# STT配置管理

<cite>
**本文引用的文件**
- [src/preload/stt/config/resolver.ts](file://src/preload/stt/config/resolver.ts)
- [src/preload/stt/config/tencentByokValidation.ts](file://src/preload/stt/config/tencentByokValidation.ts)
- [src/shared/stt/types.ts](file://src/shared/stt/types.ts)
- [src/preload/stt/api/sttApi.ts](file://src/preload/stt/api/sttApi.ts)
- [src/preload/stt/errors/errorMapper.ts](file://src/preload/stt/errors/errorMapper.ts)
- [src/main/settings/registerSettingsIpc.ts](file://src/main/settings/registerSettingsIpc.ts)
- [src/preload/settings/settingsAPI.ts](file://src/preload/settings/settingsAPI.ts)
- [src/shared/settings/ipc.ts](file://src/shared/settings/ipc.ts)
- [src/preload/secrets/byokSecretsAPI.ts](file://src/preload/secrets/byokSecretsAPI.ts)
- [src/shared/settings/aiProviderConfigMigration.ts](file://src/shared/settings/aiProviderConfigMigration.ts)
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
本技术文档聚焦于 STT（语音转文本）配置管理模块，系统性阐述以下内容：
- STT 配置解析器的设计架构与配置项管理机制
- 配置解析的优先级策略、默认值处理与动态更新机制
- 腾讯云 BYOK 验证的实现原理、密钥验证流程与安全策略
- 配置管理的错误处理、配置迁移与版本兼容性保证
- 使用示例、最佳实践与故障排除指南
- 完整实现代码与自定义配置扩展指导

## 项目结构
STT 配置管理涉及 preload 层（渲染进程桥接）、共享类型与错误映射、主进程设置存储以及 BYOK 密钥桥接等模块。关键文件分布如下：
- preload 配置解析与验证：resolver.ts、tencentByokValidation.ts
- 共享类型与事件：types.ts
- preload STT API 暴露与控制流：sttApi.ts
- 错误映射与日志：errorMapper.ts
- 设置持久化（主进程/IPC）：registerSettingsIpc.ts、settingsAPI.ts、ipc.ts
- BYOK 密钥桥接：byokSecretsAPI.ts
- AI Provider 配置迁移：aiProviderConfigMigration.ts

```mermaid
graph TB
subgraph "预加载(Preload)"
A["sttApi.ts<br/>暴露 STT API"]
B["resolver.ts<br/>默认值与捕获配置解析"]
C["tencentByokValidation.ts<br/>腾讯云 BYOK 验证"]
D["errorMapper.ts<br/>错误映射"]
E["settingsAPI.ts<br/>设置读写(预加载)"]
F["byokSecretsAPI.ts<br/>BYOK 密钥桥接(预加载)"]
end
subgraph "共享类型"
G["types.ts<br/>STT 类型与事件"]
H["settings ipc.ts<br/>设置 IPC 通道名"]
end
subgraph "主进程"
I["registerSettingsIpc.ts<br/>设置持久化(主进程)"]
end
A --> B
A --> C
A --> D
A --> G
E --> H
E --> I
F --> G
```

图表来源
- [src/preload/stt/api/sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [src/preload/stt/config/resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [src/preload/stt/config/tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/preload/settings/settingsAPI.ts:1-21](file://src/preload/settings/settingsAPI.ts#L1-L21)
- [src/shared/settings/ipc.ts:1-7](file://src/shared/settings/ipc.ts#L1-L7)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

章节来源
- [src/preload/stt/api/sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [src/preload/stt/config/resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [src/preload/stt/config/tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/preload/settings/settingsAPI.ts:1-21](file://src/preload/settings/settingsAPI.ts#L1-L21)
- [src/shared/settings/ipc.ts:1-7](file://src/shared/settings/ipc.ts#L1-L7)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

## 核心组件
- 配置解析器（resolver.ts）
  - 提供默认音频捕获参数与设备模式解析逻辑
  - 将传入的监听配置归一化为可执行的捕获配置
- 腾讯云 BYOK 验证（tencentByokValidation.ts）
  - 实现 TC3-HMAC-SHA256 签名算法与 STS GetCallerIdentity 调用
  - 将服务端错误映射为应用级错误码，支持重试与不可重试场景
- STT API（sttApi.ts）
  - 统一对外暴露 STT 控制与事件订阅接口
  - 支持 macOS、OpenAI、腾讯云 ASR 多提供商切换
  - 集成 BYOK 凭据验证与权限检查
- 错误映射（errorMapper.ts）
  - 将底层异常映射为统一的 AppError 结构，区分可重试与不可重试
- 设置持久化（settingsAPI.ts + registerSettingsIpc.ts + ipc.ts）
  - 提供键值设置的 IPC 读写能力，主进程负责落盘
- BYOK 密钥桥接（byokSecretsAPI.ts）
  - 预加载侧访问主进程 BYOK 密钥存储的统一入口
- 共享类型（types.ts）
  - 定义 STT Provider、事件、会话、VAD 等核心类型
- AI Provider 配置迁移（aiProviderConfigMigration.ts）
  - 历史配置字段折叠与兼容处理，支持优先级策略

章节来源
- [src/preload/stt/config/resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [src/preload/stt/config/tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)
- [src/preload/stt/api/sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)
- [src/preload/settings/settingsAPI.ts:1-21](file://src/preload/settings/settingsAPI.ts#L1-L21)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/shared/settings/ipc.ts:1-7](file://src/shared/settings/ipc.ts#L1-L7)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)
- [src/shared/settings/aiProviderConfigMigration.ts:1-150](file://src/shared/settings/aiProviderConfigMigration.ts#L1-L150)

## 架构总览
下图展示 STT 配置管理在运行时的关键交互：渲染进程通过 preload API 发起 STT 会话，preload 解析配置并根据提供商选择不同控制器；当使用腾讯云 ASR 的 BYOK 模式时，先进行凭据验证，再进入批量转写流程。

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant P as "preload STT API(sttApi.ts)"
participant CFG as "配置解析(resolver.ts)"
participant BYOK as "BYOK验证(tencentByokValidation.ts)"
participant CTRL as "控制器(batch/streaming)"
participant ERR as "错误映射(errorMapper.ts)"
R->>P : "startListening(config)"
P->>CFG : "resolveCaptureConfig(config)"
CFG-->>P : "捕获配置(默认/设备模式)"
alt "提供商=腾讯云ASR"
P->>BYOK : "validateTencentByokCredential({secretId, secretKey})"
BYOK-->>P : "{ok : true/false, error?}"
alt "验证失败"
P->>ERR : "mapOpenAiError/通用错误映射"
ERR-->>R : "抛出AppError"
else "验证成功"
P->>CTRL : "setProvider('tencent-asr')"
P->>CTRL : "start(config)"
end
else "其他提供商或macOS"
P->>CTRL : "start(config)"
end
CTRL-->>R : "事件 : partial/final/error"
```

图表来源
- [src/preload/stt/api/sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [src/preload/stt/config/resolver.ts:13-24](file://src/preload/stt/config/resolver.ts#L13-L24)
- [src/preload/stt/config/tencentByokValidation.ts:96-153](file://src/preload/stt/config/tencentByokValidation.ts#L96-L153)
- [src/preload/stt/errors/errorMapper.ts:15-35](file://src/preload/stt/errors/errorMapper.ts#L15-L35)

## 详细组件分析

### 配置解析器与默认值处理
- 默认音频参数
  - 采样率、声道数、分片大小、捕获模式（系统/设备）
- 设备模式解析
  - 当显式指定 deviceId 且不等于“system”时，切换到设备模式
  - 否则保持系统模式
- 优先级策略
  - 以传入配置为准；若未提供，则采用默认值
  - 设备模式优先于系统模式（仅在明确指定设备时生效）

```mermaid
flowchart TD
Start(["开始"]) --> CheckDevice["检查是否提供deviceId且不为'system'"]
CheckDevice --> |是| SetDevice["设置mode='device'<br/>并记录deviceId"]
CheckDevice --> |否| SetSystem["保持mode='system'<br/>使用系统音频源"]
SetDevice --> Return["返回合并后的捕获配置"]
SetSystem --> Return
```

图表来源
- [src/preload/stt/config/resolver.ts:13-24](file://src/preload/stt/config/resolver.ts#L13-L24)

章节来源
- [src/preload/stt/config/resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)

### 腾讯云 BYOK 验证与安全策略
- 验证目标
  - 通过 STS GetCallerIdentity 接口验证 SecretId/SecretKey 的有效性
- 签名算法
  - TC3-HMAC-SHA256：构造 Canonical Request、StringToSign 并计算签名
  - 使用 X-TC-* 请求头传递动作、时间戳与版本
- 错误映射
  - 依据服务端返回的错误码与 HTTP 状态码映射为应用级错误
  - 区分“凭证缺失/无效/过期/鉴权失败”与“网络/可重试”类错误
- 安全要点
  - 仅在必要时发起验证请求，避免泄露密钥
  - 返回的错误信息经过统一映射，不直接透传敏感细节

```mermaid
sequenceDiagram
participant C as "调用方"
participant V as "validateTencentByokCredential"
participant S as "腾讯云STS"
C->>V : "输入{secretId, secretKey}"
V->>V : "构建Authorization头(含TC3签名)"
V->>S : "POST / GetCallerIdentity"
S-->>V : "JSON响应(Error.Code?)"
alt "响应非2xx或含错误码"
V-->>C : "{ok : false, error : 映射后的AppError}"
else "成功"
V-->>C : "{ok : true}"
end
```

图表来源
- [src/preload/stt/config/tencentByokValidation.ts:96-153](file://src/preload/stt/config/tencentByokValidation.ts#L96-L153)

章节来源
- [src/preload/stt/config/tencentByokValidation.ts:1-154](file://src/preload/stt/config/tencentByokValidation.ts#L1-L154)

### STT API 与动态更新机制
- 提供商切换
  - 运行中可切换提供商；若正在录音，延迟到停止后生效
- 事件与状态同步
  - 通过状态同步器订阅 partial/final/error/音量等事件
- 动态更新
  - macOS 模式支持运行中更新配置（如语言、VAD 参数）
- 权限与设备
  - 在启动前确保麦克风/屏幕录制权限
  - 列举可用输入设备（macOS）

```mermaid
classDiagram
class SttAPI {
+getProvider()
+setProvider(provider)
+startListening(config?)
+stopListening()
+commitWindowNow()
+clearWindowNow()
+previewWindowAudio(input?)
+debugRefineWindowNow()
+updateConfig(config)
+listInputDevices()
+getMacosAuthorizationStatus()
+requestMacosAuthorization()
+validateTencentByokCredentials(input)
+onPartial(listener)
+onFinal(listener)
+onError(listener)
+onLevel(listener)
}
```

图表来源
- [src/preload/stt/api/sttApi.ts:45-271](file://src/preload/stt/api/sttApi.ts#L45-L271)

章节来源
- [src/preload/stt/api/sttApi.ts:1-272](file://src/preload/stt/api/sttApi.ts#L1-L272)

### 错误处理与映射
- OpenAI 风格错误映射
  - 401/403 -> 未配置/鉴权失败
  - 429/5xx -> 可重试
  - 其他 -> 可重试兜底
- 捕获阶段错误映射
  - 基于浏览器 MediaStream 异常名称与消息关键字识别
  - 权限拒绝、设备不存在、设备不可读、约束冲突、未知等分类
- 日志与可观测
  - 记录提供商、设备模式、错误码与原因，便于定位问题

章节来源
- [src/preload/stt/errors/errorMapper.ts:1-144](file://src/preload/stt/errors/errorMapper.ts#L1-L144)

### 设置持久化与迁移
- 设置持久化
  - 预加载侧通过 IPC 调用主进程读写 settings.json
  - 主进程负责文件读写与容错（文件不存在/解析失败时回退空对象）
- 配置迁移
  - 将历史顶层字段折叠进 providerConfigs，并支持“优先使用旧值”的策略
  - 保证新旧版本配置的兼容性与平滑过渡

章节来源
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/preload/settings/settingsAPI.ts:1-21](file://src/preload/settings/settingsAPI.ts#L1-L21)
- [src/shared/settings/ipc.ts:1-7](file://src/shared/settings/ipc.ts#L1-L7)
- [src/shared/settings/aiProviderConfigMigration.ts:1-150](file://src/shared/settings/aiProviderConfigMigration.ts#L1-L150)

## 依赖关系分析
- 模块耦合
  - sttApi.ts 依赖 resolver.ts、tencentByokValidation.ts、errorMapper.ts 与共享类型
  - settingsAPI.ts 依赖 shared/settings/ipc.ts 与主进程 registerSettingsIpc.ts
  - byokSecretsAPI.ts 作为 BYOK 密钥访问桥接，供 STT 流程在需要时使用
- 外部依赖
  - fetch 用于腾讯云 STS 调用
  - node:crypto 用于签名计算
- 循环依赖
  - 未见循环导入；各模块职责清晰，通过 IPC 与共享类型解耦

```mermaid
graph LR
STTAPI["sttApi.ts"] --> RES["resolver.ts"]
STTAPI --> BYOK["tencentByokValidation.ts"]
STTAPI --> ERR["errorMapper.ts"]
STTAPI --> TYPES["shared/stt/types.ts"]
SETAPI["settingsAPI.ts"] --> IPC["shared/settings/ipc.ts"]
IPC --> MAINSET["registerSettingsIpc.ts"]
BYOKE["byokSecretsAPI.ts"] --> TYPES
```

图表来源
- [src/preload/stt/api/sttApi.ts:1-30](file://src/preload/stt/api/sttApi.ts#L1-L30)
- [src/preload/stt/config/resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [src/preload/stt/config/tencentByokValidation.ts:1-10](file://src/preload/stt/config/tencentByokValidation.ts#L1-L10)
- [src/preload/stt/errors/errorMapper.ts:1-3](file://src/preload/stt/errors/errorMapper.ts#L1-L3)
- [src/preload/settings/settingsAPI.ts:1-21](file://src/preload/settings/settingsAPI.ts#L1-L21)
- [src/shared/settings/ipc.ts:1-7](file://src/shared/settings/ipc.ts#L1-L7)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

章节来源
- [src/preload/stt/api/sttApi.ts:1-30](file://src/preload/stt/api/sttApi.ts#L1-L30)
- [src/preload/stt/config/resolver.ts:1-25](file://src/preload/stt/config/resolver.ts#L1-L25)
- [src/preload/stt/config/tencentByokValidation.ts:1-10](file://src/preload/stt/config/tencentByokValidation.ts#L1-L10)
- [src/preload/stt/errors/errorMapper.ts:1-3](file://src/preload/stt/errors/errorMapper.ts#L1-L3)
- [src/preload/settings/settingsAPI.ts:1-21](file://src/preload/settings/settingsAPI.ts#L1-L21)
- [src/shared/settings/ipc.ts:1-7](file://src/shared/settings/ipc.ts#L1-L7)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/shared/stt/types.ts:1-200](file://src/shared/stt/types.ts#L1-L200)

## 性能考量
- 音频捕获参数
  - 合理设置采样率与分片大小，平衡实时性与资源占用
- 批量转写 vs 实时流
  - 腾讯云 ASR 的窗口提交/清理/预览/精炼能力适合长句与连续流式场景
- 错误重试
  - 对 429/5xx 与网络异常采用可重试策略，避免对用户造成感知抖动
- 日志与可观测
  - 在关键路径记录 provider、设备模式与错误码，便于性能与稳定性分析

## 故障排除指南
- 无法启动录音
  - 检查权限：macOS 下麦克风/语音识别授权状态
  - 设备是否存在：确认设备 ID 是否有效
  - 参考错误映射中的“权限拒绝/设备不存在/设备不可读/约束冲突/未知”
- 鉴权失败
  - OpenAI：检查 API Key 与 Base URL
  - 腾讯云 ASR：使用 validateTencentByokCredentials 校验密钥
  - 若返回“凭证未配置/无效/过期/鉴权失败”，按提示修正
- 网络异常
  - 返回“可重试”错误时，建议指数退避后重试
- 配置不生效
  - macOS 模式支持运行中更新配置；其他提供商需在启动前设置
  - 确认配置已正确解析（设备模式/系统模式）

章节来源
- [src/preload/stt/errors/errorMapper.ts:37-143](file://src/preload/stt/errors/errorMapper.ts#L37-L143)
- [src/preload/stt/api/sttApi.ts:82-168](file://src/preload/stt/api/sttApi.ts#L82-L168)
- [src/preload/stt/config/tencentByokValidation.ts:144-153](file://src/preload/stt/config/tencentByokValidation.ts#L144-L153)

## 结论
STT 配置管理模块通过清晰的解析器、统一的错误映射与可扩展的提供商接口，实现了跨平台、多提供商的稳定转写能力。BYOK 验证与密钥桥接保障了云端服务的安全接入；设置持久化与配置迁移提升了用户体验与版本兼容性。建议在生产环境中结合日志与监控，持续优化音频参数与错误重试策略。

## 附录

### 使用示例与最佳实践
- 初始化 STT API
  - 通过 preload 暴露的 createSttAPI 创建实例
  - 在渲染进程中订阅 partial/final/error 事件
- 选择提供商
  - macOS：本地实时转写，支持设备列表与授权状态查询
  - OpenAI：远程批量转写，需提供 API Key 与 Base URL
  - 腾讯云 ASR：支持 server 与 byok 两种执行模式
- 配置优先级
  - 显式配置 > 环境变量 > 默认值
  - 腾讯云 ASR 的 BYOK 需在认证后方可使用
- 最佳实践
  - 在启动前确保权限与设备可用
  - 对网络错误与 429/5xx 采用指数退避重试
  - 使用 validateTencentByokCredentials 预检密钥
  - 通过设置持久化保存用户偏好的提供商与设备

章节来源
- [src/preload/stt/api/sttApi.ts:45-124](file://src/preload/stt/api/sttApi.ts#L45-L124)
- [src/preload/stt/config/resolver.ts:13-24](file://src/preload/stt/config/resolver.ts#L13-L24)
- [src/preload/stt/config/tencentByokValidation.ts:96-153](file://src/preload/stt/config/tencentByokValidation.ts#L96-L153)

### 自定义配置扩展指导
- 新增提供商
  - 在共享类型中定义新的 ProviderId 与配置结构
  - 在 sttApi.ts 中扩展 startListening 分支逻辑
  - 如需凭据验证，参考 tencentByokValidation.ts 的签名与错误映射模式
- 新增配置项
  - 在 SttListenConfig 或对应 ProviderConfig 中添加字段
  - 在 resolver.ts 或相应解析函数中处理默认值与优先级
  - 在控制器中消费新配置，确保向下游提供者传递
- 迁移与兼容
  - 若涉及历史字段变更，参考 aiProviderConfigMigration.ts 的折叠与优先级策略
  - 通过主进程设置持久化与 preload 设置 API 保持用户数据一致

章节来源
- [src/shared/stt/types.ts:69-79](file://src/shared/stt/types.ts#L69-L79)
- [src/preload/stt/api/sttApi.ts:82-124](file://src/preload/stt/api/sttApi.ts#L82-L124)
- [src/preload/stt/config/tencentByokValidation.ts:96-153](file://src/preload/stt/config/tencentByokValidation.ts#L96-L153)
- [src/shared/settings/aiProviderConfigMigration.ts:98-139](file://src/shared/settings/aiProviderConfigMigration.ts#L98-L139)