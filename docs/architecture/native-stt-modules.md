# macOS 原生 STT 模块说明

本文档说明 macOS 原生 STT Helper 的拆分后架构，目标是：

- 主入口明确
- 模块边界清晰
- 对上层调用协议保持兼容
- 排障路径可追踪

## 主入口

- Helper 入口：src/main/stt/native/macos/main.swift
- 构建脚本：src/main/stt/native/macos/build-helper.sh
- 产物：
  - .local/macos/SpeechSttHelper.app/Contents/MacOS/SpeechSttHelper

## 架构图

```mermaid
flowchart TD
  A[main.swift\n参数解析/模式分发]
  B[SpeechBridgeAppController.swift\n生命周期编排]
  C[SpeechBridge.swift\n采集与识别引擎]
  D[BridgeAuthorization.swift\n授权状态与输出]
  E[BridgeAudioDevices.swift\n设备枚举/切换/路由稳定]
  F[BridgeConfigChannel.swift\nstdin 配置通道]
  G[BridgeModels.swift\n共享模型与 CLI 配置]
  H[BridgeOutput.swift\nstdout/stderr 输出协议]

  A -->|streaming 模式| B
  A -->|auth-status 模式| D
  A -->|list-devices 模式| E
  A --> G

  B --> C
  B --> D
  B --> E
  B --> F
  B --> H

  C --> E
  C --> H
  D --> H
  E --> H
  F --> C
  G --> B
  G --> A
```

## 模块职责

### main.swift

- 通过 BridgeCommandLineConfig 解析命令行参数。
- 分发运行模式：
  - --auth-status：输出授权快照后退出
  - --list-devices：输出输入设备列表后退出
  - 默认：进入 streaming 生命周期

### BridgeModels.swift

- 定义共享模型：
  - BridgeMessageType
  - BridgeMessage
  - DeviceInfo
  - AuthStatusInfo
- 定义 BridgeCommandLineConfig（CLI 参数归一化）。

### BridgeOutput.swift

- 定义统一输出协议：
  - emitDebug(...)：stderr 调试信息
  - emitBridgeJson(...)：stdout JSON 消息

### BridgeAudioDevices.swift

- 设备枚举：listInputDevices
- 输入路由切换：setDefaultInputDevice
- 路由稳定等待：stabilizeInputRoute
- 设备元信息查询（UID/Name/Input 能力）

### BridgeAuthorization.swift

- 授权状态标签归一化
- 授权快照输出：printAuthStatusAndExit

### BridgeConfigChannel.swift

- 管理 stdin 配置通道
- 解析 config 行并下发 silenceMs 更新

### SpeechBridge.swift

- 核心识别引擎 SpeechBridge：
  - AVAudioEngine 生命周期管理
  - tap 安装与移除
  - partial/final/error 消息发射
  - finalize 定时器
  - 多声道 downmix 逻辑

### SpeechBridgeAppController.swift

- App 生命周期编排：
  - setup / streaming 模式流程
  - 权限检查与失败路径错误发射
  - Bridge 启停与配置通道绑定

## 运行链路（Streaming）

1. main.swift 构建 BridgeCommandLineConfig
2. runSpeechBridgeApp(config) 启动 App Delegate
3. Delegate 执行权限流程：
   - 麦克风权限
   - 语音识别权限（或在启动优化模式下跳过）
4. Delegate 创建 SpeechBridge 并启动识别
5. SpeechBridge 输出：
   - {"type":"partial","text":"..."}
   - {"type":"final","text":"..."}
   - {"type":"error","code":"..."}

## 兼容性约束

- CLI 参数保持兼容：
  - --setup
  - --list-devices
  - --auth-status
  - --auth-status-file=...
  - --language=...
  - --device-id=...
  - --silence-ms=...
  - --skip-speech-auth-check
- stdout/stderr 消息协议保持兼容。
- 与主进程集成契约保持兼容。

## 运维与验证

- Swift 变更后重建 helper：

```bash
./src/main/stt/native/macos/build-helper.sh
```

- 常用验证命令：

```bash
pnpm typecheck
pnpm vitest --run src/main/stt/__test__/MacSpeechSttService.test.ts
```

## 关键日志锚点

### 授权日志模式

默认模式（未设置 `AUTH_LOG_VERBOSE`）下，授权日志做强收敛：

- 程序启动阶段仅输出 1 条聚合日志：`authorization.bootstrap_check`
- 每次 STT Start 仅输出 1 条聚合日志：`stt.start.authorization_check`
- 授权失败相关 `warn/error` 仍会输出（用于故障定位）

启用详细授权日志：

```bash
AUTH_LOG_VERBOSE=1 pnpm dev:stt
```

或使用快捷脚本：

```bash
pnpm dev:stt:auth-verbose
```

详细模式会输出 detect/authorize 的分阶段日志、preflight 细节与
auth probe 原始上下文，适合排查授权异常路径。

排查回归时优先关注：

- debug: SpeechBridge starting
- debug: active input uid=...
- debug: input format sampleRate=... channels=...
- debug: downmix enabled sourceChannels=... targetChannels=1
- debug: downmix select channel=... energy=...
- debug: final source=native|timer

## 时序图（授权到转写）

```mermaid
sequenceDiagram
  participant Renderer as Renderer/UI
  participant Main as Main(MacSpeechSttService)
  participant Helper as SpeechSttHelper
  participant Bridge as SpeechBridge(引擎)

  Renderer->>Main: detect(provider_speech/global_mic)
  Main->>Helper: --auth-status（直接探测）
  Helper-->>Main: {micGranted, speechGranted, ...}
  Main-->>Renderer: authorization.detect(resultCode)

  Renderer->>Main: STT_START
  Main->>Main: ensurePermissionReady()
  alt 已授权
    Main->>Main: permission preflight skipped
  else 未授权或不确定
    Main->>Helper: --setup（preflight）
    Helper-->>Main: exit code
    Main->>Helper: --auth-status（复核）
    Helper-->>Main: final probe snapshot
  end

  Main->>Helper: spawn streaming (--device-id/--silence-ms)
  Helper->>Bridge: start(deviceUID)
  Bridge-->>Main: stdout {type: partial/final, text}
  Main-->>Renderer: onPartial/onFinal

  opt 异常路径
    Bridge-->>Main: stdout {type:error, code}
    Main-->>Renderer: stt.start.failed / onError
  end
```
