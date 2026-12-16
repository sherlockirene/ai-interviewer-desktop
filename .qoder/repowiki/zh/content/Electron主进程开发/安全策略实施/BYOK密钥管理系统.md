# BYOK密钥管理系统

<cite>
**本文档引用的文件**
- [byokKeyManager.ts](file://src/main/secrets/byokKeyManager.ts)
- [byokCredentialManager.ts](file://src/main/secrets/byokCredentialManager.ts)
- [byokProfileManager.ts](file://src/main/secrets/byokProfileManager.ts)
- [mainByokSecretsService.ts](file://src/main/secrets/mainByokSecretsService.ts)
- [byokSecretsSchemaFns.ts](file://src/main/secrets/byokSecretsSchemaFns.ts)
- [byokSecretsTypes.ts](file://src/main/secrets/byokSecretsTypes.ts)
- [byokSecretsValidateFns.ts](file://src/main/secrets/byokSecretsValidateFns.ts)
- [mainByokSecretsPersistence.ts](file://src/main/secrets/mainByokSecretsPersistence.ts)
- [byokOperationWrapper.ts](file://src/main/secrets/byokOperationWrapper.ts)
- [byokSecretsAPI.ts](file://src/preload/secrets/byokSecretsAPI.ts)
- [registerByokSecretsIpc.ts](file://src/main/secrets/registerByokSecretsIpc.ts)
- [ipc.ts](file://src/shared/secrets/ipc.ts)
- [providerCredentialSchema.ts](file://src/shared/secrets/providerCredentialSchema.ts)
- [byokSecretsStateFns.ts](file://src/main/secrets/byokSecretsStateFns.ts)
- [byokSecretsErrors.ts](file://src/main/secrets/byokSecretsErrors.ts)
- [byokSecretsMaskFns.ts](file://src/main/secrets/byokSecretsMaskFns.ts)
- [byokSecretsLogFns.ts](file://src/main/secrets/byokSecretsLogFns.ts)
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
10. [附录](#附录)

## 简介
本文件为 BYOK（Bring Your Own Key）密钥管理系统的技术文档，面向需要理解并使用“自带密钥”能力的开发者与运维人员。系统围绕密钥管理器、凭据管理器、配置文件管理器三大核心模块构建，提供密钥的加密存储、凭据验证与展示、配置文件的 schema 定义与迁移、密钥生命周期管理（导入、导出、轮换、备份与恢复）、以及安全审计与合规检查支持。

系统采用主进程安全存储 + 渲染进程 IPC 的分层架构，所有敏感数据均通过 Electron 的安全存储接口进行加密持久化，日志与错误均经过脱敏处理，确保在生产环境中满足安全与合规要求。

## 项目结构
BYOK 密钥管理相关代码主要位于以下目录与文件中：
- 主进程服务与管理器：src/main/secrets/*.ts
- 预加载桥接层（渲染进程 IPC）：src/preload/secrets/byokSecretsAPI.ts
- 共享常量与类型：src/shared/secrets/*.ts
- 日志与错误处理：src/main/secrets/byokSecretsLogFns.ts、src/main/secrets/byokSecretsErrors.ts

```mermaid
graph TB
subgraph "主进程"
Svc["MainByokSecretsService<br/>主服务"]
PM["ByokProfileManager<br/>配置文件管理"]
CM["ByokCredentialManager<br/>凭据管理"]
KM["ByokKeyManager<br/>密钥管理"]
Pers["mainByokSecretsPersistence<br/>加密持久化"]
Log["byokSecretsLogFns<br/>日志与脱敏"]
Err["byokSecretsErrors<br/>错误类型"]
end
subgraph "共享层"
IPC["shared/secrets/ipc.ts<br/>IPC通道常量"]
Schema["shared/secrets/providerCredentialSchema.ts<br/>凭据Schema解析"]
Types["byokSecretsTypes.ts<br/>类型定义"]
end
subgraph "预加载/渲染进程"
API["preload/secrets/byokSecretsAPI.ts<br/>IPC桥接API"]
Reg["registerByokSecretsIpc.ts<br/>主进程IPC处理器"]
end
API --> Reg
Reg --> Svc
Svc --> PM
Svc --> CM
Svc --> KM
KM --> Pers
CM --> Pers
PM --> Pers
Svc --> Log
Svc --> Err
Svc --> Schema
API --> IPC
Reg --> IPC
Schema --> Types
```

图表来源
- [mainByokSecretsService.ts:13-84](file://src/main/secrets/mainByokSecretsService.ts#L13-L84)
- [byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [byokCredentialManager.ts:38-224](file://src/main/secrets/byokCredentialManager.ts#L38-L224)
- [byokKeyManager.ts:38-305](file://src/main/secrets/byokKeyManager.ts#L38-L305)
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [ipc.ts:2-19](file://src/shared/secrets/ipc.ts#L2-L19)
- [providerCredentialSchema.ts:19-125](file://src/shared/secrets/providerCredentialSchema.ts#L19-L125)
- [byokSecretsTypes.ts:1-88](file://src/main/secrets/byokSecretsTypes.ts#L1-L88)

章节来源
- [mainByokSecretsService.ts:13-84](file://src/main/secrets/mainByokSecretsService.ts#L13-L84)
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)

## 核心组件
- 主服务（MainByokSecretsService）
  - 聚合配置文件管理器、凭据管理器、密钥管理器，并提供统一的 API 表面，包括状态读取/保存、配置文件操作、凭据操作、密钥操作等。
- 配置文件管理器（ByokProfileManager）
  - 提供活动配置文件切换、列表、添加、重命名、删除等能力；默认配置文件 ID 固定，不可删除。
- 凭据管理器（ByokCredentialManager）
  - 支持凭据的增删改查、字段级展示、一次性复制读取；对字段名与载荷进行规范化与校验。
- 密钥管理器（ByokKeyManager）
  - 以“密钥”为别名的凭据管理，提供密钥列表、最近使用密钥、密钥存取等；兼容旧版“keyId”别名。
- 加密持久化（mainByokSecretsPersistence）
  - 使用 Electron 安全存储接口进行加密读写，文件名为固定安全文件名；读写前强制检查加密可用性。
- Schema 与迁移（byokSecretsSchemaFns）
  - 定义 v1 到 v2 的迁移逻辑，统一状态归一化，保证损坏或旧格式也能恢复为可用结构。
- IPC 桥接（byokSecretsAPI + registerByokSecretsIpc）
  - 预加载层暴露简洁 API，主进程侧注册 IPC 处理器，统一封装错误码与日志脱敏。

章节来源
- [mainByokSecretsService.ts:13-84](file://src/main/secrets/mainByokSecretsService.ts#L13-L84)
- [byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [byokCredentialManager.ts:38-224](file://src/main/secrets/byokCredentialManager.ts#L38-L224)
- [byokKeyManager.ts:38-305](file://src/main/secrets/byokKeyManager.ts#L38-L305)
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [byokSecretsSchemaFns.ts:263-276](file://src/main/secrets/byokSecretsSchemaFns.ts#L263-L276)
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)

## 架构总览
系统采用“主进程安全存储 + 预加载 IPC 桥接”的双层架构：
- 主进程负责业务逻辑、状态管理、加密持久化、日志与错误处理。
- 预加载层负责将主进程 API 映射为渲染进程可调用的 IPC 接口，确保调用路径清晰、参数规范、错误码一致。
- 共享层提供 IPC 通道常量、凭据 Schema 解析与类型定义，保证跨层一致性。

```mermaid
sequenceDiagram
participant Renderer as "渲染进程"
participant Preload as "预加载API"
participant Main as "主进程IPC处理器"
participant Service as "主服务"
participant Manager as "管理器(配置/凭据/密钥)"
participant Persist as "加密持久化"
Renderer->>Preload : 调用API(如 upsertKey)
Preload->>Main : ipcRenderer.invoke(channel, args)
Main->>Service : 调用对应服务方法
Service->>Manager : 执行业务逻辑(校验/规范化/状态变更)
Manager->>Persist : 读取/写入加密状态
Persist-->>Manager : 返回/抛错
Manager-->>Service : 返回结果或错误
Service-->>Main : 包装结果/错误
Main-->>Preload : 返回结果/错误
Preload-->>Renderer : 返回结果
```

图表来源
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [mainByokSecretsService.ts:13-84](file://src/main/secrets/mainByokSecretsService.ts#L13-L84)
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

## 详细组件分析

### 配置文件管理器（Profile Management）
- 功能要点
  - 获取/切换活动配置文件
  - 列表、添加、重命名、删除配置文件
  - 默认配置文件不可删除，重命名时若目标已存在则报错
- 关键流程
  - 参数规范化与存在性校验
  - 状态树中确保配置文件存在后修改活动配置文件
  - 保存状态到加密文件

```mermaid
flowchart TD
Start(["开始"]) --> Normalize["规范化配置文件ID"]
Normalize --> Ensure["确保配置文件存在"]
Ensure --> Op{"操作类型？"}
Op --> |切换| Switch["设置为活动配置文件"]
Op --> |添加| Add["创建配置文件记录"]
Op --> |重命名| Rename["校验源与目标不存在冲突"]
Op --> |删除| Remove["校验非默认配置文件"]
Switch --> Save["保存状态"]
Add --> Save
Rename --> Save
Remove --> Save
Save --> End(["结束"])
```

图表来源
- [byokProfileManager.ts:29-138](file://src/main/secrets/byokProfileManager.ts#L29-L138)
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)

章节来源
- [byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [byokSecretsSchemaFns.ts:24-32](file://src/main/secrets/byokSecretsSchemaFns.ts#L24-L32)

### 凭据管理器（Credential Management）
- 功能要点
  - 列出凭据摘要（含脱敏显示）
  - 新增/更新凭据载荷（字段规范化与长度限制）
  - 删除凭据并维护“最近使用”指针
  - 字段级展示与一次性复制读取（根据 Provider Schema 决定默认展示字段）
- 关键流程
  - 载荷规范化：字段名与值均需符合长度与格式要求
  - 展示掩码：根据 Provider Schema 选择默认展示字段并生成脱敏文本
  - 一次性读取：解析默认展示字段并返回该字段值

```mermaid
flowchart TD
Start(["开始"]) --> Normalize["规范化ProviderId/CredentialId/Payload"]
Normalize --> LoadState["加载状态"]
LoadState --> EnsureProfile["确保配置文件存在"]
EnsureProfile --> EnsureProvider["确保Provider存在"]
EnsureProvider --> Upsert{"更新还是删除？"}
Upsert --> |更新| Save["写入凭据记录(含时间戳)"]
Upsert --> |删除| Delete["删除凭据并调整最近使用"]
Save --> Snapshot["生成摘要(含脱敏)"]
Delete --> Snapshot
Snapshot --> End(["结束"])
```

图表来源
- [byokCredentialManager.ts:80-149](file://src/main/secrets/byokCredentialManager.ts#L80-L149)
- [byokSecretsStateFns.ts:37-59](file://src/main/secrets/byokSecretsStateFns.ts#L37-L59)
- [byokSecretsMaskFns.ts:13-25](file://src/main/secrets/byokSecretsMaskFns.ts#L13-L25)

章节来源
- [byokCredentialManager.ts:38-224](file://src/main/secrets/byokCredentialManager.ts#L38-L224)
- [byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [byokSecretsMaskFns.ts:13-25](file://src/main/secrets/byokSecretsMaskFns.ts#L13-L25)
- [providerCredentialSchema.ts:94-125](file://src/shared/secrets/providerCredentialSchema.ts#L94-L125)

### 密钥管理器（Key Management）
- 功能要点
  - 列出密钥摘要（与凭据一致，仅别名不同）
  - 列出配置文件下各 Provider 的快照（含最近使用密钥）
  - 设置/获取最近使用的密钥
  - 新增/更新密钥载荷（兼容旧版单字段值）
  - 删除密钥并维护“最近使用”
- 关键流程
  - 旧版兼容：当 Provider 仅支持单字段值时，自动映射到默认字段
  - 最近使用：更新密钥时同步更新 Provider 的最近使用指针

```mermaid
flowchart TD
Start(["开始"]) --> Normalize["规范化ProviderId/KeyId/ProfileId"]
Normalize --> LoadState["加载状态"]
LoadState --> EnsureProfile["确保配置文件存在"]
EnsureProfile --> EnsureProvider["确保Provider存在"]
EnsureProvider --> Op{"操作类型？"}
Op --> |列表| List["列出密钥摘要"]
Op --> |快照| Snap["生成Provider快照(含最近使用)"]
Op --> |设置最近使用| SetLast["更新最近使用指针"]
Op --> |保存密钥| Save["写入密钥记录(兼容旧版)"]
Op --> |删除密钥| Remove["删除并调整最近使用"]
List --> End(["结束"])
Snap --> End
SetLast --> End
Save --> End
Remove --> End
```

图表来源
- [byokKeyManager.ts:54-290](file://src/main/secrets/byokKeyManager.ts#L54-L290)
- [providerCredentialSchema.ts:103-104](file://src/shared/secrets/providerCredentialSchema.ts#L103-L104)

章节来源
- [byokKeyManager.ts:38-305](file://src/main/secrets/byokKeyManager.ts#L38-L305)

### 加密持久化与Schema迁移
- 加密持久化
  - 文件路径：用户数据目录下的固定安全文件名
  - 读取：Base64 解码 → 安全解密 → JSON 解析 → 归一化
  - 写入：JSON 序列化 → 安全加密 → Base64 编码 → 写入
  - 异常：非 Byok 错误统一转换为 IO 错误
- Schema 迁移
  - v1 到 v2：将旧的 byokKeys 结构迁移到新的 byokCredentials，同时合并同 Provider 下重复的凭据
  - 归一化：任何损坏或未知版本都会被收敛为默认 v2 结构，避免读盘失败

```mermaid
flowchart TD
Start(["开始"]) --> EnsureEnc["检查加密可用性"]
EnsureEnc --> Read["读取文件(Base64)"]
Read --> Decrypt["安全解密"]
Decrypt --> Parse["JSON解析"]
Parse --> Normalize{"版本？"}
Normalize --> |v2| UseV2["直接使用"]
Normalize --> |v1| Migrate["迁移至v2"]
Normalize --> |其他| Default["创建默认v2"]
UseV2 --> End(["结束"])
Migrate --> End
Default --> End
```

图表来源
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [byokSecretsSchemaFns.ts:174-228](file://src/main/secrets/byokSecretsSchemaFns.ts#L174-L228)
- [byokSecretsSchemaFns.ts:263-276](file://src/main/secrets/byokSecretsSchemaFns.ts#L263-L276)

章节来源
- [mainByokSecretsPersistence.ts:18-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L18-L60)
- [byokSecretsSchemaFns.ts:24-32](file://src/main/secrets/byokSecretsSchemaFns.ts#L24-L32)

### IPC 桥接与错误处理
- 预加载 API
  - 将主进程服务方法映射为 IPC 调用，参数严格校验并支持可选 profileId
- 主进程 IPC 注册
  - 统一包装处理器，规范化输入、记录日志、错误码映射
  - 对敏感字段进行日志脱敏，避免明文泄露
- 错误类型
  - Byok 错误类型包含：加密不可用、参数无效、IO 错误、未找到等

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant P as "预加载API"
participant M as "主进程处理器"
participant S as "主服务"
participant E as "错误类型"
R->>P : 调用API(带参数)
P->>M : ipcRenderer.invoke(channel, args)
M->>M : 规范化参数/脱敏元数据
M->>S : 调用服务方法
S-->>M : 正常返回 或 抛出Byok错误
M->>M : 错误码映射/日志记录
M-->>P : 返回结果/错误
P-->>R : 返回结果
Note over E : Byok错误类型：encryption_unavailable / invalid_args / io_error / not_found
```

图表来源
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:40-58](file://src/main/secrets/registerByokSecretsIpc.ts#L40-L58)
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)
- [byokSecretsLogFns.ts:109-111](file://src/main/secrets/byokSecretsLogFns.ts#L109-L111)

章节来源
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)

## 依赖关系分析
- 组件内聚与耦合
  - 主服务聚合三个管理器，形成高内聚低耦合的分层结构
  - 管理器之间通过共享的状态对象与持久化接口交互，避免循环依赖
- 外部依赖
  - Electron 安全存储接口：提供系统级加密能力
  - 共享 Provider Schema：决定凭据字段结构与默认展示字段
- 潜在风险
  - 若系统加密不可用，持久化会直接失败，需在启动阶段检测
  - 日志脱敏依赖正则匹配，需定期审查是否覆盖新字段模式

```mermaid
graph LR
Types["byokSecretsTypes.ts"] --> Schema["byokSecretsSchemaFns.ts"]
Schema --> State["byokSecretsStateFns.ts"]
State --> KM["byokKeyManager.ts"]
State --> CM["byokCredentialManager.ts"]
State --> PM["byokProfileManager.ts"]
KM --> Persist["mainByokSecretsPersistence.ts"]
CM --> Persist
PM --> Persist
KM --> Log["byokSecretsLogFns.ts"]
CM --> Log
PM --> Log
Err["byokSecretsErrors.ts"] --> Log
API["byokSecretsAPI.ts"] --> Reg["registerByokSecretsIpc.ts"]
Reg --> Svc["mainByokSecretsService.ts"]
Svc --> KM
Svc --> CM
Svc --> PM
Schema --> Shared["providerCredentialSchema.ts"]
IPC["shared/secrets/ipc.ts"] --> API
IPC --> Reg
```

图表来源
- [byokSecretsTypes.ts:1-88](file://src/main/secrets/byokSecretsTypes.ts#L1-L88)
- [byokSecretsSchemaFns.ts:24-32](file://src/main/secrets/byokSecretsSchemaFns.ts#L24-L32)
- [byokSecretsStateFns.ts:11-35](file://src/main/secrets/byokSecretsStateFns.ts#L11-L35)
- [byokKeyManager.ts:38-305](file://src/main/secrets/byokKeyManager.ts#L38-L305)
- [byokCredentialManager.ts:38-224](file://src/main/secrets/byokCredentialManager.ts#L38-L224)
- [byokProfileManager.ts:25-147](file://src/main/secrets/byokProfileManager.ts#L25-L147)
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)
- [byokSecretsAPI.ts:12-146](file://src/preload/secrets/byokSecretsAPI.ts#L12-L146)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [mainByokSecretsService.ts:13-84](file://src/main/secrets/mainByokSecretsService.ts#L13-L84)
- [providerCredentialSchema.ts:94-125](file://src/shared/secrets/providerCredentialSchema.ts#L94-L125)
- [ipc.ts:2-19](file://src/shared/secrets/ipc.ts#L2-L19)

章节来源
- [mainByokSecretsService.ts:13-84](file://src/main/secrets/mainByokSecretsService.ts#L13-L84)
- [registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)

## 性能考虑
- I/O 成本
  - 每次状态变更均涉及磁盘读写，建议批量操作或减少频繁切换配置文件
- 序列化与加密
  - JSON 序列化与安全加解密为 CPU 密集型操作，建议在主线程串行处理，避免并发写入
- 日志去重
  - 成功日志在短时间内去重，降低高频查询带来的日志压力
- 建议
  - 在渲染层缓存常用摘要，减少 IPC 调用频率
  - 对于大量密钥场景，优先使用快照接口获取概览，再按需精确查询

## 故障排除指南
- 常见错误与定位
  - 加密不可用：检查系统安全存储能力，确保在支持的平台运行
  - 参数无效：确认 ProviderId、KeyId、CredentialId、字段名与载荷格式正确
  - 未找到：确认配置文件与 Provider 是否存在，最近使用指针是否仍指向有效凭据
  - IO 错误：检查用户数据目录权限与磁盘空间
- 日志辅助
  - 主进程与 IPC 层均有统一日志记录，错误码与脱敏元数据有助于快速定位问题
- 快速修复
  - 若状态损坏，系统会自动归一化为默认结构；必要时可删除安全文件后重新导入
  - 如需切换配置文件，请先确保目标配置文件存在

章节来源
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)
- [byokSecretsLogFns.ts:128-156](file://src/main/secrets/byokSecretsLogFns.ts#L128-L156)
- [mainByokSecretsPersistence.ts:36-38](file://src/main/secrets/mainByokSecretsPersistence.ts#L36-L38)

## 结论
BYOK 密钥管理系统通过清晰的分层架构与严格的加密持久化策略，提供了安全、可靠、可审计的密钥与凭据管理能力。其 Schema 迁移与状态归一化机制确保了系统的健壮性；IPC 桥接与日志脱敏保障了易用性与安全性。建议在生产环境中结合本文提供的最佳实践与合规检查清单，持续完善安全与运维体系。

## 附录

### 密钥生命周期管理
- 创建：通过 upsert 方法写入凭据载荷，系统自动维护时间戳与最近使用指针
- 使用：通过“最近使用”接口或一次性读取接口获取当前活跃密钥
- 轮换：新增密钥后更新最近使用指针，旧密钥可保留用于审计或过渡期
- 废弃：删除不再使用的密钥，系统自动调整最近使用指针
- 审计：通过摘要列表与日志追踪密钥变更与访问行为

章节来源
- [byokCredentialManager.ts:80-149](file://src/main/secrets/byokCredentialManager.ts#L80-L149)
- [byokKeyManager.ts:162-190](file://src/main/secrets/byokKeyManager.ts#L162-L190)
- [byokSecretsLogFns.ts:113-156](file://src/main/secrets/byokSecretsLogFns.ts#L113-L156)

### 密钥导入/导出与备份恢复
- 导入
  - 使用 upsert 方法批量写入凭据载荷，或通过旧版接口兼容单字段值
- 导出
  - 一次性读取接口返回指定字段值，便于安全复制到外部系统
- 备份
  - 安全文件位于用户数据目录，可作为系统级备份对象
- 恢复
  - 删除损坏状态文件后重启应用，系统将自动归一化为默认结构

章节来源
- [byokSecretsAPI.ts:86-96](file://src/preload/secrets/byokSecretsAPI.ts#L86-L96)
- [mainByokSecretsPersistence.ts:28-60](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L60)
- [byokSecretsSchemaFns.ts:263-276](file://src/main/secrets/byokSecretsSchemaFns.ts#L263-L276)

### 配置文件 Schema 定义与数据验证
- Schema 来源
  - 从 Provider Manifest 中解析 byokAdd 字段，确定必填/可选字段与默认展示字段
- 验证规则
  - ID 与字段名：去除空白，长度限制
  - 载荷值：必须为单行字符串，禁止换行符
- 默认行为
  - 未知 Provider 使用默认 Schema，字段名为 value

章节来源
- [providerCredentialSchema.ts:19-52](file://src/shared/secrets/providerCredentialSchema.ts#L19-L52)
- [byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)
- [byokSecretsMaskFns.ts:13-25](file://src/main/secrets/byokSecretsMaskFns.ts#L13-L25)

### 密钥验证规则与展示掩码
- 验证规则
  - 单行字符串、非空、字段名与 ID 长度限制
- 展示掩码
  - 优先展示 Provider 特定字段（如 secretId、apiKey），否则按默认字段生成脱敏文本

章节来源
- [byokSecretsValidateFns.ts:15-24](file://src/main/secrets/byokSecretsValidateFns.ts#L15-L24)
- [byokSecretsMaskFns.ts:13-25](file://src/main/secrets/byokSecretsMaskFns.ts#L13-L25)

### API 使用示例（步骤说明）
- 列出凭据摘要
  - 预加载调用：listCredentialSummaries(providerId, profileId?)
  - 主进程处理：service.listCredentialSummaries(...)
- 新增/更新凭据
  - 预加载调用：upsertCredentialPayload(providerId, credentialId, payload, meta?, profileId?)
  - 主进程处理：service.upsertCredentialPayload(...)
- 一次性读取密钥值
  - 预加载调用：revealOnce(providerId, keyId, profileId?)
  - 主进程处理：service.readKeyValueForCopy(...)
- 切换活动配置文件
  - 预加载调用：setActiveProfileId(profileId)
  - 主进程处理：service.switchActiveProfile(...)

章节来源
- [byokSecretsAPI.ts:14-142](file://src/preload/secrets/byokSecretsAPI.ts#L14-L142)
- [registerByokSecretsIpc.ts:63-361](file://src/main/secrets/registerByokSecretsIpc.ts#L63-L361)
- [mainByokSecretsService.ts:35-79](file://src/main/secrets/mainByokSecretsService.ts#L35-L79)

### 安全配置最佳实践
- 启动时检查加密可用性
- 严格限制日志内容，避免敏感字段泄露
- 使用一次性读取接口进行复制，避免长期驻留内存
- 定期轮换密钥，及时清理废弃凭据
- 对用户数据目录进行最小权限控制

章节来源
- [mainByokSecretsPersistence.ts:19-26](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L26)
- [byokSecretsLogFns.ts:91-111](file://src/main/secrets/byokSecretsLogFns.ts#L91-L111)
- [byokSecretsAPI.ts:86-96](file://src/preload/secrets/byokSecretsAPI.ts#L86-L96)

### 常见问题解决方案
- 系统提示加密不可用
  - 检查运行平台与 Electron 版本，确保安全存储可用
- 无法找到配置文件或 Provider
  - 确认 ID 已通过 add/rename 等操作创建
- 日志中出现异常错误
  - 查看错误码与脱敏后的元数据，定位具体操作与参数

章节来源
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)
- [byokSecretsLogFns.ts:128-156](file://src/main/secrets/byokSecretsLogFns.ts#L128-L156)

### 安全审计指南与合规检查清单
- 审计范围
  - 所有变更类操作（新增、更新、删除、切换最近使用）
  - 快照类操作（列表、快照）在一定窗口内去重记录
- 合规要点
  - 日志脱敏：敏感字段名匹配与替换
  - 错误码统一：对外仅暴露有限错误码
  - 加密存储：仅在加密可用时进行读写
  - 数据最小化：仅保存必要字段，避免冗余信息
- 检查清单
  - [ ] 启动阶段检查加密可用性
  - [ ] 所有日志均经脱敏处理
  - [ ] 错误映射为统一错误码
  - [ ] 配置文件与凭据均通过规范化校验
  - [ ] 一次性读取接口用于复制场景
  - [ ] 定期轮换密钥并清理废弃凭据

章节来源
- [byokSecretsLogFns.ts:15-111](file://src/main/secrets/byokSecretsLogFns.ts#L15-L111)
- [byokSecretsErrors.ts:4-17](file://src/main/secrets/byokSecretsErrors.ts#L4-L17)
- [mainByokSecretsPersistence.ts:19-26](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L26)
- [byokSecretsValidateFns.ts:4-45](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L45)