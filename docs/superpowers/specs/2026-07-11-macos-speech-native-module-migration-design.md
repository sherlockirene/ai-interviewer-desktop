# macOS Speech 原生模块迁移设计

## 1. 背景

当前 macOS 系统语音识别通过独立的 `SpeechSttHelper.app` 运行。主程序以
子进程或 LaunchServices 启动 Helper，由 Helper 使用 `Speech.framework` 和
`AVFoundation` 完成权限检查、录音与识别。

该架构带来以下产品和发布问题：

- 麦克风与语音识别权限归属于 Helper，而不是主程序；
- Helper 使用普通 App 激活策略，会出现在 Dock 并影响主程序一键隐藏；
- Helper 无法启动时，重复权限探测可能反复触发 macOS 错误弹窗；
- Helper 拥有独立 Bundle ID、架构与签名链，增加打包、公证和升级维护成本；
- stdin/stdout JSON 协议和子进程生命周期增加了错误恢复复杂度。

本设计将 macOS Speech 原生能力迁入 Electron Main 的进程身份，并彻底删除
独立 Helper。

## 2. 目标

- 通过主程序身份请求麦克风与语音识别权限；
- 删除 `SpeechSttHelper.app`，消除额外 Dock 图标、启动弹窗和独立签名；
- 保持 Renderer、Preload、共享 STT 契约及现有产品行为稳定；
- 复用现有 Swift 识别逻辑，避免用 Objective-C++ 重写整个识别实现；
- 在 Apple Silicon 和 Intel Mac 上使用相同命令，按当前机器自动编译对应架构；
- 建立可测试、可签名、可公证的 Electron 原生模块发布链路。

## 3. 非目标

- 不调整 VAD、分句算法、计费、设置页或其他 STT Provider；
- 不引入 XPC Service、Electron Utility Process 或其他常驻辅助进程；
- 不交叉编译，不生成 universal binary；
- 不长期保留旧 Helper、隐藏开关或生产 fallback；
- 不改变上层 STT 事件和错误模型，除非原生边界需要补充现有错误原因；
- 不在开发模式下伪装正式 Bundle 身份。

## 4. 方案选择

### 4.1 采用方案

采用“Swift 核心 + 极薄 Objective-C++ N-API 桥接层”。

```text
Renderer
  -> existing Preload / IPC
  -> MacSpeechSttService
  -> MacSpeechNativeAdapter
  -> macSpeechNative.node
  -> Swift MacSpeechRuntime
  -> Speech.framework / AVFoundation
```

Swift 继续承载权限、设备枚举、音频采集、语音识别和静音提交逻辑。
Objective-C++ 只负责 N-API 参数转换、线程安全回调和生命周期桥接。

### 4.2 未采用方案

纯 Objective-C++ N-API 实现会重写大部分现有 Swift 行为，扩大回归面，因此不采用。
XPC 或 Utility Process 虽能隔离崩溃，但仍保留独立进程身份和签名边界，不能彻底满足
权限归一目标，因此不采用。

## 5. 架构边界

### 5.1 上层边界

- Renderer、Preload 与共享 STT 契约保持不变；
- `MacSpeechSttService` 继续作为 Main 层唯一业务入口；
- `MacSpeechSttService` 负责权限工作流、错误归一和生命周期协调；
- 原生模块只在 Electron Main 中加载，Preload 和 Renderer 不得直接引用；
- 上层继续消费现有 `partial`、`final` 和结构化错误事件。

### 5.2 原生适配边界

新增 `MacSpeechNativeAdapter`，职责限定为：

- 加载并验证 `.node` 导出；
- 将 TypeScript 输入转换为原生模块参数；
- 将原生事件转换为现有 Main 层 handler；
- 将加载错误和调用错误归一为现有 `AppError`；
- 为单元测试提供可替换的原生运行时接口。

适配器不得持有业务状态、执行权限策略或改变识别文本。

### 5.3 Swift 核心边界

Swift `MacSpeechRuntime` 负责：

- 查询和请求麦克风、语音识别权限；
- 枚举音频输入设备；
- 管理 `AVAudioEngine`、audio tap 和识别请求；
- 管理 `SFSpeechRecognizer` 与 recognition task；
- 产生 partial、final 与结构化错误事件；
- 支持现有 locale、输入设备和静音提交配置；
- 在停止、失败和退出时释放全部资源。

Swift 核心不创建 `NSApplication`、窗口、Dock 项或菜单，也不处理 stdin/stdout
协议和命令行参数。

## 6. 原生接口

Main 层面向以下强类型接口编程：

