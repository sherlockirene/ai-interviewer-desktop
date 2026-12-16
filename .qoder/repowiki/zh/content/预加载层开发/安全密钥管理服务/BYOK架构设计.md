# BYOK架构设计

<cite>
**本文引用的文件**
- [src/main/secrets/byokCredentialManager.ts](file://src/main/secrets/byokCredentialManager.ts)
- [src/main/secrets/byokKeyManager.ts](file://src/main/secrets/byokKeyManager.ts)
- [src/main/secrets/byokProfileManager.ts](file://src/main/secrets/byokProfileManager.ts)
- [src/main/secrets/mainByokSecretsService.ts](file://src/main/secrets/mainByokSecretsService.ts)
- [src/main/secrets/registerByokSecretsIpc.ts](file://src/main/secrets/registerByokSecretsIpc.ts)
- [src/preload/secrets/byokSecretsAPI.ts](file://src/preload/secrets/byokSecretsAPI.ts)
- [src/main/secrets/mainByokSecretsPersistence.ts](file://src/main/secrets/mainByokSecretsPersistence.ts)
- [src/main/secrets/byokOperationWrapper.ts](file://src/main/secrets/byokOperationWrapper.ts)
- [src/main/secrets/byokSecretsStateFns.ts](file://src/main/secrets/byokSecretsStateFns.ts)
- [src/main/secrets/byokSecretsValidateFns.ts](file://src/main/secrets/byokSecretsValidateFns.ts)
- [src/main/secrets/byokSecretsLogFns.ts](file://src/main/secrets/byokSecretsLogFns.ts)
- [src/main/secrets/byokSecretsErrors.ts](file://src/main/secrets/byokSecretsErrors.ts)
- [src/main/secrets/byokSecretsTypes.ts](file://src/main/secrets/byokSecretsTypes.ts)
- [src/shared/secrets/types.ts](file://src/shared/secrets/types.ts)
- [src/shared/secrets/ipc.ts](file://src/shared/secrets/ipc.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本文件面向BYOK（Bring Your Own Key）安全密钥架构，系统性阐述其核心理念、分层设计与组件职责。BYOK旨在允许用户在本地以受控方式存储与使用自有密钥与凭证，主进程负责安全持久化与严格校验，预加载层提供受限但稳定的API封装，确保跨进程通信的安全边界与可观测性。本文将给出架构图、组件交互流程与时序图，并提供配置示例、集成步骤与最佳实践。

## 项目结构
BYOK相关代码主要分布在主进程、共享类型与预加载层三处：
- 主进程：注册IPC通道、执行业务逻辑、进行安全持久化与日志记录
- 共享类型：定义IPC数据契约与错误码
- 预加载层：封装IPC调用，暴露简洁API给渲染层

```mermaid
graph TB
subgraph "主进程"
SVC["服务入口<br/>mainByokSecretsService.ts"]
CRED["凭据管理器<br/>byokCredentialManager.ts"]
KEY["密钥管理器<br/>byokKeyManager.ts"]
PROF["配置文件管理器<br/>byokProfileManager.ts"]
PERSIST["持久化<br/>mainByokSecretsPersistence.ts"]
WRAP["操作包装器<br/>byokOperationWrapper.ts"]
LOG["日志与脱敏<br/>byokSecretsLogFns.ts"]
ERR["错误类型<br/>byokSecretsErrors.ts"]
STATE["状态函数<br/>byokSecretsStateFns.ts"]
VALID["校验函数<br/>byokSecretsValidateFns.ts"]
IPC["IPC注册<br/>registerByokSecretsIpc.ts"]
end
subgraph "共享类型"
TYPES["类型定义<br/>byokSecretsTypes.ts / shared/secrets/types.ts"]
IPC_CONST["IPC常量<br/>shared/secrets/ipc.ts"]
end
subgraph "预加载层"
PRELOAD_API["预加载API<br/>preload/secrets/byokSecretsAPI.ts"]
end
PRELOAD_API --> IPC_CONST
IPC --> SVC
SVC --> CRED
SVC --> KEY
SVC --> PROF
CRED --> STATE
KEY --> STATE
CRED --> VALID
KEY --> VALID
CRED --> PERSIST
KEY --> PERSIST
PROF --> PERSIST
SVC --> WRAP
WRAP --> LOG
IPC --> LOG
SVC --> ERR
CRED --> ERR
KEY --> ERR
PROF --> ERR
```

**图表来源**
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/main/secrets/byokCredentialManager.ts:38-222](file://src/main/secrets/byokCredentialManager.ts#L38-L222)
- [src/main/secrets/byokKeyManager.ts:38-302](file://src/main/secrets/byokKeyManager.ts#L38-L302)
- [src/main/secrets/byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [src/main/secrets/byokOperationWrapper.ts:13-38](file://src/main/secrets/byokOperationWrapper.ts#L13-L38)
- [src/main/secrets/byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)
- [src/main/secrets/byokSecretsStateFns.ts:11-75](file://src/main/secrets/byokSecretsStateFns.ts#L11-L75)
- [src/main/secrets/byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [src/main/secrets/byokSecretsErrors.ts:4-16](file://src/main/secrets/byokSecretsErrors.ts#L4-L16)
- [src/main/secrets/byokSecretsTypes.ts:33-87](file://src/main/secrets/byokSecretsTypes.ts#L33-L87)
- [src/shared/secrets/types.ts:6-52](file://src/shared/secrets/types.ts#L6-L52)
- [src/shared/secrets/ipc.ts:2-19](file://src/shared/secrets/ipc.ts#L2-L19)
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)

**章节来源**
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/shared/secrets/ipc.ts:2-19](file://src/shared/secrets/ipc.ts#L2-L19)

## 核心组件
- 服务入口：聚合管理器，统一对外暴露API，协调各子管理器与持久化
- 凭据管理器：面向“多字段凭证”的增删改查与字段级可见性控制
- 密钥管理器：面向“单字段密钥”的增删改查与最近使用键跟踪
- 配置文件管理器：多配置文件档位的创建、切换、重命名与删除
- 持久化层：基于Electron safeStorage的加密存储，统一入口校验加密可用性
- IPC注册：规范化参数、错误映射与日志脱敏
- 预加载API：渲染层调用入口，封装所有BYOK IPC通道
- 日志与脱敏：对敏感字段与重复成功日志进行脱敏与去重
- 校验与错误：统一的输入校验与错误类型

**章节来源**
- [src/main/secrets/byokCredentialManager.ts:38-222](file://src/main/secrets/byokCredentialManager.ts#L38-L222)
- [src/main/secrets/byokKeyManager.ts:38-302](file://src/main/secrets/byokKeyManager.ts#L38-L302)
- [src/main/secrets/byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/main/secrets/mainByokSecretsPersistence.ts:19-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L60)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)
- [src/main/secrets/byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)
- [src/main/secrets/byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [src/main/secrets/byokSecretsErrors.ts:4-16](file://src/main/secrets/byokSecretsErrors.ts#L4-L16)

## 架构总览
BYOK采用“主进程集中式安全+预加载层薄封装”的分层设计：
- 安全边界：主进程负责加密存储、严格校验与日志脱敏；预加载层仅透传调用
- 数据流：预加载API -> IPC -> 主服务 -> 状态/持久化 -> 返回结果
- 错误模型：统一错误类型与错误码，IPC层进行稳定化映射

```mermaid
sequenceDiagram
participant Renderer as "渲染层"
participant Preload as "预加载API<br/>byokSecretsAPI.ts"
participant IPC as "IPC通道<br/>registerByokSecretsIpc.ts"
participant Service as "主服务<br/>mainByokSecretsService.ts"
participant Managers as "管理器<br/>凭据/密钥/配置文件"
participant Persist as "持久化<br/>mainByokSecretsPersistence.ts"
Renderer->>Preload : 调用API如 upsertKey
Preload->>IPC : ipcRenderer.invoke(channel, args)
IPC->>Service : withByokIpcGuard 包装
Service->>Managers : 调用对应管理器方法
Managers->>Persist : 读取/保存状态
Persist-->>Managers : 返回状态
Managers-->>Service : 返回结果
Service-->>IPC : 返回结果
IPC-->>Preload : 返回结果
Preload-->>Renderer : 返回结果
```

**图表来源**
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

## 详细组件分析

### 组件A：凭据管理器（凭据维度）
- 职责：管理“多字段凭证”（如API Key、Token、证书等），支持列表、新增/更新、删除、字段级可见性与一键复制
- 关键点：
  - 字段级可见性：仅在必要时返回具体字段值，避免泄露
  - 一键复制：根据默认字段策略返回适合复制的值
  - 最近使用：与密钥管理器共享最近使用键策略
- 复杂度：列表/查询为O(n)遍历，更新/删除为O(1)哈希表操作

```mermaid
classDiagram
class 凭据管理器 {
+listCredentialSummaries(providerId, profileId)
+upsertCredentialPayload(providerId, credentialId, payload, meta, profileId)
+removeCredential(providerId, credentialId, profileId)
+revealCredentialField(providerId, credentialId, field, profileId)
+readKeyValueForCopy(providerId, keyId, profileId)
}
class 状态函数 {
+ensureByokProfile(state, profileId)
+ensureByokProvider(profile, providerId)
+listByokCredentialSummariesFromProvider(providerId, provider)
}
class 校验函数 {
+normalizeByokId(value, field)
+normalizeByokCredentialPayload(payload)
}
class 持久化 {
+loadMainByokSecretsState()
+saveMainByokSecretsState(state)
}
凭据管理器 --> 状态函数 : "读取/写入状态"
凭据管理器 --> 校验函数 : "参数/载荷校验"
凭据管理器 --> 持久化 : "读取/保存"
```

**图表来源**
- [src/main/secrets/byokCredentialManager.ts:38-222](file://src/main/secrets/byokCredentialManager.ts#L38-L222)
- [src/main/secrets/byokSecretsStateFns.ts:11-75](file://src/main/secrets/byokSecretsStateFns.ts#L11-L75)
- [src/main/secrets/byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

**章节来源**
- [src/main/secrets/byokCredentialManager.ts:54-221](file://src/main/secrets/byokCredentialManager.ts#L54-L221)

### 组件B：密钥管理器（密钥维度）
- 职责：管理“单字段密钥”，提供最近使用键跟踪、快照查询与兼容旧接口
- 关键点：
  - 最近使用键：lastUsedCredentialId用于快速选择
  - 快照：按配置文件聚合各提供商的密钥快照
  - 兼容旧接口：saveVerifiedKey将字符串值映射到默认字段
- 复杂度：列表/快照为O(p*k)，设置最近使用为O(1)

```mermaid
classDiagram
class 密钥管理器 {
+listKeySummaries(providerId, profileId)
+listProfileProviderSnapshots(profileId?)
+getLastUsedCredentialId(providerId, profileId?)
+setLastUsedCredentialId(providerId, credentialId, profileId?)
+upsertCredentialPayload(...)
+saveVerifiedKey(providerId, keyId, value, meta?)
+removeKey(providerId, keyId, profileId?)
}
class 状态函数
class 校验函数
class 持久化
密钥管理器 --> 状态函数
密钥管理器 --> 校验函数
密钥管理器 --> 持久化
```

**图表来源**
- [src/main/secrets/byokKeyManager.ts:38-302](file://src/main/secrets/byokKeyManager.ts#L38-L302)
- [src/main/secrets/byokSecretsStateFns.ts:11-75](file://src/main/secrets/byokSecretsStateFns.ts#L11-L75)
- [src/main/secrets/byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

**章节来源**
- [src/main/secrets/byokKeyManager.ts:54-302](file://src/main/secrets/byokKeyManager.ts#L54-L302)

### 组件C：配置文件管理器
- 职责：多配置文件档位管理，支持活动档位切换、列表、创建、重命名、删除
- 关键点：
  - 默认档位保护：禁止删除默认档位
  - 重命名/删除联动：更新活动档位或回退到默认档位
- 复杂度：均为O(1)/O(n)字典操作

```mermaid
classDiagram
class 配置文件管理器 {
+getActiveProfile()
+switchActiveProfile(profileId)
+listProfiles()
+addProfile(profileId)
+renameProfile(currentProfileId, nextProfileId)
+removeProfile(profileId)
}
class 持久化
配置文件管理器 --> 持久化 : "读取/保存"
```

**图表来源**
- [src/main/secrets/byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

**章节来源**
- [src/main/secrets/byokProfileManager.ts:29-138](file://src/main/secrets/byokProfileManager.ts#L29-L138)

### 组件D：服务入口与操作包装器
- 服务入口：聚合管理器，统一导出API，延迟导入持久化模块以避免循环依赖
- 操作包装器：统一try/catch与日志记录，支持结果元数据投射

```mermaid
classDiagram
class 服务入口 {
+loadState()
+saveState(state)
+getActiveProfile()/switchActiveProfile()
+listCredentialSummaries()/upsertCredentialPayload()/removeCredential()/revealCredentialField()/readKeyValueForCopy()
+listKeySummaries()/listProfileProviderSnapshots()/getLastUsedCredentialId()/setLastUsedCredentialId()/saveVerifiedKey()/removeKey()
}
class 操作包装器 {
+withOp(meta, run, projectResultMeta?)
}
class 日志脱敏 {
+logByokOperationOk()
+logByokOperationFailed()
+redactByokLogMeta()
}
服务入口 --> 操作包装器 : "withOp"
操作包装器 --> 日志脱敏 : "记录日志"
```

**图表来源**
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/main/secrets/byokOperationWrapper.ts:13-38](file://src/main/secrets/byokOperationWrapper.ts#L13-L38)
- [src/main/secrets/byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)

**章节来源**
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/main/secrets/byokOperationWrapper.ts:16-37](file://src/main/secrets/byokOperationWrapper.ts#L16-L37)

### 组件E：IPC与预加载API
- IPC注册：规范化参数、错误映射、日志脱敏，统一通道常量
- 预加载API：渲染层唯一入口，封装所有BYOK IPC通道

```mermaid
sequenceDiagram
participant UI as "渲染层组件"
participant API as "byokSecretsAPI.ts"
participant IPC as "registerByokSecretsIpc.ts"
participant SVC as "mainByokSecretsService.ts"
UI->>API : 调用 upsertKey(providerId, keyId, value, meta, profileId)
API->>IPC : ipcRenderer.invoke("byok-secrets : upsert-key", ...)
IPC->>IPC : 参数规范化/错误映射/日志脱敏
IPC->>SVC : 转发到服务层
SVC-->>IPC : 返回结果
IPC-->>API : 返回结果
API-->>UI : 返回结果
```

**图表来源**
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/shared/secrets/ipc.ts:2-19](file://src/shared/secrets/ipc.ts#L2-L19)

**章节来源**
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)

### 组件F：持久化与安全边界
- 加密存储：基于Electron safeStorage，统一入口检查加密可用性
- 文件路径：位于userData目录下的专用文件
- 异常处理：非BYOK错误统一转换为标准错误码

```mermaid
flowchart TD
Start(["开始"]) --> Check["检查加密可用性"]
Check --> |不可用| ThrowErr["抛出 'encryption_unavailable' 错误"]
Check --> |可用| ReadFile["读取文件并Base64解码"]
ReadFile --> Decrypt["safeStorage.decryptString 解密"]
Decrypt --> Parse["JSON.parse 解析"]
Parse --> Normalize["normalizeByokSecretsState 规范化"]
Normalize --> Return["返回状态"]
subgraph "写入流程"
W1["序列化JSON"] --> W2["safeStorage.encryptString 加密"]
W2 --> W3["Base64编码"]
W3 --> W4["写入文件"]
end
```

**图表来源**
- [src/main/secrets/mainByokSecretsPersistence.ts:19-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L60)

**章节来源**
- [src/main/secrets/mainByokSecretsPersistence.ts:19-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L60)

## 依赖分析
- 组件内聚：管理器内部高度内聚，仅依赖状态函数、校验函数与持久化
- 组件耦合：服务入口聚合管理器，避免循环依赖；IPC仅依赖服务入口
- 外部依赖：Electron safeStorage、文件系统、IPC通道常量
- 循环依赖规避：服务入口延迟导入持久化模块

```mermaid
graph LR
PRELOAD["预加载API"] --> IPC["IPC注册"]
IPC --> SVC["服务入口"]
SVC --> CRED["凭据管理器"]
SVC --> KEY["密钥管理器"]
SVC --> PROF["配置文件管理器"]
CRED --> STATE["状态函数"]
KEY --> STATE
CRED --> VALID["校验函数"]
KEY --> VALID
CRED --> PERSIST["持久化"]
KEY --> PERSIST
PROF --> PERSIST
SVC --> WRAP["操作包装器"]
WRAP --> LOG["日志脱敏"]
IPC --> LOG
SVC --> ERR["错误类型"]
```

**图表来源**
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)
- [src/main/secrets/byokCredentialManager.ts:38-222](file://src/main/secrets/byokCredentialManager.ts#L38-L222)
- [src/main/secrets/byokKeyManager.ts:38-302](file://src/main/secrets/byokKeyManager.ts#L38-L302)
- [src/main/secrets/byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [src/main/secrets/byokSecretsStateFns.ts:11-75](file://src/main/secrets/byokSecretsStateFns.ts#L11-L75)
- [src/main/secrets/byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [src/main/secrets/byokOperationWrapper.ts:13-38](file://src/main/secrets/byokOperationWrapper.ts#L13-L38)
- [src/main/secrets/byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)
- [src/main/secrets/byokSecretsErrors.ts:4-16](file://src/main/secrets/byokSecretsErrors.ts#L4-L16)

**章节来源**
- [src/main/secrets/mainByokSecretsService.ts:13-79](file://src/main/secrets/mainByokSecretsService.ts#L13-L79)

## 性能考虑
- 列表/快照：按提供商遍历，复杂度与凭证数量线性相关；可通过缓存最近使用键减少查询
- 日志去重：对快照类操作进行去重，降低高频查询日志噪声
- I/O：加密/解密与文件读写为瓶颈，建议批量操作与合并写入
- 校验：输入校验在IPC层与管理器层双重进行，避免无效请求进入持久化

[本节为通用指导，无需列出具体文件来源]

## 故障排查指南
- 常见错误码
  - invalid_args：参数为空、过长或格式不合法
  - not_found：凭证/密钥不存在
  - io_error：文件读写失败
  - encryption_unavailable：系统加密不可用
- 排查步骤
  - 检查IPC通道是否正确注册与调用
  - 查看日志中脱敏后的元信息定位问题
  - 确认系统加密能力与文件权限
  - 验证输入参数长度与格式
- 安全注意事项
  - 不要在日志中打印明文密钥
  - 使用字段级可见性接口，仅在必要时返回具体值

**章节来源**
- [src/main/secrets/byokSecretsErrors.ts:4-16](file://src/main/secrets/byokSecretsErrors.ts#L4-L16)
- [src/main/secrets/byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)
- [src/main/secrets/mainByokSecretsPersistence.ts:19-26](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L26)

## 结论
BYOK架构通过严格的主进程安全边界、清晰的分层职责与完善的日志脱敏策略，实现了用户自管密钥与凭证的安全可控。预加载层以最小API暴露满足渲染层需求，IPC层统一参数规范与错误映射，服务层聚合管理器与持久化，形成高内聚、低耦合且易于维护的体系。

[本节为总结性内容，无需列出具体文件来源]

## 附录

### A. 数据模型与类型
```mermaid
erDiagram
BYOK_STATE_V2 {
int schemaVersion
string activeProfileId
}
PROFILE {
string profileId PK
}
PROVIDER {
string providerId PK
string lastUsedCredentialId
}
CREDENTIAL {
string credentialId PK
string label
jsonb payload
number createdAt
number updatedAt
number lastVerifiedAt
}
BYOK_STATE_V2 ||--o{ PROFILE : "包含"
PROFILE ||--o{ PROVIDER : "包含"
PROVIDER ||--o{ CREDENTIAL : "包含"
```

**图表来源**
- [src/main/secrets/byokSecretsTypes.ts:33-87](file://src/main/secrets/byokSecretsTypes.ts#L33-L87)

**章节来源**
- [src/main/secrets/byokSecretsTypes.ts:33-87](file://src/main/secrets/byokSecretsTypes.ts#L33-L87)
- [src/shared/secrets/types.ts:6-52](file://src/shared/secrets/types.ts#L6-L52)

### B. 集成与使用示例（步骤说明）
- 在主进程注册BYOK IPC通道
  - 参考：[src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- 在预加载层注入API
  - 参考：[src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)
- 渲染层调用
  - 例如：保存密钥、列出密钥、切换活动档位、重命名档位、删除档位
  - 参考：[src/preload/secrets/byokSecretsAPI.ts:14-142](file://src/preload/secrets/byokSecretsAPI.ts#L14-L142)
- 主进程侧读取/保存状态
  - 参考：[src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

**章节来源**
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/preload/secrets/byokSecretsAPI.ts:12-144](file://src/preload/secrets/byokSecretsAPI.ts#L12-L144)
- [src/main/secrets/mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

### C. 最佳实践
- 输入校验：始终在IPC层与管理器层进行参数校验
- 日志脱敏：避免输出任何可能包含敏感字段的键名或值
- 加密优先：在执行任何I/O前检查加密可用性
- 最小暴露：仅在必要时调用字段级可见性接口
- 批量操作：合并多次写入，减少磁盘I/O次数
- 错误处理：统一捕获并映射错误码，避免泄漏内部异常细节

[本节为通用指导，无需列出具体文件来源]