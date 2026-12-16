# Electron主进程开发

<cite>
**本文引用的文件**
- [src/main/index.ts](file://src/main/index.ts)
- [src/main/windows/main.ts](file://src/main/windows/main.ts)
- [src/main/lifecycle/registerAppCleanup.ts](file://src/main/lifecycle/registerAppCleanup.ts)
- [src/main/stt/registerMacSpeechSttIpc.ts](file://src/main/stt/registerMacSpeechSttIpc.ts)
- [src/main/permissions/registerPermissionsIpc.ts](file://src/main/permissions/registerPermissionsIpc.ts)
- [src/main/permissions/registerAuthorizationCenterIpc.ts](file://src/main/permissions/registerAuthorizationCenterIpc.ts)
- [src/main/permissions/AuthorizationCenter.ts](file://src/main/permissions/AuthorizationCenter.ts)
- [src/main/settings/registerSettingsIpc.ts](file://src/main/settings/registerSettingsIpc.ts)
- [src/main/auth/registerAuthDeviceIdIpc.ts](file://src/main/auth/registerAuthDeviceIdIpc.ts)
- [src/main/secrets/registerByokSecretsIpc.ts](file://src/main/secrets/registerByokSecretsIpc.ts)
- [src/main/update/registerAutoUpdate.ts](file://src/main/update/registerAutoUpdate.ts)
- [src/main/qdrant/QdrantServiceManager.ts](file://src/main/qdrant/QdrantServiceManager.ts)
- [src/shared/app/ipc.ts](file://src/shared/app/ipc.ts)
- [electron.vite.config.ts](file://electron.vite.config.ts)
- [package.json](file://package.json)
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
本技术文档面向AI面试官项目的Electron主进程开发者，系统性阐述主进程的架构设计、生命周期管理、窗口管理、IPC通信机制、系统集成功能（macOS原生桥接、权限管理、文件系统操作）、安全策略与权限控制，并提供性能优化建议与调试技巧。文档以代码为依据，结合可视化图表帮助理解主进程如何协调渲染进程、系统服务与本地资源。

## 项目结构
主进程入口位于 src/main/index.ts，负责应用初始化、窗口创建、IPC注册与资源清理；窗口逻辑集中在 src/main/windows/main.ts；各类功能通过独立模块注册IPC处理器，如STT、权限、设置、认证设备ID、BYOK密钥、自动更新与Qdrant本地向量数据库管理。

```mermaid
graph TB
A["主进程入口<br/>src/main/index.ts"] --> B["窗口工厂<br/>src/main/windows/main.ts"]
A --> C["STT IPC 注册<br/>src/main/stt/registerMacSpeechSttIpc.ts"]
A --> D["权限 IPC 注册<br/>src/main/permissions/registerPermissionsIpc.ts"]
A --> E["授权中心 IPC 注册<br/>src/main/permissions/registerAuthorizationCenterIpc.ts"]
A --> F["设置 IPC 注册<br/>src/main/settings/registerSettingsIpc.ts"]
A --> G["设备ID IPC 注册<br/>src/main/auth/registerAuthDeviceIdIpc.ts"]
A --> H["BYOK 密钥 IPC 注册<br/>src/main/secrets/registerByokSecretsIpc.ts"]
A --> I["自动更新注册<br/>src/main/update/registerAutoUpdate.ts"]
A --> J["Qdrant 服务管理器<br/>src/main/qdrant/QdrantServiceManager.ts"]
A --> K["生命周期清理<br/>src/main/lifecycle/registerAppCleanup.ts"]
```

**图表来源**
- [src/main/index.ts:1-107](file://src/main/index.ts#L1-L107)
- [src/main/windows/main.ts:1-105](file://src/main/windows/main.ts#L1-L105)
- [src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [src/main/permissions/registerPermissionsIpc.ts:1-109](file://src/main/permissions/registerPermissionsIpc.ts#L1-L109)
- [src/main/permissions/registerAuthorizationCenterIpc.ts:1-40](file://src/main/permissions/registerAuthorizationCenterIpc.ts#L1-L40)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/main/auth/registerAuthDeviceIdIpc.ts:1-59](file://src/main/auth/registerAuthDeviceIdIpc.ts#L1-L59)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/update/registerAutoUpdate.ts:1-321](file://src/main/update/registerAutoUpdate.ts#L1-L321)
- [src/main/qdrant/QdrantServiceManager.ts:1-153](file://src/main/qdrant/QdrantServiceManager.ts#L1-L153)
- [src/main/lifecycle/registerAppCleanup.ts:1-35](file://src/main/lifecycle/registerAppCleanup.ts#L1-L35)

**章节来源**
- [src/main/index.ts:1-107](file://src/main/index.ts#L1-L107)
- [src/main/windows/main.ts:1-105](file://src/main/windows/main.ts#L1-L105)

## 核心组件
- 应用入口与初始化：集中式日志初始化、单实例锁、COOP/COEP响应头注入、窗口创建、各功能IPC注册与清理钩子注册。
- 窗口管理：根据屏幕工作区动态计算主窗体尺寸，启用上下文菜单，禁用沙箱与webSecurity以支持跨域验证场景，开发时自动打开调试工具。
- 生命周期管理：在 before-quit 事件中向所有窗口广播关闭信号，并有序释放STT与Qdrant资源。
- IPC通信：围绕STT、权限、授权中心、设置、设备ID、BYOK密钥、自动更新等模块建立稳定的请求-响应通道。
- 系统集成：macOS原生语音STT桥接、系统权限查询与引导、本地文件系统持久化、Qdrant本地向量数据库自启动。
- 安全策略：禁用沙箱与webSecurity用于特定场景，同时通过BYOK密钥管理与严格日志脱敏保障敏感数据安全。

**章节来源**
- [src/main/index.ts:20-107](file://src/main/index.ts#L20-L107)
- [src/main/windows/main.ts:68-104](file://src/main/windows/main.ts#L68-L104)
- [src/main/lifecycle/registerAppCleanup.ts:13-34](file://src/main/lifecycle/registerAppCleanup.ts#L13-L34)

## 架构总览
下图展示主进程启动到运行的关键路径：入口初始化、窗口创建、IPC注册、系统服务启动与生命周期清理。

```mermaid
sequenceDiagram
participant App as "应用"
participant Main as "主进程入口<br/>index.ts"
participant Win as "窗口工厂<br/>main.ts"
participant IPC as "IPC注册"
participant Sys as "系统服务<br/>Qdrant/STT"
participant Life as "生命周期<br/>registerAppCleanup"
App->>Main : "启动并获取单实例锁"
Main->>Main : "whenReady + 注入COOP/COEP"
Main->>Win : "创建主窗口"
Main->>IPC : "注册STT/权限/设置/认证/密钥/更新等IPC"
Main->>Sys : "启动Qdrant服务管理器"
Main->>Life : "注册before-quit清理"
IPC-->>Main : "处理渲染进程请求"
Life-->>IPC : "before-quit广播关闭信号"
```

**图表来源**
- [src/main/index.ts:23-58](file://src/main/index.ts#L23-L58)
- [src/main/windows/main.ts:53-104](file://src/main/windows/main.ts#L53-L104)
- [src/main/lifecycle/registerAppCleanup.ts:18-33](file://src/main/lifecycle/registerAppCleanup.ts#L18-L33)
- [src/main/qdrant/QdrantServiceManager.ts:36-120](file://src/main/qdrant/QdrantServiceManager.ts#L36-L120)

## 详细组件分析

### 窗口管理系统
- 动态尺寸：根据主屏工作区比例与宽高比计算初始宽高，限定最小/最大值并保持16:9比例。
- 行为特性：居中显示、可移动可调整大小、隐藏标题栏、开发模式自动打开DevTools。
- 安全配置：禁用沙箱与webSecurity，允许跨域验证请求；预加载脚本路径固定。
- 关闭策略：窗口关闭时销毁所有窗口，避免残留进程。

```mermaid
flowchart TD
Start(["创建主窗口"]) --> GetScreen["获取主屏工作区尺寸"]
GetScreen --> CalcSize["按比例与宽高比计算目标尺寸"]
CalcSize --> Clamp["限制在最小/最大宽度范围内"]
Clamp --> Aspect["按16:9比例换算高度"]
Aspect --> Create["创建BrowserWindow并设置webPreferences"]
Create --> DevTools{"是否开发环境?"}
DevTools --> |是| OpenDev["打开DevTools"]
DevTools --> |否| Show["直接显示窗口"]
OpenDev --> Show
Show --> CloseHook["注册窗口关闭销毁逻辑"]
```

**图表来源**
- [src/main/windows/main.ts:18-51](file://src/main/windows/main.ts#L18-L51)
- [src/main/windows/main.ts:68-104](file://src/main/windows/main.ts#L68-L104)

**章节来源**
- [src/main/windows/main.ts:18-104](file://src/main/windows/main.ts#L18-L104)

### IPC通信机制与消息协议
- STT模块：提供 start/stop/updateConfig/listDevices/authStatus/requestAuth 四类IPC处理函数，事件通过广播转发至所有窗口。
- 权限模块：getStatus/request/openSettings/openExternal，针对macOS提供麦克风与屏幕捕获权限查询与引导。
- 授权中心：detect/authorize 两类IPC，委托给 AuthorizationCenter 执行全局麦克风与提供商语音授权检测与授权流程。
- 设置模块：getItem/setItem/removeItem 提供轻量键值存储。
- 设备ID：为认证场景提供稳定的桌面设备ID生成与持久化。
- BYOK密钥：统一的IPC守卫包装，规范化参数、错误映射与日志脱敏。
- 自动更新：getState/installUpdate 以及多事件监听（检查、可用、下载进度、未发现、错误、已下载），支持开发模式强制更新配置与外部下载地址。

```mermaid
sequenceDiagram
participant R as "渲染进程"
participant M as "主进程"
participant S as "服务/系统"
participant W as "窗口集合"
R->>M : "ipcMain.handle('stt : start'|'stop'|'updateConfig')"
M->>S : "调用MacSpeechSttService"
S-->>M : "partial/final/error事件"
M->>W : "broadcast STT_IPC_CHANNELS.*"
R->>M : "ipcMain.handle('permissions : getStatus'|'request'|'openSettings'|'openExternal')"
M->>S : "systemPreferences/系统设置/外部浏览器"
S-->>M : "返回状态或执行结果"
M-->>R : "Promise结果"
R->>M : "ipcMain.handle('authorization : detect'|'authorize')"
M->>S : "AuthorizationCenter执行策略"
S-->>M : "授权结果"
M-->>R : "Promise结果"
R->>M : "ipcMain.handle('settings : getItem'|'setItem'|'removeItem')"
M->>M : "读取/写入用户数据目录下的settings.json"
M-->>R : "Promise结果"
R->>M : "ipcMain.handle('auth : device-id : get')"
M->>M : "生成/读取持久化设备ID"
M-->>R : "Promise结果"
R->>M : "ipcMain.handle('byok : *')"
M->>S : "ByokSecretsService执行凭据/密钥操作"
S-->>M : "Promise结果"
M-->>R : "Promise结果"
R->>M : "ipcMain.handle('update : getState'|'installUpdate')"
M->>S : "autoUpdater事件流"
S-->>M : "状态变更/下载进度/错误"
M-->>R : "Promise结果 或 广播状态"
```

**图表来源**
- [src/main/stt/registerMacSpeechSttIpc.ts:33-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L33-L110)
- [src/main/permissions/registerPermissionsIpc.ts:91-108](file://src/main/permissions/registerPermissionsIpc.ts#L91-L108)
- [src/main/permissions/registerAuthorizationCenterIpc.ts:30-38](file://src/main/permissions/registerAuthorizationCenterIpc.ts#L30-L38)
- [src/main/settings/registerSettingsIpc.ts:34-60](file://src/main/settings/registerSettingsIpc.ts#L34-L60)
- [src/main/auth/registerAuthDeviceIdIpc.ts:54-58](file://src/main/auth/registerAuthDeviceIdIpc.ts#L54-L58)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)
- [src/main/update/registerAutoUpdate.ts:107-320](file://src/main/update/registerAutoUpdate.ts#L107-L320)

**章节来源**
- [src/main/stt/registerMacSpeechSttIpc.ts:1-111](file://src/main/stt/registerMacSpeechSttIpc.ts#L1-L111)
- [src/main/permissions/registerPermissionsIpc.ts:1-109](file://src/main/permissions/registerPermissionsIpc.ts#L1-L109)
- [src/main/permissions/registerAuthorizationCenterIpc.ts:1-40](file://src/main/permissions/registerAuthorizationCenterIpc.ts#L1-L40)
- [src/main/settings/registerSettingsIpc.ts:1-61](file://src/main/settings/registerSettingsIpc.ts#L1-L61)
- [src/main/auth/registerAuthDeviceIdIpc.ts:1-59](file://src/main/auth/registerAuthDeviceIdIpc.ts#L1-L59)
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)
- [src/main/update/registerAutoUpdate.ts:1-321](file://src/main/update/registerAutoUpdate.ts#L1-L321)

### 授权中心与权限管理
- 授权中心：提供全局麦克风与提供商语音两条授权“通道”，内置引导式探测与授权流程，支持日志快照与可选详细日志开关。
- 权限IPC：封装macOS媒体访问状态查询、权限请求与系统设置页面跳转，对非Darwin平台返回不可用状态。
- 代理委托：授权中心通过speechDelegate与STT授权状态对接，形成“检测-授权”的闭环。

```mermaid
classDiagram
class AuthorizationCenter {
-helperMicCache
-logState
-bootstrapState
-authLogVerbose
+detect(input) Promise
+authorize(input) Promise
-runDetectGlobalMic(...)
-runAuthorizeGlobalMic(...)
-runDetectProviderSpeech(...)
-runAuthorizeProviderSpeech(...)
-logComposed(...)
-logDetect(...)
-logAuthorize(...)
}
class MacSpeechSttService {
+getAuthorizationStatus()
+requestAuthorization()
+start(config)
+stop()
+shutdown()
}
AuthorizationCenter --> MacSpeechSttService : "通过speechDelegate委托"
```

**图表来源**
- [src/main/permissions/AuthorizationCenter.ts:39-205](file://src/main/permissions/AuthorizationCenter.ts#L39-L205)
- [src/main/permissions/registerAuthorizationCenterIpc.ts:21-38](file://src/main/permissions/registerAuthorizationCenterIpc.ts#L21-L38)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)

**章节来源**
- [src/main/permissions/AuthorizationCenter.ts:1-206](file://src/main/permissions/AuthorizationCenter.ts#L1-L206)
- [src/main/permissions/registerPermissionsIpc.ts:34-86](file://src/main/permissions/registerPermissionsIpc.ts#L34-L86)
- [src/main/permissions/registerAuthorizationCenterIpc.ts:1-40](file://src/main/permissions/registerAuthorizationCenterIpc.ts#L1-L40)

### BYOK密钥与安全边界
- 统一IPC守卫：参数标准化、错误码映射、日志脱敏，确保错误信息不泄露明文密钥。
- 能力覆盖：凭据列表、凭据增改、字段一次性可见、密钥列表、密钥增改删、最近使用密钥、个人档管理等。
- 日志策略：成功与失败均记录结构化日志，元信息经脱敏函数处理。

```mermaid
flowchart TD
A["渲染进程发起BYOK操作"] --> B["ipcMain.handle 包装器<br/>withByokIpcGuard"]
B --> C["参数标准化/必填校验"]
C --> D["调用主进程服务<br/>createMainByokSecretsService"]
D --> E{"是否异常?"}
E --> |否| F["记录成功日志(脱敏)"]
E --> |是| G["映射错误码并记录失败日志(脱敏)"]
F --> H["返回Promise结果"]
G --> H
```

**图表来源**
- [src/main/secrets/registerByokSecretsIpc.ts:40-58](file://src/main/secrets/registerByokSecretsIpc.ts#L40-L58)
- [src/main/secrets/registerByokSecretsIpc.ts:60-362](file://src/main/secrets/registerByokSecretsIpc.ts#L60-L362)

**章节来源**
- [src/main/secrets/registerByokSecretsIpc.ts:1-363](file://src/main/secrets/registerByokSecretsIpc.ts#L1-L363)

### 自动更新与发布集成
- 状态机：idle/checking/downloading/downloaded/error，严格避免过期状态覆盖。
- 开发模式：可通过环境变量开启强制开发更新配置与指定版本号。
- 外部下载：当无法自动安装时，打开外部下载链接并广播错误状态。
- 延迟检查：启动后延迟若干毫秒再检查更新，避免阻塞主流程。

```mermaid
sequenceDiagram
participant M as "主进程"
participant U as "autoUpdater"
participant R as "渲染进程"
M->>U : "订阅事件(checking/update-available/download-progress/...)"
U-->>M : "事件回调"
M->>R : "广播UPDATE_IPC_CHANNELS.stateChanged"
R->>M : "getState/installUpdate"
M-->>R : "Promise结果"
Note over M,R : "downloaded状态下忽略部分事件，防止状态回退"
```

**图表来源**
- [src/main/update/registerAutoUpdate.ts:107-320](file://src/main/update/registerAutoUpdate.ts#L107-L320)

**章节来源**
- [src/main/update/registerAutoUpdate.ts:1-321](file://src/main/update/registerAutoUpdate.ts#L1-321)

### Qdrant本地向量数据库管理
- 自启动策略：仅在本地URL且二进制存在时启动；健康检查失败则标记失败并停止进程。
- 进程生命周期：spawn启动、监听错误与退出、等待健康状态、超时则停止并回滚。
- 配置注入：构建环境变量、创建数据目录、超时与轮询间隔可配置。

```mermaid
flowchart TD
Start(["start()"]) --> CheckStatus{"状态为running/starting?"}
CheckStatus --> |是| Return["返回当前状态"]
CheckStatus --> |否| EnsureCfg["ensureQdrantConfig"]
EnsureCfg --> Local{"本地URL?"}
Local --> |否| Disabled["标记disabled并返回"]
Local --> |是| Health{"健康检查?"}
Health --> |是| Running["标记running并返回"]
Health --> |否| Spawn{"二进制存在?"}
Spawn --> |否| Failed["标记failed并返回"]
Spawn --> |是| Run["spawn子进程并忽略stdio"]
Run --> Wait["等待健康状态"]
Wait --> Ready{"健康?"}
Ready --> |是| Running
Ready --> |否| Stop["停止并标记failed"]
```

**图表来源**
- [src/main/qdrant/QdrantServiceManager.ts:36-120](file://src/main/qdrant/QdrantServiceManager.ts#L36-L120)

**章节来源**
- [src/main/qdrant/QdrantServiceManager.ts:1-153](file://src/main/qdrant/QdrantServiceManager.ts#L1-L153)

## 依赖关系分析
- 入口对各功能模块的依赖：通过集中注册实现低耦合；生命周期清理对STT与Qdrant提供可插拔的清理函数。
- 窗口对预加载与上下文菜单的依赖：预加载脚本提供API门面，上下文菜单增强用户体验。
- 更新模块对electron-updater与外部下载链接的依赖：通过环境变量控制行为与下载源。
- Qdrant模块对本地二进制与网络库的依赖：通过可注入依赖提升可测试性。

```mermaid
graph LR
Index["index.ts"] --> Win["windows/main.ts"]
Index --> STT["stt/registerMacSpeechSttIpc.ts"]
Index --> Perm["permissions/registerPermissionsIpc.ts"]
Index --> Authz["permissions/registerAuthorizationCenterIpc.ts"]
Index --> Settings["settings/registerSettingsIpc.ts"]
Index --> DeviceId["auth/registerAuthDeviceIdIpc.ts"]
Index --> Byok["secrets/registerByokSecretsIpc.ts"]
Index --> Update["update/registerAutoUpdate.ts"]
Index --> Qdrant["qdrant/QdrantServiceManager.ts"]
Index --> Cleanup["lifecycle/registerAppCleanup.ts"]
```

**图表来源**
- [src/main/index.ts:23-58](file://src/main/index.ts#L23-L58)

**章节来源**
- [src/main/index.ts:1-107](file://src/main/index.ts#L1-L107)

## 性能考虑
- 窗口尺寸计算：优先使用工作区尺寸，避免极端分辨率导致的过度缩放；保持16:9比例减少布局重算。
- IPC广播：STT事件广播至所有窗口，建议渲染侧按需订阅，避免不必要的渲染压力。
- 自动更新：延迟检查与事件节流，避免频繁网络请求；开发模式强制更新仅在需要时开启。
- Qdrant启动：健康检查与超时控制，失败快速回退，避免阻塞主流程。
- 预加载与渲染：预加载脚本与渲染进程分离，避免在主进程执行重计算任务。

[本节为通用指导，无需具体文件引用]

## 故障排除指南
- 窗口无显示或尺寸异常
  - 检查主屏工作区尺寸解析与比例计算逻辑。
  - 确认开发模式下DevTools自动打开与窗口show时机。
  - 参考：[src/main/windows/main.ts:18-104](file://src/main/windows/main.ts#L18-L104)
- STT无事件或授权失败
  - 确认平台为Darwin且已正确注册STT IPC。
  - 检查授权状态与请求流程，必要时通过授权中心进行探测与授权。
  - 参考：[src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)，[src/main/permissions/registerAuthorizationCenterIpc.ts:21-38](file://src/main/permissions/registerAuthorizationCenterIpc.ts#L21-L38)
- 权限无法获取或系统设置页无法打开
  - macOS平台检查系统权限状态与设置URL映射。
  - 非Darwin平台返回不可用状态属预期。
  - 参考：[src/main/permissions/registerPermissionsIpc.ts:9-17](file://src/main/permissions/registerPermissionsIpc.ts#L9-L17)，[src/main/permissions/registerPermissionsIpc.ts:34-86](file://src/main/permissions/registerPermissionsIpc.ts#L34-L86)
- 设置持久化失败
  - 检查用户数据目录权限与文件读写异常处理。
  - 参考：[src/main/settings/registerSettingsIpc.ts:12-29](file://src/main/settings/registerSettingsIpc.ts#L12-L29)
- BYOK密钥操作报错
  - 使用IPC守卫包装会将错误映射为稳定错误码，查看日志脱敏后的元信息定位问题。
  - 参考：[src/main/secrets/registerByokSecretsIpc.ts:29-58](file://src/main/secrets/registerByokSecretsIpc.ts#L29-L58)
- 自动更新不生效
  - 开发模式需开启强制更新配置与指定版本号；外部下载URL缺失时会广播错误。
  - 参考：[src/main/update/registerAutoUpdate.ts:208-232](file://src/main/update/registerAutoUpdate.ts#L208-L232)，[src/main/update/registerAutoUpdate.ts:171-203](file://src/main/update/registerAutoUpdate.ts#L171-L203)
- Qdrant启动失败
  - 检查本地URL、二进制路径、数据目录创建与健康检查超时。
  - 参考：[src/main/qdrant/QdrantServiceManager.ts:47-120](file://src/main/qdrant/QdrantServiceManager.ts#L47-L120)

**章节来源**
- [src/main/windows/main.ts:18-104](file://src/main/windows/main.ts#L18-L104)
- [src/main/stt/registerMacSpeechSttIpc.ts:24-110](file://src/main/stt/registerMacSpeechSttIpc.ts#L24-L110)
- [src/main/permissions/registerPermissionsIpc.ts:9-17](file://src/main/permissions/registerPermissionsIpc.ts#L9-L17)
- [src/main/permissions/registerPermissionsIpc.ts:34-86](file://src/main/permissions/registerPermissionsIpc.ts#L34-L86)
- [src/main/settings/registerSettingsIpc.ts:12-29](file://src/main/settings/registerSettingsIpc.ts#L12-L29)
- [src/main/secrets/registerByokSecretsIpc.ts:29-58](file://src/main/secrets/registerByokSecretsIpc.ts#L29-L58)
- [src/main/update/registerAutoUpdate.ts:208-232](file://src/main/update/registerAutoUpdate.ts#L208-L232)
- [src/main/update/registerAutoUpdate.ts:171-203](file://src/main/update/registerAutoUpdate.ts#L171-L203)
- [src/main/qdrant/QdrantServiceManager.ts:47-120](file://src/main/qdrant/QdrantServiceManager.ts#L47-L120)

## 结论
本主进程通过集中式入口、模块化IPC注册与可插拔系统服务，实现了对STT、权限、设置、认证、密钥、更新与本地向量数据库的统一管控。在保证开发体验的同时，通过严格的日志脱敏与事件状态机确保了安全性与稳定性。建议在扩展新功能时遵循现有IPC与日志规范，复用授权中心与Qdrant管理器等基础设施，以降低耦合并提升可维护性。

[本节为总结性内容，无需具体文件引用]

## 附录
- 构建与开发配置
  - electron-vite配置：分别构建main、preload与renderer，注入环境变量与路径别名，开发服务器端口来自共享设置。
  - package.json脚本：包含开发、构建、打包、签名与发布相关命令，支持macOS STT辅助程序构建与权限重置脚本。
- 安全边界与沙箱
  - 主窗口禁用沙箱与webSecurity以满足跨域验证需求；BYOK密钥管理与日志脱敏作为敏感数据保护手段。
- 调试技巧
  - 开发模式自动打开DevTools；启用授权中心详细日志需设置环境变量；通过窗口opacity与alwaysOnTop的IPC处理验证主进程窗口控制。

**章节来源**
- [electron.vite.config.ts:20-96](file://electron.vite.config.ts#L20-L96)
- [package.json:17-85](file://package.json#L17-L85)
- [src/main/index.ts:59-105](file://src/main/index.ts#L59-L105)