```ts
interface MacSpeechNativeRuntime {
  getAuthorizationStatus(): Promise<MacSpeechAuthorizationStatus>;
  requestAuthorization(): Promise<MacSpeechAuthorizationStatus>;
  listInputDevices(): Promise<MacSpeechInputDevice[]>;
  start(
    config: MacSpeechNativeConfig,
    handlers: MacSpeechNativeHandlers
  ): Promise<void>;
  updateConfig(config: MacSpeechNativeMutableConfig): void;
  stop(): Promise<void>;
  shutdown(): Promise<void>;
}
```

事件集合保持最小：

- `partial(text)`；
- `final(text)`；
- `error({ code, reason, message })`。

`MacSpeechNativeMutableConfig` 首期只允许更新现有的
`autoCommitSilenceMs`。本迁移不扩大热更新配置范围。

## 7. 数据流与生命周期

1. `MacSpeechSttService.start()` 先通过现有权限工作流确认权限状态；
2. `MacSpeechNativeAdapter` 调用原生运行时 `start()`；
3. Swift 在专属串行队列创建识别请求、audio tap 和 recognition task；
4. 音频实时线程只执行必要的 buffer 投递，不直接进入 JavaScript；
5. Speech 回调通过 N-API ThreadSafeFunction 投递到 Node 主线程；
6. Adapter 将原生事件交给现有 STT handlers；
7. `stop()` 按顺序停止录音、结束请求、取消 task、移除 tap 并释放回调；
8. Electron 退出时调用 `shutdown()`，永久关闭实例并释放 ThreadSafeFunction。

每次成功进入启动流程都生成内部 session generation。来自旧 generation 的迟到回调
必须被丢弃，避免停止或重启后继续输出文本。

原生运行时由 Main 层单例持有，不随 BrowserWindow 创建或销毁。`start()`、`stop()`
和 `shutdown()` 均须幂等，重复调用不得创建第二条音频链路或抛出清理错误。

## 8. 权限模型

`getAuthorizationStatus()` 只查询状态，绝不触发系统权限弹窗。
`requestAuthorization()` 只允许从现有用户主动授权路径调用。

- 麦克风权限使用 `AVCaptureDevice` 查询与请求；
- 语音识别权限使用 `SFSpeechRecognizer` 查询与请求；
- 正式包中的调用发生在主 App 进程和 Bundle 身份中；
- 主 App `Info.plist` 保留 `NSMicrophoneUsageDescription` 与
  `NSSpeechRecognitionUsageDescription`；
- 开发模式允许系统权限列表显示 `Electron`；
- ad-hoc 与 Developer ID 包必须显示产品名“面试舱”。

迁移完成后，不再存在 Helper Bundle ID，也不再通过 `open -n` 或 spawn Helper
探测权限。

## 9. 线程、安全与错误恢复

所有 Swift 可变会话状态必须封闭在一条串行队列。N-API 入口只负责验证参数并将
操作排入该队列，不直接并发修改 `AVAudioEngine`。

ThreadSafeFunction 是唯一允许原生异步线程进入 Node 的通道。释放 JS handlers 后，
Swift 不得继续投递事件。生产日志不得记录原始音频或完整转写文本。

错误处理遵循以下规则：

- 权限拒绝映射为现有 `permission_denied`，并保留细分 `reason`；
- 输入设备不存在、设备失效和 Speech 初始化失败进入现有 `retryable` 路径；
- `start()` 部分失败必须回滚已安装的 tap、request、task 和音频资源；
- `stop()` 在 recognition task 已异常结束时仍须成功完成清理；
- 原生层不自行无限重启，用户重试策略继续由上层控制；
- Swift/Objective-C++ 可恢复错误必须转换为结构化结果，不能跨边界抛出异常。

进程内原生模块无法像 Helper 一样隔离 native crash。因此实现必须通过串行状态机、
清理幂等、迟到事件隔离、压力测试和真实机验证控制风险。

## 10. 构建与双架构

原生模块使用 N-API，降低对具体 Node/V8 ABI 的耦合。Swift 核心和 Objective-C++
桥由统一的原生构建入口生成 `macSpeechNative.node`。

构建要求：

- 复用项目现有 `auto-native` 入口；
- 开发启动、Node 测试、Electron 运行和发布打包使用同一套架构选择规则；
- Node 测试产物与 Electron 运行产物继续存放在隔离目录；
- Apple Silicon 机器编译 `arm64`；
- Intel 机器编译 `x64`；
- 相同命令按当前机器自动选择架构；
- 不交叉编译，不生成 universal binary；
- 比较 `uname -m`、Node `process.arch` 和 Electron 目标架构；
- 检测到 Rosetta 或架构不一致时立即失败并输出可操作提示。

