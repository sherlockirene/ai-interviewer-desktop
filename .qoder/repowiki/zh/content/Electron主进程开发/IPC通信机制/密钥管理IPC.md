# 密钥管理IPC

<cite>
**本文引用的文件**
- [registerByokSecretsIpc.ts](file://src/main/secrets/registerByokSecretsIpc.ts)
- [byokSecretsAPI.ts](file://src/preload/secrets/byokSecretsAPI.ts)
- [mainByokSecretsService.ts](file://src/main/secrets/mainByokSecretsService.ts)
- [byokKeyManager.ts](file://src/main/secrets/byokKeyManager.ts)
- [byokCredentialManager.ts](file://src/main/secrets/byokCredentialManager.ts)
- [byokProfileManager.ts](file://src/main/secrets/byokProfileManager.ts)
- [byokOperationWrapper.ts](file://src/main/secrets/byokOperationWrapper.ts)
- [mainByokSecretsPersistence.ts](file://src/main/secrets/mainByokSecretsPersistence.ts)
- [ipc.ts](file://src/shared/secrets/ipc.ts)
- [types.ts](file://src/shared/secrets/types.ts)
- [byokSecretsErrors.ts](file://src/main/secrets/byokSecretsErrors.ts)
- [byokSecretsLogFns.ts](file://src/main/secrets/byokSecretsLogFns.ts)
- [byokSecretsValidateFns.ts](file://src/main/secrets/byokSecretsValidateFns.ts)
- [byokSecretsSchemaFns.ts](file://src/main/secrets/byokSecretsSchemaFns.ts)
- [byokSecretsStateFns.ts](file://src/main/secrets/byokSecretsStateFns.ts)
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
本文件面向“密钥管理IPC”主题，系统性阐述面试官应用中BYOK（Bring Your Own Key）密钥管理的IPC实现机制。内容覆盖密钥的加密存储、解密验证、安全轮换、序列化与传输加密、存储保护策略；详述密钥API调用模式、权限验证与安全审计；给出密钥导入导出、批量操作与错误恢复方案；解释密钥管理系统在面试官应用中的安全架构设计（含密钥生命周期管理、访问控制与合规）、以及与AI提供商的集成方式与安全通信协议。

## 项目结构
密钥管理相关代码主要分布在以下层次：
- 主进程（Main）：注册IPC通道、服务编排、持久化、日志与错误处理
- 预加载（Preload）：渲染进程桥接API，封装IPC调用
- 共享（Shared）：IPC通道常量与类型定义
- 管理器（Managers）：凭证与密钥、配置文件（Profile）的业务逻辑

```mermaid
graph TB
subgraph "共享层"
SHARED_TYPES["类型定义<br/>types.ts"]
SHARED_IPC["IPC通道常量<br/>ipc.ts"]
end
subgraph "预加载层"
PRELOAD_API["桥接API<br/>byokSecretsAPI.ts"]
end
subgraph "主进程层"
REG["注册IPC处理器<br/>registerByokSecretsIpc.ts"]
SVC["主服务入口<br/>mainByokSecretsService.ts"]
WRAP["操作包装器<br/>byokOperationWrapper.ts"]
PERSIST["持久化<br/>mainByokSecretsPersistence.ts"]
LOG["日志与脱敏<br/>byokSecretsLogFns.ts"]
ERR["错误模型<br/>byokSecretsErrors.ts"]
VAL["校验函数<br/>byokSecretsValidateFns.ts"]
SCHEMA["模式与迁移<br/>byokSecretsSchemaFns.ts"]
STATE["纯态辅助<br/>byokSecretsStateFns.ts"]
subgraph "管理器"
PROFILE["配置文件管理<br/>byokProfileManager.ts"]
CRED["凭证管理<br/>byokCredentialManager.ts"]
KEY["密钥管理<br/>byokKeyManager.ts"]
end
end
SHARED_IPC --> REG
SHARED_TYPES --> REG
PRELOAD_API --> REG
REG --> SVC
SVC --> WRAP
WRAP --> PROFILE
WRAP --> CRED
WRAP --> KEY
SVC --> PERSIST
WRAP --> LOG
WRAP --> ERR
WRAP --> VAL
WRAP --> SCHEMA
WRAP --> STATE
```

图表来源
- [registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [mainByokSecretsService.ts:1-88](file://src/main/secrets/mainByokSecretsService.ts#L1-L88)
- [byokKeyManager.ts:1-306](file://src/main/secrets/byokKeyManager.ts#L1-L306)
- [byokCredentialManager.ts:1-225](file://src/main/secrets/byokCredentialManager.ts#L1-L225)
- [byokProfileManager.ts:1-151](file://src/main/secrets/byokProfileManager.ts#L1-L151)
- [byokOperationWrapper.ts:1-41](file://src/main/secrets/byokOperationWrapper.ts#L1-L41)
- [mainByokSecretsPersistence.ts:1-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L1-L61)
- [ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)
- [byokSecretsLogFns.ts:1-157](file://src/main/secrets/byokSecretsLogFns.ts#L1-L157)
- [byokSecretsErrors.ts:1-18](file://src/main/secrets/byokSecretsErrors.ts#L1-L18)
- [byokSecretsValidateFns.ts:1-46](file://src/main/secrets/byokSecretsValidateFns.ts#L1-L46)
- [byokSecretsSchemaFns.ts:1-277](file://src/main/secrets/byokSecretsSchemaFns.ts#L1-L277)
- [byokSecretsStateFns.ts:1-76](file://src/main/secrets/byokSecretsStateFns.ts#L1-L76)

章节来源
- [registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [byokSecretsAPI.ts:1-147](file://src/preload/secrets/byokSecretsAPI.ts#L1-L147)
- [ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)

## 核心组件
- IPC通道与类型
  - 通道常量集中于共享层，涵盖凭证与密钥的列举、增删改查、最近使用项、配置文件的增删改查等。
  - 类型定义约束了摘要（无明文）与错误码，确保跨进程边界的数据契约一致。
- 预加载API
  - 渲染进程通过预加载API发起invoke调用，屏蔽底层IPC细节。
- 主服务与管理器
  - 主服务聚合管理器，负责状态装载/保存、Profile切换、凭证与密钥操作。
  - 凭证管理器负责多字段负载的增删改查与一次性可见；密钥管理器负责兼容旧接口的单字段密钥写入与删除。
  - 配置文件管理器负责多配置文件的生命周期管理。
- 持久化与安全
  - 使用Electron安全存储进行加密读写，统一在持久化入口检查加密可用性，避免明文回退。
- 日志与错误
  - 统一的脱敏日志与错误映射，区分预期缺失与异常失败，支持审计与排障。

章节来源
- [ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [types.ts:1-53](file://src/shared/secrets/types.ts#L1-L53)
- [byokSecretsAPI.ts:12-147](file://src/preload/secrets/byokSecretsAPI.ts#L12-L147)
- [mainByokSecretsService.ts:13-88](file://src/main/secrets/mainByokSecretsService.ts#L13-L88)
- [byokCredentialManager.ts:38-225](file://src/main/secrets/byokCredentialManager.ts#L38-L225)
- [byokKeyManager.ts:38-306](file://src/main/secrets/byokKeyManager.ts#L38-L306)
- [byokProfileManager.ts:25-151](file://src/main/secrets/byokProfileManager.ts#L25-L151)
- [mainByokSecretsPersistence.ts:18-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L18-L61)
- [byokSecretsLogFns.ts:109-157](file://src/main/secrets/byokSecretsLogFns.ts#L109-L157)
- [byokSecretsErrors.ts:4-18](file://src/main/secrets/byokSecretsErrors.ts#L4-L18)

## 架构总览
下图展示从渲染进程到主进程的完整调用链，以及主进程内部的服务编排与持久化路径。

```mermaid
sequenceDiagram
participant Renderer as "渲染进程"
participant Preload as "预加载API<br/>byokSecretsAPI.ts"
participant Main as "主进程IPC处理器<br/>registerByokSecretsIpc.ts"
participant Service as "主服务<br/>mainByokSecretsService.ts"
participant Manager as "管理器集合<br/>Profile/Cred/Key"
participant Persist as "持久化<br/>mainByokSecretsPersistence.ts"
Renderer->>Preload : 调用API方法
Preload->>Main : ipcRenderer.invoke(channel, args...)
Main->>Service : withByokIpcGuard包装
Service->>Manager : 分派具体操作
Manager->>Persist : 读取/写入加密文件
Persist-->>Manager : 返回状态或抛错
Manager-->>Service : 返回结果或抛错
Service-->>Main : 返回结果或抛错
Main-->>Preload : 返回结果或错误对象
Preload-->>Renderer : Promise解析
```

图表来源
- [byokSecretsAPI.ts:12-147](file://src/preload/secrets/byokSecretsAPI.ts#L12-L147)
- [registerByokSecretsIpc.ts:60-363](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L363)
- [mainByokSecretsService.ts:13-88](file://src/main/secrets/mainByokSecretsService.ts#L13-L88)
- [byokProfileManager.ts:29-151](file://src/main/secrets/byokProfileManager.ts#L29-L151)
- [byokCredentialManager.ts:54-225](file://src/main/secrets/byokCredentialManager.ts#L54-L225)
- [byokKeyManager.ts:54-306](file://src/main/secrets/byokKeyManager.ts#L54-L306)
- [mainByokSecretsPersistence.ts:28-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L61)

## 详细组件分析

### IPC通道与API调用模式
- 通道命名采用“byok-secrets:*”，覆盖凭证与密钥两类资源，以及配置文件管理。
- 预加载API以invoke封装，返回Promise；错误通过统一映射返回code/message。
- 主进程处理器使用withByokIpcGuard进行参数归一化、错误映射与日志脱敏。

```mermaid
flowchart TD
A["渲染进程调用API"] --> B["预加载API封装invoke"]
B --> C["主进程ipcMain.handle处理器"]
C --> D["withByokIpcGuard包装"]
D --> E["主服务分派到管理器"]
E --> F["持久化读写加密"]
F --> G["返回结果或抛错"]
G --> H["预加载Promise解析"]
```

图表来源
- [byokSecretsAPI.ts:12-147](file://src/preload/secrets/byokSecretsAPI.ts#L12-L147)
- [registerByokSecretsIpc.ts:60-363](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L363)
- [byokOperationWrapper.ts:16-38](file://src/main/secrets/byokOperationWrapper.ts#L16-L38)

章节来源
- [ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [byokSecretsAPI.ts:12-147](file://src/preload/secrets/byokSecretsAPI.ts#L12-L147)
- [registerByokSecretsIpc.ts:60-363](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L363)

### 凭证管理（多字段负载）
- 支持凭证的增删改查与一次性可见；默认字段由提供商标配决定。
- 写入时对payload进行字段级校验与归一化，记录时间戳与标签；读取时支持按字段返回值。
- 删除时若命中当前“最近使用”凭证，会重置为其他凭证或清空。

```mermaid
classDiagram
class 凭证管理器 {
+listCredentialSummaries()
+upsertCredentialPayload()
+removeCredential()
+revealCredentialField()
+readKeyValueForCopy()
}
class 状态辅助 {
+ensureByokProfile()
+ensureByokProvider()
+listByokCredentialSummariesFromProvider()
}
class 校验函数 {
+normalizeByokId()
+normalizeByokCredentialField()
+normalizeByokCredentialPayload()
}
class 模式与迁移 {
+normalizeByokSecretsState()
}
凭证管理器 --> 状态辅助 : "确保存在/列举摘要"
凭证管理器 --> 校验函数 : "参数与载荷校验"
凭证管理器 --> 模式与迁移 : "状态归一化"
```

图表来源
- [byokCredentialManager.ts:38-225](file://src/main/secrets/byokCredentialManager.ts#L38-L225)
- [byokSecretsStateFns.ts:11-76](file://src/main/secrets/byokSecretsStateFns.ts#L11-L76)
- [byokSecretsValidateFns.ts:4-46](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L46)
- [byokSecretsSchemaFns.ts:263-277](file://src/main/secrets/byokSecretsSchemaFns.ts#L263-L277)

章节来源
- [byokCredentialManager.ts:54-225](file://src/main/secrets/byokCredentialManager.ts#L54-L225)
- [byokSecretsStateFns.ts:37-76](file://src/main/secrets/byokSecretsStateFns.ts#L37-L76)
- [byokSecretsValidateFns.ts:26-46](file://src/main/secrets/byokSecretsValidateFns.ts#L26-L46)
- [byokSecretsSchemaFns.ts:263-277](file://src/main/secrets/byokSecretsSchemaFns.ts#L263-L277)

### 密钥管理（兼容旧接口）
- 提供“保存已验证密钥”接口，内部将单值映射为提供商标定的默认字段后写入凭证。
- 列举密钥即列举凭证摘要；删除密钥即删除对应凭证；最近使用密钥与凭证共用同一逻辑。
- 旧版API别名保持向后兼容。

```mermaid
flowchart TD
S["saveVerifiedKey(value)"] --> M["解析提供商标定默认字段"]
M --> U["upsertCredentialPayload(payload)"]
U --> P["持久化写入"]
L["listKeySummaries()"] --> C["复用凭证摘要列表"]
R["removeKey()"] --> D["删除凭证并维护最近使用"]
```

图表来源
- [byokKeyManager.ts:244-257](file://src/main/secrets/byokKeyManager.ts#L244-L257)
- [byokKeyManager.ts:259-290](file://src/main/secrets/byokKeyManager.ts#L259-L290)
- [byokKeyManager.ts:54-78](file://src/main/secrets/byokKeyManager.ts#L54-L78)

章节来源
- [byokKeyManager.ts:244-257](file://src/main/secrets/byokKeyManager.ts#L244-L257)
- [byokKeyManager.ts:259-290](file://src/main/secrets/byokKeyManager.ts#L259-L290)
- [byokKeyManager.ts:54-78](file://src/main/secrets/byokKeyManager.ts#L54-L78)

### 配置文件（Profile）管理
- 支持活动配置文件切换、列举、创建、重命名、删除；默认配置文件不可删除。
- 操作前进行ID归一化与存在性校验，变更后立即持久化。

```mermaid
flowchart TD
A["switchActiveProfile(id)"] --> N["normalizeByokId()"]
N --> E["ensureByokProfile()"]
E --> W["写入state.activeProfileId"]
W --> S["saveMainByokSecretsState()"]
```

图表来源
- [byokProfileManager.ts:35-46](file://src/main/secrets/byokProfileManager.ts#L35-L46)
- [byokProfileManager.ts:116-138](file://src/main/secrets/byokProfileManager.ts#L116-L138)
- [byokSecretsValidateFns.ts:4-13](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L13)

章节来源
- [byokProfileManager.ts:29-151](file://src/main/secrets/byokProfileManager.ts#L29-L151)
- [byokSecretsValidateFns.ts:4-13](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L13)

### 加密存储、序列化与传输加密
- 存储介质：用户数据目录下的加密文件，文件名为固定常量。
- 序列化：JSON字符串化后进行加密；读取时先解密再反序列化。
- 传输加密：IPC调用本身在Electron框架内，结合预加载API与主进程处理器，避免明文泄露。
- 错误与回退：统一在持久化入口检查加密可用性，异常时抛出明确错误码。

```mermaid
flowchart TD
I["输入状态"] --> J["JSON.stringify()"]
J --> K["encryptString()"]
K --> F["写入文件(base64)"]
F --> R["读取文件(base64)"]
R --> D["decryptString()"]
D --> P["JSON.parse()"]
```

图表来源
- [mainByokSecretsPersistence.ts:28-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L61)

章节来源
- [mainByokSecretsPersistence.ts:18-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L18-L61)

### 安全审计与日志策略
- 脱敏规则：对包含敏感关键词的字段键名进行脱敏标记；日志体中不输出原始值。
- 成功日志去重：快照类操作在短时间内去重，降低噪声。
- 失败分类：区分预期缺失（如字段不存在）与异常失败，分别记录不同级别日志。

```mermaid
flowchart TD
M["构建元数据"] --> R["redactSensitiveLogPayload()"]
R --> OK{"是否应记录成功?"}
OK --> |是| L1["logByokOperationOk()"]
OK --> |否| SKIP["跳过"]
L1 --> END1["结束"]
SKIP --> END2["结束"]
```

图表来源
- [byokSecretsLogFns.ts:109-157](file://src/main/secrets/byokSecretsLogFns.ts#L109-L157)

章节来源
- [byokSecretsLogFns.ts:109-157](file://src/main/secrets/byokSecretsLogFns.ts#L109-L157)

### 权限验证与访问控制
- 参数校验：所有外部输入均进行非空、长度、格式校验，避免注入与越界。
- 最小暴露：摘要类型默认不包含明文；一次性可见仅返回单个字段值。
- 操作包装：统一的withOp包装器确保每个操作都有明确的元数据与审计轨迹。

章节来源
- [byokSecretsValidateFns.ts:4-46](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L46)
- [byokCredentialManager.ts:151-185](file://src/main/secrets/byokCredentialManager.ts#L151-L185)
- [byokOperationWrapper.ts:16-38](file://src/main/secrets/byokOperationWrapper.ts#L16-L38)

### 密钥生命周期管理与合规
- 生命周期：创建（写入凭证/密钥）、更新（覆盖写入）、查询（摘要/一次性可见）、删除（移除凭证/密钥）。
- 合规要点：加密存储、最小化日志、错误码标准化、默认配置文件不可删除、最近使用一致性维护。
- 审计：所有变更操作均有日志记录，支持追踪与回溯。

章节来源
- [byokCredentialManager.ts:80-149](file://src/main/secrets/byokCredentialManager.ts#L80-L149)
- [byokKeyManager.ts:244-290](file://src/main/secrets/byokKeyManager.ts#L244-L290)
- [byokProfileManager.ts:116-138](file://src/main/secrets/byokProfileManager.ts#L116-L138)
- [byokSecretsLogFns.ts:113-157](file://src/main/secrets/byokSecretsLogFns.ts#L113-L157)

### 与AI提供商的集成与安全通信
- 提供商ID归一化：对传入的providerId进行标准化，确保跨提供商标识一致。
- 字段映射：旧版单值密钥写入通过解析默认字段，兼容多字段凭证结构。
- 一次性可见：按提供商标定的默认字段返回值，避免一次性暴露全部字段。

章节来源
- [byokKeyManager.ts:43-44](file://src/main/secrets/byokKeyManager.ts#L43-L44)
- [byokCredentialManager.ts:203-213](file://src/main/secrets/byokCredentialManager.ts#L203-L213)
- [byokSecretsSchemaFns.ts:3-5](file://src/main/secrets/byokSecretsSchemaFns.ts#L3-L5)

## 依赖关系分析
- 解耦与内聚
  - 预加载API与主进程处理器通过共享IPC通道常量耦合，业务逻辑集中在管理器与服务层，内聚度高。
  - 管理器之间低耦合，通过主服务统一编排。
- 外部依赖
  - Electron安全存储用于加密/解密；文件系统用于持久化。
- 循环依赖
  - 未发现直接循环依赖；持久化模块被服务层延迟引入，避免初始化时的循环。

```mermaid
graph LR
PRELOAD["预加载API"] --> IPC["IPC通道常量"]
IPC --> MAIN["主进程处理器"]
MAIN --> SERVICE["主服务"]
SERVICE --> MANAGER["管理器集合"]
SERVICE --> PERSIST["持久化"]
MANAGER --> VALIDATE["校验函数"]
MANAGER --> SCHEMA["模式与迁移"]
MANAGER --> STATE["状态辅助"]
```

图表来源
- [byokSecretsAPI.ts:12-147](file://src/preload/secrets/byokSecretsAPI.ts#L12-L147)
- [ipc.ts:1-20](file://src/shared/secrets/ipc.ts#L1-L20)
- [registerByokSecretsIpc.ts:60-363](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L363)
- [mainByokSecretsService.ts:13-88](file://src/main/secrets/mainByokSecretsService.ts#L13-L88)
- [byokCredentialManager.ts:38-225](file://src/main/secrets/byokCredentialManager.ts#L38-L225)
- [byokKeyManager.ts:38-306](file://src/main/secrets/byokKeyManager.ts#L38-L306)
- [byokProfileManager.ts:25-151](file://src/main/secrets/byokProfileManager.ts#L25-L151)
- [mainByokSecretsPersistence.ts:28-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L61)
- [byokSecretsValidateFns.ts:4-46](file://src/main/secrets/byokSecretsValidateFns.ts#L4-L46)
- [byokSecretsSchemaFns.ts:263-277](file://src/main/secrets/byokSecretsSchemaFns.ts#L263-L277)
- [byokSecretsStateFns.ts:11-76](file://src/main/secrets/byokSecretsStateFns.ts#L11-L76)

章节来源
- [registerByokSecretsIpc.ts:60-363](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L363)
- [mainByokSecretsService.ts:13-88](file://src/main/secrets/mainByokSecretsService.ts#L13-L88)
- [mainByokSecretsPersistence.ts:28-61](file://src/main/secrets/mainByokSecretsPersistence.ts#L28-L61)

## 性能考量
- 操作去重：快照类成功日志在窗口期内去重，减少高频读取带来的日志噪声。
- 异步I/O：持久化采用异步读写，避免阻塞主线程。
- 数据结构：摘要优先、一次性可见，降低内存与网络传输压力。
- 校验前置：参数与载荷在校验阶段尽早失败，减少无效I/O。

## 故障排查指南
- 常见错误码
  - invalid_args：参数非法（必填缺失、超长、格式不符）
  - io_error：IO失败（文件读写异常）
  - not_found：资源不存在（凭证/密钥/配置文件）
  - encryption_unavailable：系统加密不可用
- 排查步骤
  - 检查IPC通道名称与参数类型是否匹配
  - 查看日志中脱敏后的元数据定位问题范围
  - 确认加密可用性与文件权限
  - 对照错误码进行针对性修复（如补齐必填字段、修正提供商标识）

章节来源
- [byokSecretsErrors.ts:4-18](file://src/main/secrets/byokSecretsErrors.ts#L4-L18)
- [byokSecretsLogFns.ts:128-157](file://src/main/secrets/byokSecretsLogFns.ts#L128-L157)
- [mainByokSecretsPersistence.ts:19-26](file://src/main/secrets/mainByokSecretsPersistence.ts#L19-L26)

## 结论
该BYOK密钥管理IPC实现以清晰的分层与严格的边界契约为核心，结合加密存储、脱敏日志与标准化错误模型，提供了安全、可观测、可维护的密钥管理能力。通过凭证与密钥双轨管理、配置文件多态与一次性可见策略，满足面试官应用在多提供商场景下的密钥安全与合规需求。

## 附录

### API清单与调用模式
- 凭证
  - 列举摘要：listCredentialSummaries
  - 写入凭证：upsertCredentialPayload
  - 删除凭证：removeCredential
  - 指定字段可见：revealCredentialField
  - 一次性可见：readKeyValueForCopy
- 密钥
  - 列举密钥：listKeys
  - 保存已验证密钥：upsertKey（兼容旧接口）
  - 删除密钥：deleteKey
  - 最近使用密钥：getLastUsedKeyId / setLastUsedKeyId
- 配置文件
  - 列举快照：listProfileProviderSnapshots
  - 获取/设置活动配置文件：getActiveProfileId / setActiveProfileId
  - 列举/创建/重命名/删除配置文件：listProfiles / createProfile / renameProfile / deleteProfile

章节来源
- [byokSecretsAPI.ts:14-143](file://src/preload/secrets/byokSecretsAPI.ts#L14-L143)
- [registerByokSecretsIpc.ts:63-361](file://src/main/secrets/registerByokSecretsIpc.ts#L63-L361)