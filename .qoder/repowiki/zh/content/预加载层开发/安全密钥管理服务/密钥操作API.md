# 密钥操作API

<cite>
**本文引用的文件**
- [src/shared/secrets/ipc.ts](file://src/shared/secrets/ipc.ts)
- [src/shared/secrets/types.ts](file://src/shared/secrets/types.ts)
- [src/main/secrets/registerByokSecretsIpc.ts](file://src/main/secrets/registerByokSecretsIpc.ts)
- [src/main/secrets/mainByokSecretsService.ts](file://src/main/secrets/mainByokSecretsService.ts)
- [src/main/secrets/byokCredentialManager.ts](file://src/main/secrets/byokCredentialManager.ts)
- [src/main/secrets/byokKeyManager.ts](file://src/main/secrets/byokKeyManager.ts)
- [src/main/secrets/byokSecretsErrors.ts](file://src/main/secrets/byokSecretsErrors.ts)
- [src/main/secrets/byokSecretsLogFns.ts](file://src/main/secrets/byokSecretsLogFns.ts)
- [src/main/secrets/byokSecretsMaskFns.ts](file://src/main/secrets/byokSecretsMaskFns.ts)
- [src/preload/secrets/byokSecretsAPI.ts](file://src/preload/secrets/byokSecretsAPI.ts)
- [src/main/secrets/__test__/registerByokSecretsIpc.test.ts](file://src/main/secrets/__test__/registerByokSecretsIpc.test.ts)
- [src/preload/secrets/__test__/byokSecretsAPI.test.ts](file://src/preload/secrets/__test__/byokSecretsAPI.test.ts)
- [docs/steps/Step 10.2.BYOK 安全密钥持久化.md](file://docs/steps/Step 10.2.BYOK 安全密钥持久化.md)
- [docs/architecture/secrets-storage.md](file://docs/architecture/secrets-storage.md)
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
本文件为 BYOK（Bring-Your-Own-Key）密钥操作API的完整技术文档，覆盖密钥的添加、删除、更新、查询与一次性明文读取等能力，以及IPC通信协议、消息格式、数据传输规范、参数与返回值结构、错误码说明、调用示例、错误处理、集成指南、客户端实现要点与性能优化建议。API设计遵循“摘要优先、明文仅在必要时一次性暴露”的安全原则，确保密钥在传输与存储过程中的安全性。

## 项目结构
- 共享层（Shared）：定义IPC通道常量与数据契约类型，确保主进程、预加载脚本与渲染器之间的协议一致性。
- 主进程（Main）：注册IPC处理器、执行业务逻辑、进行参数校验与错误映射、记录脱敏日志。
- 预加载（Preload）：封装渲染器侧API，提供类型安全的调用入口。
- 文档与测试：步骤文档与架构文档明确目标与规则，配套单元测试保障行为正确性。

```mermaid
graph TB
subgraph "共享层"
SHARED_TYPES["shared/secrets/types.ts"]
SHARED_IPC["shared/secrets/ipc.ts"]
end
subgraph "主进程"
REG["main/secrets/registerByokSecretsIpc.ts"]
SVC["mainByokSecretsService.ts"]
CM["byokCredentialManager.ts"]
KM["byokKeyManager.ts"]
ERR["byokSecretsErrors.ts"]
LOG["byokSecretsLogFns.ts"]
end
subgraph "预加载"
PRELOAD_API["preload/secrets/byokSecretsAPI.ts"]
end
SHARED_IPC --> REG
SHARED_TYPES --> REG
REG --> SVC
SVC --> CM
SVC --> KM
REG --> LOG
PRELOAD_API --> SHARED_IPC
PRELOAD_API --> SHARED_TYPES
```

图表来源
- [src/shared/secrets/ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [src/shared/secrets/types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/secrets/mainByokSecretsService.ts:1-88](file://src/main/secrets/mainByokSecretsService.ts#L1-L88)
- [src/main/secrets/byokCredentialManager.ts:1-225](file://src/main/secrets/byokCredentialManager.ts#L1-L225)
- [src/main/secrets/byokKeyManager.ts:1-306](file://src/main/secrets/byokKeyManager.ts#L1-L306)
- [src/main/secrets/byokSecretsErrors.ts:1-18](file://src/main/secrets/byokSecretsErrors.ts#L1-L18)
- [src/main/secrets/byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)

章节来源
- [src/shared/secrets/ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [src/shared/secrets/types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)

## 核心组件
- IPC通道常量：集中定义所有BYOK密钥操作的通道名称，便于主进程注册与预加载桥接。
- 数据契约类型：定义密钥摘要、凭据摘要、错误码与元数据结构，确保跨进程边界的数据一致性。
- 主进程IPC注册：统一包装处理器，执行参数规范化、调用服务层、错误映射与脱敏日志。
- 服务层与管理器：拆分凭据管理与密钥管理，分别负责凭据payload与历史密钥的CRUD与快照。
- 预加载API：对渲染器暴露简洁的函数式API，屏蔽IPC细节。
- 错误与日志：统一错误类型与错误码，日志脱敏与重复抑制，确保安全与可观测性。

章节来源
- [src/shared/secrets/ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [src/shared/secrets/types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/secrets/mainByokSecretsService.ts:1-88](file://src/main/secrets/mainByokSecretsService.ts#L1-L88)
- [src/main/secrets/byokCredentialManager.ts:1-225](file://src/main/secrets/byokCredentialManager.ts#L1-L225)
- [src/main/secrets/byokKeyManager.ts:1-306](file://src/main/secrets/byokKeyManager.ts#L1-L306)
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/main/secrets/byokSecretsErrors.ts:1-18](file://src/main/secrets/byokSecretsErrors.ts#L1-L18)
- [src/main/secrets/byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)

## 架构总览
BYOK密钥API采用“共享契约 + 主进程处理器 + 预加载桥接”的三层架构。渲染器通过预加载API发起调用，IPC通道将请求路由至主进程处理器，处理器调用服务层与管理器执行业务逻辑，最终落盘或返回摘要信息。所有日志与错误均进行脱敏处理，确保敏感信息不出界。

```mermaid
sequenceDiagram
participant R as "渲染器"
participant P as "预加载API"
participant M as "主进程处理器"
participant S as "服务层/管理器"
participant FS as "安全存储"
R->>P : 调用API如 listKeys/upsertKey/deleteKey/revealOnce
P->>M : ipcRenderer.invoke(channel, ...args)
M->>M : 参数规范化/错误映射
M->>S : 调用业务方法读取/写入
S->>FS : 加密读写(byok.secrets.secure)
FS-->>S : 状态/数据
S-->>M : 结果摘要/空
M-->>P : 返回值摘要/明文仅在revealOnce
P-->>R : Promise解析
M->>M : 脱敏日志记录
```

图表来源
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/secrets/mainByokSecretsService.ts:1-88](file://src/main/secrets/mainByokSecretsService.ts#L1-L88)
- [src/main/secrets/byokCredentialManager.ts:1-225](file://src/main/secrets/byokCredentialManager.ts#L1-L225)
- [src/main/secrets/byokKeyManager.ts:1-306](file://src/main/secrets/byokKeyManager.ts#L1-L306)

## 详细组件分析

### IPC通道与数据契约
- 通道常量：集中定义所有BYOK密钥操作通道，包括凭据摘要查询、凭据payload更新、字段级明文读取、密钥摘要查询、密钥更新/删除、一次性明文读取、最后使用键ID管理、配置文件夹快照与配置文件夹CRUD等。
- 数据契约：定义ProviderId/KeyId/ProfileId等类型，摘要结构（含displayMask）、错误码集合与保存元数据结构，确保跨进程边界的一致性与可维护性。

章节来源
- [src/shared/secrets/ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [src/shared/secrets/types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)

### 主进程处理器与安全封装
- 统一包装withByokIpcGuard：对所有处理器进行统一的参数规范化、错误映射与日志记录，确保错误码稳定且日志不包含明文。
- 参数规范化：对必填字段进行trim与必填校验，对可选字段进行空值归一化。
- 错误映射：将业务异常转换为标准错误码，避免内部堆栈泄露。
- 日志脱敏：对敏感字段名进行脱敏处理，区分快照类与变更类操作的日志策略。

章节来源
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/secrets/byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)

### 服务层与管理器
- 服务层：聚合profile、凭据与密钥管理器，提供统一的load/save/state操作入口。
- 凭据管理器：负责凭据payload的CRUD、字段级明文读取与一次性复制读取。
- 密钥管理器：负责历史密钥摘要、快照聚合、最后使用键ID管理与兼容旧接口的密钥写入。

章节来源
- [src/main/secrets/mainByokSecretsService.ts:1-88](file://src/main/secrets/mainByokSecretsService.ts#L1-L88)
- [src/main/secrets/byokCredentialManager.ts:1-225](file://src/main/secrets/byokCredentialManager.ts#L1-L225)
- [src/main/secrets/byokKeyManager.ts:1-306](file://src/main/secrets/byokKeyManager.ts#L1-L306)

### 预加载API与渲染器集成
- 预加载API：对渲染器暴露简洁函数式接口，封装ipcRenderer.invoke调用，返回Promise。
- 渲染器集成：通过window.App.byokSecrets访问API，调用前确保主进程已注册处理器。

章节来源
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)

### 错误码与错误模型
- 错误码集合：encryption_unavailable（加密不可用）、invalid_args（参数非法）、io_error（IO错误）、not_found（资源不存在）。
- 错误类型：ByokSecretsStoreError，携带code与message，便于统一映射与日志记录。

章节来源
- [src/shared/secrets/types.ts:33-42](file://src/shared/secrets/types.ts#L33-L42)
- [src/main/secrets/byokSecretsErrors.ts:1-18](file://src/main/secrets/byokSecretsErrors.ts#L1-L18)

### 安全与脱敏策略
- 摘要优先：默认返回摘要（含displayMask），不包含明文。
- 字段级明文：仅在显式调用revealCredentialField/revealOnce时返回明文，且不落渲染器store。
- 日志脱敏：对命中敏感字段名的键进行脱敏，快照类操作日志去重抑制，变更类操作实时记录。
- 存储安全：密钥持久化至byok.secrets.secure，使用Electron safeStorage加密。

章节来源
- [src/main/secrets/byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)
- [src/main/secrets/byokSecretsMaskFns.ts:1-26](file://src/main/secrets/byokSecretsMaskFns.ts#L1-L26)
- [docs/architecture/secrets-storage.md:1-34](file://docs/architecture/secrets-storage.md#L1-L34)

## 依赖关系分析
- 预加载API依赖共享IPC常量与类型，确保通道名与数据结构一致。
- 主进程处理器依赖共享类型与错误模型，调用服务层执行业务。
- 服务层依赖管理器与持久化模块，执行状态读写。
- 日志与错误模块贯穿各层，提供统一的安全观测与错误处理。

```mermaid
graph LR
PRELOAD["preload/secrets/byokSecretsAPI.ts"] --> IPC["shared/secrets/ipc.ts"]
PRELOAD --> TYPES["shared/secrets/types.ts"]
REG["main/secrets/registerByokSecretsIpc.ts"] --> TYPES
REG --> SVC["main/secrets/mainByokSecretsService.ts"]
SVC --> CM["byokCredentialManager.ts"]
SVC --> KM["byokKeyManager.ts"]
REG --> LOG["byokSecretsLogFns.ts"]
REG --> ERR["byokSecretsErrors.ts"]
```

图表来源
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/shared/secrets/ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [src/shared/secrets/types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/secrets/mainByokSecretsService.ts:1-88](file://src/main/secrets/mainByokSecretsService.ts#L1-L88)
- [src/main/secrets/byokCredentialManager.ts:1-225](file://src/main/secrets/byokCredentialManager.ts#L1-L225)
- [src/main/secrets/byokKeyManager.ts:1-306](file://src/main/secrets/byokKeyManager.ts#L1-L306)
- [src/main/secrets/byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)
- [src/main/secrets/byokSecretsErrors.ts:1-18](file://src/main/secrets/byokSecretsErrors.ts#L1-L18)

章节来源
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)

## 性能考量
- 日志去重：快照类操作在短时间内去重记录，减少日志风暴。
- 按需读取：默认仅返回摘要，避免大对象传输；一次性明文读取仅在复制场景触发。
- 异步I/O：主进程持久化采用异步读写，避免阻塞主线程。
- 参数校验前置：在处理器层进行参数规范化与校验，减少无效调用开销。

[本节为通用性能建议，无需特定文件引用]

## 故障排查指南
- 常见错误码定位
  - encryption_unavailable：safeStorage不可用，检查平台与系统安全状态。
  - invalid_args：必填参数缺失或为空白，检查调用侧参数传递。
  - io_error：底层IO异常，检查磁盘权限与文件完整性。
  - not_found：资源不存在，检查providerId/keyId/profileId是否正确。
- 日志辅助
  - 查看主进程日志中byok-secrets相关条目，确认操作是否成功与错误码。
  - 注意日志脱敏，敏感字段名会被替换为占位符。
- 单元测试参考
  - 预加载API桥接测试：验证所有通道调用转发正确。
  - 主进程处理器测试：验证摘要不包含明文、一次性明文仅在调用时返回、快照聚合正确、配置文件夹操作正确。

章节来源
- [src/main/secrets/__test__/registerByokSecretsIpc.test.ts:1-234](file://src/main/secrets/__test__/registerByokSecretsIpc.test.ts#L1-L234)
- [src/preload/secrets/__test__/byokSecretsAPI.test.ts:1-132](file://src/preload/secrets/__test__/byokSecretsAPI.test.ts#L1-L132)
- [src/main/secrets/byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)

## 结论
BYOK密钥API通过清晰的分层设计与严格的脱敏策略，实现了安全、可观测与易用的密钥管理能力。渲染器侧仅通过摘要与一次性明文读取即可满足典型使用场景，同时主进程侧提供完善的错误映射与日志记录，便于问题定位与审计。

[本节为总结性内容，无需特定文件引用]

## 附录

### API定义与调用示例

- 查询凭据摘要
  - 通道：byok-secrets:list-credential-summaries
  - 参数：providerId（必填），profileId（可选）
  - 返回：ByokSecretCredentialSummary[]
  - 示例：调用后返回不含明文的摘要数组
  - 章节来源
    - [src/shared/secrets/ipc.ts:3](file://src/shared/secrets/ipc.ts#L3)
    - [src/shared/secrets/types.ts:18-25](file://src/shared/secrets/types.ts#L18-L25)
    - [src/preload/secrets/byokSecretsAPI.ts:14-22](file://src/preload/secrets/byokSecretsAPI.ts#L14-L22)

- 更新凭据payload
  - 通道：byok-secrets:upsert-credential-payload
  - 参数：providerId（必填）、credentialId（必填）、payload（必填）、meta（可选，含label/lastVerifiedAt）、profileId（可选）
  - 返回：void
  - 示例：传入{ apiKey: 'sk-...' }，保存后可通过摘要查询
  - 章节来源
    - [src/shared/secrets/ipc.ts:4](file://src/shared/secrets/ipc.ts#L4)
    - [src/shared/secrets/types.ts:49-52](file://src/shared/secrets/types.ts#L49-L52)
    - [src/preload/secrets/byokSecretsAPI.ts:23-37](file://src/preload/secrets/byokSecretsAPI.ts#L23-L37)

- 字段级明文读取
  - 通道：byok-secrets:reveal-credential-field
  - 参数：providerId（必填）、credentialId（必填）、field（必填）、profileId（可选）
  - 返回：{ value: string }
  - 示例：仅在需要时调用，返回指定字段明文
  - 章节来源
    - [src/shared/secrets/ipc.ts:5](file://src/shared/secrets/ipc.ts#L5)
    - [src/preload/secrets/byokSecretsAPI.ts:38-50](file://src/preload/secrets/byokSecretsAPI.ts#L38-L50)

- 查询密钥摘要
  - 通道：byok-secrets:list-keys
  - 参数：providerId（必填），profileId（可选）
  - 返回：ByokSecretSummary[]
  - 示例：返回含displayMask的摘要数组
  - 章节来源
    - [src/shared/secrets/ipc.ts:6](file://src/shared/secrets/ipc.ts#L6)
    - [src/shared/secrets/types.ts:6-13](file://src/shared/secrets/types.ts#L6-L13)
    - [src/preload/secrets/byokSecretsAPI.ts:51-59](file://src/preload/secrets/byokSecretsAPI.ts#L51-L59)

- 更新密钥
  - 通道：byok-secrets:upsert-key
  - 参数：providerId（必填）、keyId（必填）、value（必填）、meta（可选，含label/lastVerifiedAt）、profileId（可选）
  - 返回：void
  - 示例：传入value并保存，后续可通过摘要查询
  - 章节来源
    - [src/shared/secrets/ipc.ts:7](file://src/shared/secrets/ipc.ts#L7)
    - [src/shared/secrets/types.ts:44-47](file://src/shared/secrets/types.ts#L44-L47)
    - [src/preload/secrets/byokSecretsAPI.ts:60-74](file://src/preload/secrets/byokSecretsAPI.ts#L60-L74)

- 删除密钥
  - 通道：byok-secrets:delete-key
  - 参数：providerId（必填）、keyId（必填）、profileId（可选）
  - 返回：void
  - 示例：删除后摘要列表相应减少
  - 章节来源
    - [src/shared/secrets/ipc.ts:8](file://src/shared/secrets/ipc.ts#L8)
    - [src/preload/secrets/byokSecretsAPI.ts:75-85](file://src/preload/secrets/byokSecretsAPI.ts#L75-L85)

- 一次性明文读取
  - 通道：byok-secrets:reveal-once
  - 参数：providerId（必填）、keyId（必填）、profileId（可选）
  - 返回：{ value: string }
  - 示例：仅在复制时调用，返回明文后立即丢弃
  - 章节来源
    - [src/shared/secrets/ipc.ts:9](file://src/shared/secrets/ipc.ts#L9)
    - [src/preload/secrets/byokSecretsAPI.ts:86-96](file://src/preload/secrets/byokSecretsAPI.ts#L86-L96)

- 最后使用键ID管理
  - 通道：byok-secrets:get-last-used-key-id / byok-secrets:set-last-used-key-id
  - 参数：providerId（必填）、keyId（可选）、profileId（可选）
  - 返回：get返回string|null，set返回void
  - 示例：设置后下次查询返回最新值
  - 章节来源
    - [src/shared/secrets/ipc.ts:10-11](file://src/shared/secrets/ipc.ts#L10-L11)
    - [src/preload/secrets/byokSecretsAPI.ts:97-116](file://src/preload/secrets/byokSecretsAPI.ts#L97-L116)

- 配置文件夹快照与CRUD
  - 通道：byok-secrets:list-profile-provider-snapshots / byok-secrets:get-active-profile-id / byok-secrets:set-active-profile-id / byok-secrets:list-profiles / byok-secrets:create-profile / byok-secrets:rename-profile / byok-secrets:delete-profile
  - 参数：根据具体通道定义
  - 返回：快照数组/字符串/void等
  - 示例：切换活动配置文件夹后，摘要列表随之刷新
  - 章节来源
    - [src/shared/secrets/ipc.ts:12-18](file://src/shared/secrets/ipc.ts#L12-L18)
    - [src/shared/secrets/types.ts:27-31](file://src/shared/secrets/types.ts#L27-L31)
    - [src/preload/secrets/byokSecretsAPI.ts:117-143](file://src/preload/secrets/byokSecretsAPI.ts#L117-L143)

### 参数与返回值结构
- ByokSecretSummary：包含keyId、label、displayMask、createdAt、updatedAt、lastVerifiedAt
- ByokSecretCredentialSummary：包含credentialId、label、displayMask、createdAt、updatedAt、lastVerifiedAt
- ByokSecretError：包含code与message
- ByokSecretSaveMeta / ByokCredentialSaveMeta：可选的标签与最后验证时间
- 章节来源
  - [src/shared/secrets/types.ts:6-13](file://src/shared/secrets/types.ts#L6-L13)
  - [src/shared/secrets/types.ts:18-25](file://src/shared/secrets/types.ts#L18-L25)
  - [src/shared/secrets/types.ts:39-42](file://src/shared/secrets/types.ts#L39-L42)
  - [src/shared/secrets/types.ts:44-52](file://src/shared/secrets/types.ts#L44-L52)

### 错误码说明
- encryption_unavailable：加密不可用
- invalid_args：参数非法
- io_error：IO错误
- not_found：资源不存在
- 章节来源
  - [src/shared/secrets/types.ts:33-37](file://src/shared/secrets/types.ts#L33-L37)

### API调用序列示例

```mermaid
sequenceDiagram
participant UI as "渲染器UI"
participant API as "预加载API"
participant IPC as "主进程处理器"
participant SVC as "服务层/管理器"
UI->>API : listKeys("openai","default")
API->>IPC : invoke("byok-secrets : list-keys", "openai","default")
IPC->>SVC : listKeySummaries("openai","default")
SVC-->>IPC : ByokSecretSummary[]
IPC-->>API : 摘要数组
API-->>UI : 渲染摘要
UI->>API : revealOnce("openai","primary","default")
API->>IPC : invoke("byok-secrets : reveal-once", "openai","primary","default")
IPC->>SVC : readKeyValueForCopy("openai","primary","default")
SVC-->>IPC : { value }
IPC-->>API : { value }
API-->>UI : 复制到剪贴板
```

图表来源
- [src/preload/secrets/byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/secrets/byokKeyManager.ts:187-213](file://src/main/secrets/byokKeyManager.ts#L187-L213)

### 集成指南与最佳实践
- 客户端实现要点
  - 仅在需要时调用一次性明文读取，复制后立即丢弃明文。
  - 使用摘要数组渲染UI，避免直接显示敏感信息。
  - 对必填参数进行前端校验，减少无效IPC调用。
- 权限与安全
  - settings持久化仅允许非敏感引用，严禁将密钥明文写入settings。
  - 日志默认脱敏，避免敏感字段泄露。
- 版本兼容性
  - 旧版密钥接口与新版凭据接口并存，逐步迁移至凭据payload模式。
- 性能优化
  - 合理使用快照聚合接口，减少多次查询。
  - 控制一次性明文读取频率，避免频繁解密与网络开销。

章节来源
- [docs/architecture/secrets-storage.md:1-34](file://docs/architecture/secrets-storage.md#L1-L34)
- [docs/steps/Step 10.2.BYOK 安全密钥持久化.md:103-167](file://docs/steps/Step 10.2.BYOK 安全密钥持久化.md#L103-L167)