自动化测试验证架构解析和命令选择；arm64 与 x64 的最终运行结果分别由对应真实机器
验证。

## 11. 打包、签名与公证

`.node` 作为主 App 内容打包，不再通过 `extraResources` 嵌入独立 `.app`。
electron-builder 在主 App 签名阶段统一签署原生模块。

发布门禁必须验证：

- `macSpeechNative.node` 存在；
- Mach-O 架构与目标包一致；
- 包内不存在 `SpeechSttHelper.app`；
- 包内不存在旧 Helper Bundle ID；
- 主 App 包含两项用途描述；
- `.node` 与主 App 的 Team ID 一致；
- ad-hoc 包通过 `codesign --verify --deep --strict`；
- Developer ID 包通过签名和公证检查。

## 12. 迁移顺序

迁移严格遵循 TDD，顺序如下：

1. 固化旧实现的权限、设备、事件、静音提交、错误和停止行为契约；
2. 建立原生模块构建骨架和最小加载测试；
3. 实现权限查询与主动授权；
4. 迁移输入设备枚举；
5. 迁移音频采集和 Speech Recognition 事件；
6. 迁移静音提交与运行时配置更新；
7. 完成停止、退出清理、迟到回调隔离和异常回滚；
8. 将 `MacSpeechSttService` 唯一实现切换到原生模块；
9. 完成真实打包产物的行为和权限归属验证；
10. 删除 Helper 的源码、路径、环境变量、构建、签名和测试残留。

旧 Helper 只在迁移过程中作为行为基准。最终代码不得保留双实现、生产 fallback 或
隐藏切换开关。

## 13. 删除范围

最终删除以下内容：

- Helper `Info.plist`、App 入口、AppDelegate 和专用构建脚本；
- Helper stdin/stdout、命令行配置和进程信号代码；
- `build:stt-helper:macos` 及发布流程中的 Helper 构建步骤；
- Helper `extraResources` 资源映射；
- `MAC_SPEECH_STT_BINARY`、`MAC_SPEECH_STT_APP`、
  `MAC_SPEECH_STT_SCRIPT`；
- Helper 可执行文件路径解析；
- spawn/open 权限探测和 Helper 生命周期包装；
- `clean:mac:permission` 中的 Helper Bundle ID；
- 只验证旧 Helper 打包或进程协议的测试。

删除旧测试前，必须确认相同行为已经由 Adapter、原生模块或集成测试覆盖。

## 14. 测试策略

### 14.1 自动化测试

- 原生模块加载成功及非 macOS 平台的明确错误；
- 权限查询不触发授权，主动授权才发起请求；
- 允许、拒绝、受限、未决定权限状态映射；
- 输入设备列表和指定设备；
- start、重复 start、update、stop、重复 stop、shutdown；
- partial/final 事件顺序与旧契约一致；
- stop 后迟到事件被丢弃；
- start 中途失败后释放麦克风、audio tap 和回调；
- 原生错误映射为现有 `AppError`；
- 硬件、Node 和 Electron 架构选择；
- 发布包不存在 Helper 和旧 Bundle ID。

原生框架调用需要可替换边界，普通 Vitest 不依赖真实权限或真实音频设备。真实
Speech/AVFoundation 行为由 macOS 集成测试和人工冒烟验证覆盖。

### 14.2 真实 macOS 验收

- arm64 与 x64 分别使用相同命令完成构建；
- 开发环境完成识别、停止和重新启动；
- ad-hoc 包首次授权时系统显示“面试舱”；
- Developer ID 包的两类权限均归属“面试舱”；
- 主程序隐藏时 Dock 中没有新增程序；
- 主程序退出后麦克风指示立即消失；
- 连续启停、设备切换和长时间识别无重复事件或资源泄漏；
- 签名、公证和安装升级路径通过。

若缺少 Intel 真机证据，只能声明 x64 构建规则通过，不能声明 x64 完整验收完成。

## 15. 完成标准

- 产品代码和发布脚本中不存在 `SpeechSttHelper`、旧 Helper Bundle ID、
  `open -n` 或 Helper spawn 路径；
- macOS STT 只通过主进程加载的原生模块运行；
- 正式包的麦克风与语音识别权限归属“面试舱”；
- 上层 STT API 和 UI 行为无非必要变化；
- 当前架构的原生测试、Vitest、lint、typecheck 与打包门禁通过；
- arm64/x64 的验收状态分别记录，不用构建规则替代真实机运行证据；
- Helper 源码、构建产物、环境变量、签名步骤和专属测试已彻底清除。

