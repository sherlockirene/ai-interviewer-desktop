# macOS Speech 原生模块迁移实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 将 macOS Speech/AVFoundation 能力迁入 Electron Main 加载的原生模块，统一主程序权限与签名身份，并彻底删除 `SpeechSttHelper.app`。

**架构：** 保留 Swift 识别核心，新增极薄 Objective-C++ N-API 桥与 TypeScript Adapter。`MacSpeechSttService` 仍是唯一 Main 层入口；同一命令按当前原生硬件自动构建 arm64 或 x64，不交叉编译。

**技术栈：** Swift、Speech.framework、AVFoundation、CoreAudio、Objective-C++、Node-API/node-addon-api、node-gyp、Electron 34、TypeScript、Vitest、electron-builder、pnpm。

---

## 约束与文件结构

- 严格 TDD；node-gyp 使用 Python 3.11；不修改 Main/Preload/Renderer 边界。
- 不保留 Helper fallback、环境开关或双实现；不顺带修改 VAD、计费、UI和其他 Provider。
- 新增 `src/main/stt/native/macos-addon/`，其中 `binding.gyp` 负责编译 `.node`，`src/MacSpeechAddon.mm` 负责 N-API，`swift/` 按模型、权限、设备、运行时、导出边界拆分。
- 新增 `src/main/stt/macSpeech/nativeTypes.ts`、`nativeLoader.ts`、`nativeAdapter.ts`，分别负责类型、加载和 Main 事件适配。
- 新增 `scripts/macSpeechNativeBuildConfig.ts` 和 `scripts/verify-mac-speech-native-package.ts`，分别负责架构规则和发布门禁。
- 最终删除 `src/main/stt/native/macos/`、`authProbe.ts`、`bridgeRuntime.ts`、`macSpeechBridgeUtils.ts`、`macSpeechHelperPaths.ts`、Helper release resource 及其专属测试。

### 任务 1：固化 Main 原生运行时契约

**文件：**
- 创建：`src/main/stt/macSpeech/nativeTypes.ts`
- 创建：`src/main/stt/macSpeech/nativeAdapter.ts`
- 测试：`src/main/stt/macSpeech/__test__/nativeAdapter.test.ts`
- 修改：`src/main/stt/macSpeech/types.ts`

- [ ] **步骤 1：编写失败测试**

```ts
it('drops callbacks from a stopped generation', async () => {
  const binding = createFakeBinding();
  const handlers = createHandlers();
  const adapter = new MacSpeechNativeAdapter(binding, handlers);
  await adapter.start({ language: 'zh-CN', autoCommitSilenceMs: 1200 });
  const stale = binding.lastHandlers;
  await adapter.stop();
  stale.onFinal('late');
  expect(handlers.onFinal).not.toHaveBeenCalled();
});
```

同时覆盖 partial/final/error 转发、重复 start、重复 stop 和 shutdown 幂等。

- [ ] **步骤 2：运行红灯**

运行：`pnpm vitest --run src/main/stt/macSpeech/__test__/nativeAdapter.test.ts`

预期：FAIL，`nativeAdapter` 不存在。

- [ ] **步骤 3：实现最少契约**

```ts
export interface MacSpeechNativeBinding {
  getAuthorizationStatus(): Promise<MacosSttAuthorizationStatus>;
  requestAuthorization(): Promise<MacosSttAuthorizationStatus>;
  listInputDevices(): Promise<SttInputDevice[]>;
  start(config: MacSpeechNativeConfig, handlers: MacSpeechNativeHandlers): Promise<void>;
  updateConfig(config: { autoCommitSilenceMs: number }): void;
  stop(): Promise<void>;
  shutdown(): Promise<void>;
}
```

Adapter 持有 `running`、`shutdownRequested` 和递增 generation；回调先校验 generation。

- [ ] **步骤 4：运行绿灯并提交**

```bash
pnpm vitest --run src/main/stt/macSpeech/__test__/nativeAdapter.test.ts
git add src/main/stt/macSpeech
git commit -m "feat(macos-stt): 建立原生运行时适配契约"
```

### 任务 2：建立双架构构建规则与最小 N-API 模块

**文件：**
- 创建：`scripts/macSpeechNativeBuildConfig.ts`
- 测试：`scripts/__test__/macSpeechNativeBuildConfig.test.ts`
- 创建：`src/main/stt/native/macos-addon/{package.json,binding.gyp}`
- 创建：`src/main/stt/native/macos-addon/src/MacSpeechAddon.mm`
- 创建：`src/main/stt/native/macos-addon/swift/{MacSpeechModels.swift,MacSpeechExports.swift}`
- 创建：`src/main/stt/native/macos-addon/scripts/build-swift-core.sh`
- 修改：`package.json`、`pnpm-lock.yaml`

- [ ] **步骤 1：编写架构失败测试**

```ts
it.each([
  ['arm64', 'arm64', false, 'arm64'],
  ['x86_64', 'x64', false, 'x64'],
])('selects host architecture', (hardware, node, translated, expected) => {
  expect(resolveMacSpeechBuildArch({ hardware, node, translated })).toBe(expected);
});
it('rejects Rosetta', () => {
  expect(() => resolveMacSpeechBuildArch({
    hardware: 'arm64', node: 'x64', translated: true,
  })).toThrow(/Rosetta/);
});
```

- [ ] **步骤 2：运行红灯**

运行：`pnpm vitest --run scripts/__test__/macSpeechNativeBuildConfig.test.ts`

预期：FAIL，架构解析器不存在。

- [ ] **步骤 3：实现规则和最小模块**

仅允许 arm64/arm64 与 x86_64/x64；其他组合明确失败。`binding.gyp` 使用
`target_arch` 编译 Swift 静态库并链接 Speech、AVFoundation、CoreAudio。
`MacSpeechAddon.mm` 暂只导出 `nativeApiVersion: '1'`。

- [ ] **步骤 4：构建并验证加载**

```bash
pnpm add -D node-addon-api
PYTHON=python3.11 pnpm exec node-gyp rebuild --directory src/main/stt/native/macos-addon
node -e "const m=require('./src/main/stt/native/macos-addon/build/Release/macSpeechNative.node'); if(m.nativeApiVersion!=='1') process.exit(1)"
```

预期：当前硬件架构产物可加载。

- [ ] **步骤 5：提交**

```bash
git add package.json pnpm-lock.yaml scripts/macSpeechNativeBuildConfig.ts \
  scripts/__test__/macSpeechNativeBuildConfig.test.ts src/main/stt/native/macos-addon
git commit -m "build(macos-stt): 建立双架构原生模块骨架"
```

### 任务 3：接入统一原生缓存与 Loader

**文件：**
- 创建：`src/main/stt/macSpeech/nativeLoader.ts`
- 测试：`src/main/stt/macSpeech/__test__/nativeLoader.test.ts`
- 修改：`scripts/auto-native.mjs`
- 修改：`scripts/__test__/autoNativeModule.test.ts`
- 修改：`electron.vite.config.ts`、`package.json`

- [ ] **步骤 1：编写失败测试**

验证非 darwin 返回 `provider_not_configured`；Node/Electron 分别解析
`native-build/<runtime>/mac-speech/macSpeechNative.node`；缺文件、版本不为 `1`、七个导出不完整均明确失败；缓存元数据含 runtime/version/platform/arch。

- [ ] **步骤 2：运行红灯**

```bash
pnpm vitest --run src/main/stt/macSpeech/__test__/nativeLoader.test.ts \
  scripts/__test__/autoNativeModule.test.ts
```

预期：FAIL，Loader 和缓存逻辑不存在。

- [ ] **步骤 3：实现 Loader 与 auto-native 扩展**

Loader 注入 `existsSync`/`require` 便于测试。保留 better-sqlite3 行为，并新增：

```text
native-build/node/mac-speech/macSpeechNative.node
native-build/electron/mac-speech/macSpeechNative.node
```

Vite Main 保留运行时 require，不向 Preload/Renderer 暴露 `.node`。

- [ ] **步骤 4：验证两种运行时并提交**

```bash
PYTHON=python3.11 pnpm run auto-native-node
PYTHON=python3.11 pnpm run auto-native-electron
file native-build/node/mac-speech/macSpeechNative.node
file native-build/electron/mac-speech/macSpeechNative.node
pnpm vitest --run src/main/stt/macSpeech/__test__/nativeLoader.test.ts \
  scripts/__test__/autoNativeModule.test.ts
git add scripts/auto-native.mjs scripts/__test__/autoNativeModule.test.ts \
  src/main/stt/macSpeech electron.vite.config.ts package.json
git commit -m "build(macos-stt): 接入统一原生模块缓存"
```

预期：两个 Mach-O 文件架构均等于当前原生硬件。

### 任务 4：迁移权限查询与主动授权

**文件：**
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechAuthorization.swift`
- 修改：`MacSpeechExports.swift`、`MacSpeechAddon.mm`
- 修改：`src/main/stt/macSpeech/permissionWorkflow.ts`
- 测试：`src/main/stt/__test__/permissionWorkflow.test.ts`

- [ ] **步骤 1：编写失败测试**

```ts
it('does not request permission during detection', async () => {
  const binding = createFakeBinding({ speech: 'not_determined' });
  await getAuthorizationStatus(binding);
  expect(binding.requestAuthorization).not.toHaveBeenCalled();
});
it('requests only from explicit authorization flow', async () => {
  const binding = createFakeBinding({ speech: 'not_determined' });
  await requestAuthorization(binding);
  expect(binding.requestAuthorization).toHaveBeenCalledTimes(1);
});
```

- [ ] **步骤 2：运行红灯**

运行：`pnpm vitest --run src/main/stt/__test__/permissionWorkflow.test.ts`

预期：FAIL，仍启动 Helper。

- [ ] **步骤 3：实现 Swift 权限服务与 Promise 导出**

`status()` 只读 AVCaptureDevice/SFSpeechRecognizer 状态；`request()` 只请求
notDetermined 项，并在完成后返回同一状态结构。删除 Helper 身份比较、220ms 重试、
Intel 特判和 Helper 启动，保留 AuthorizationCenter 的系统设置恢复动作。

- [ ] **步骤 4：回归并提交**

```bash
pnpm vitest --run src/main/stt/__test__/permissionWorkflow.test.ts \
  src/main/permissions/__test__/AuthorizationCenter.providerSpeech.test.ts
git add src/main/stt/native/macos-addon src/main/stt/macSpeech/permissionWorkflow.ts \
  src/main/stt/__test__/permissionWorkflow.test.ts
git commit -m "feat(macos-stt): 迁移主程序语音权限流程"
```

### 任务 5：迁移输入设备枚举

**文件：**
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechDevices.swift`
- 修改：`MacSpeechExports.swift`、`MacSpeechAddon.mm`
- 修改：`src/main/stt/listMacAudioInputDevices.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 测试：`src/main/stt/__test__/listMacAudioInputDevices.test.ts`

- [ ] **步骤 1：编写失败测试**

```ts
it('returns devices from the shared native runtime', async () => {
  const binding = createFakeBinding();
  binding.listInputDevices.mockResolvedValue([
    { deviceId: 'builtin', label: 'MacBook Microphone' },
  ]);
  await expect(listMacAudioInputDevices(binding)).resolves.toEqual([
    { deviceId: 'builtin', label: 'MacBook Microphone' },
  ]);
});
```

断言不再调用 `execFile` 或 `system_profiler`。

- [ ] **步骤 2：运行红灯**

运行：`pnpm vitest --run src/main/stt/__test__/listMacAudioInputDevices.test.ts`

预期：FAIL，仍依赖 Helper/system_profiler。

- [ ] **步骤 3：迁移 CoreAudio 代码并接入共享 binding**

迁移 UID、名称、输入通道判断、路由选择；N-API 返回 `{deviceId,label}[]`。
设备 IPC 与 service 必须共用同一 binding 实例。

- [ ] **步骤 4：验证并提交**

```bash
pnpm vitest --run src/main/stt/__test__/listMacAudioInputDevices.test.ts
git add src/main/stt/native/macos-addon src/main/stt/listMacAudioInputDevices.ts \
  src/main/stt/registerMacSpeechSttIpc.ts src/main/stt/__test__/listMacAudioInputDevices.test.ts
git commit -m "feat(macos-stt): 迁移原生输入设备枚举"
```

### 任务 6：迁移 Speech 会话和生命周期

**文件：**
- 创建：`src/main/stt/native/macos-addon/swift/MacSpeechRuntime.swift`
- 测试：`src/main/stt/native/macos-addon/__test__/MacSpeechRuntimeTests.swift`
- 修改：`MacSpeechModels.swift`、`MacSpeechExports.swift`、`MacSpeechAddon.mm`
- 修改：`src/main/stt/macSpeech/__test__/nativeAdapter.test.ts`
- 修改：`package.json`

- [ ] **步骤 1：编写 Swift 状态机失败测试**

```swift
func testStopIsIdempotentAndInvalidatesGeneration() async throws {
  let harness = RuntimeHarness()
  try await harness.runtime.start(config: .testDefault, sink: harness.sink)
  await harness.runtime.stop()
  await harness.runtime.stop()
  harness.emitLateFinal("late")
  XCTAssertEqual(harness.sink.finals, [])
  XCTAssertEqual(harness.audio.removeTapCount, 1)
}
```

再覆盖 partial 后静音 final、native final 取消 timer、stop flush、重复 start、start
失败清理。

- [ ] **步骤 2：运行红灯**

运行：`pnpm run test:mac-speech-native`

预期：FAIL，Runtime 与可注入音频/识别边界不存在。

- [ ] **步骤 3：迁移最少 Runtime**

从 `SpeechBridge.swift` 迁移 recognizer、request、audioEngine、单声道选择、增量 final、
错误映射。全部状态在专属串行队列；使用 DispatchSourceTimer；事件通过 sink；generation
在 Swift 和 Adapter 两层校验；清理顺序为 timer -> engine/tap -> request -> task -> sink。

- [ ] **步骤 4：实现 ThreadSafeFunction 桥并验证**

```bash
pnpm run test:mac-speech-native
pnpm vitest --run src/main/stt/macSpeech/__test__/nativeAdapter.test.ts
PYTHON=python3.11 pnpm run auto-native-electron
```

预期：测试通过，原生模块可被 Electron 加载。

- [ ] **步骤 5：提交**

```bash
git add src/main/stt/native/macos-addon src/main/stt/macSpeech/__test__ package.json
git commit -m "feat(macos-stt): 迁移进程内语音识别会话"
```

### 任务 7：切换 MacSpeechSttService 唯一路径

**文件：**
- 修改：`src/main/stt/MacSpeechSttService.ts`
- 修改：`src/main/stt/macSpeech/types.ts`
- 修改：`src/main/stt/registerMacSpeechSttIpc.ts`
- 测试：`src/main/stt/__test__/MacSpeechSttService.test.ts`

- [ ] **步骤 1：将 FakeChild 测试改为 fake binding 测试**

验证权限预检后一次 native start、事件/错误转发、重复 start/stop/shutdown、update 只传
`autoCommitSilenceMs`。

- [ ] **步骤 2：运行红灯**

运行：`pnpm vitest --run src/main/stt/__test__/MacSpeechSttService.test.ts`

预期：FAIL，service 仍实例化子进程 Runtime。

- [ ] **步骤 3：注入并使用 Adapter**

测试可注入 binding，生产由 Loader 创建。权限、设备、start/update/stop/shutdown
全部使用同一 Adapter；删除 `skipSpeechAuthCheckForStreaming` 和探测状态。

- [ ] **步骤 4：回归并提交**

```bash
pnpm vitest --run src/main/stt/__test__ \
  src/main/permissions/__test__/AuthorizationCenter.providerSpeech.test.ts \
  src/preload/stt/api/__test__/sttIpcBridge.macos-contract.test.ts
git add src/main/stt/MacSpeechSttService.ts src/main/stt/macSpeech/types.ts \
  src/main/stt/registerMacSpeechSttIpc.ts src/main/stt/__test__
git commit -m "refactor(macos-stt): 切换主进程原生实现"
```

### 任务 8：彻底删除 Helper 和旧协议

**文件：**
- 删除：`src/main/stt/native/macos/`
- 删除：`src/main/stt/macSpeech/{authProbe.ts,bridgeRuntime.ts}`
- 删除：`src/main/stt/{macSpeechBridgeUtils.ts,macSpeechHelperPaths.ts}`
- 删除：`src/lib/electron-app/release/utils/macSpeechHelperBundle.ts` 及测试
- 重命名测试：`scripts/__test__/package-mac-stt-helper.test.ts` -> `package-mac-speech-native.test.ts`
- 修改：`package.json`、`electron-builder.ts`

- [ ] **步骤 1：先改发布契约测试并运行红灯**

断言发布命令包含 `auto-native-electron` 且不含 Helper build；builder 不导入 Helper
resource；scripts 不含 `MAC_SPEECH_STT_*`；源码不含旧 Bundle ID。

运行：`pnpm vitest --run scripts/__test__/package-mac-speech-native.test.ts`

预期：FAIL，Helper 仍存在。

- [ ] **步骤 2：删除列出的全部旧文件和配置**

同步移除 `predev:stt`、`build:stt-helper:macos`、Helper 环境变量、发布串联步骤、
`extraResources` 和旧权限清理 Bundle ID，不留下空兼容文件。

- [ ] **步骤 3：残留扫描、回归和提交**

```bash
if rg -n 'SpeechSttHelper|speech-stt-helper|MAC_SPEECH_STT_|open -n' \
  src scripts package.json electron-builder.ts; then exit 1; fi
pnpm vitest --run scripts/__test__/package-mac-speech-native.test.ts \
  scripts/__test__/autoNativeModule.test.ts src/main/stt/__test__ \
  src/main/stt/macSpeech/__test__
git add -A src/main/stt src/lib/electron-app/release scripts package.json electron-builder.ts
git commit -m "refactor(macos-stt): 彻底移除语音辅助程序"
```

### 任务 9：增加发布包和签名门禁

**文件：**
- 创建：`scripts/verify-mac-speech-native-package.ts`
- 测试：`scripts/__test__/verify-mac-speech-native-package.test.ts`
- 修改：`scripts/packageMacAdhoc.ts`、`electron-builder.ts`、`package.json`
- 修改：`docs/product/release-macos.md`

- [ ] **步骤 1：编写门禁失败测试**

```ts
it('rejects a package containing the legacy helper', async () => {
  const appPath = await createPackageFixture({ legacyHelper: true });
  await expect(verifyMacSpeechNativePackage(appPath)).rejects.toThrow(
    /SpeechSttHelper/
  );
});
```

再覆盖缺 `.node`、架构不一致、缺用途描述、Team ID 不一致和成功夹具。

- [ ] **步骤 2：运行红灯**

运行：`pnpm vitest --run scripts/__test__/verify-mac-speech-native-package.test.ts`

预期：FAIL，门禁不存在。

- [ ] **步骤 3：实现并接入门禁**

以参数数组调用 `file`、`codesign`、`spctl`；测试注入 fake executor。ad-hoc 重签后
执行；Developer ID builder 后执行。文档记录 Rosetta 拒绝、开发版 Electron 身份、
正式包“面试舱”身份和双架构独立验收。

- [ ] **步骤 4：验证并提交**

```bash
pnpm vitest --run scripts/__test__/verify-mac-speech-native-package.test.ts \
  scripts/__test__/package-mac-speech-native.test.ts
git add scripts electron-builder.ts package.json docs/product/release-macos.md
git commit -m "build(macos-stt): 增加原生模块发布门禁"
```

### 任务 10：完整验证和真实机记录

**文件：**
- 创建：`docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md`

- [ ] **步骤 1：运行自动验证**

```bash
pnpm lint
pnpm typecheck
pnpm run test:mac-speech-native
pnpm vitest --run src/main/stt/__test__ src/main/stt/macSpeech/__test__ \
  src/main/permissions/__test__/AuthorizationCenter.providerSpeech.test.ts \
  src/preload/stt/api/__test__/sttIpcBridge.macos-contract.test.ts \
  scripts/__test__/autoNativeModule.test.ts \
  scripts/__test__/macSpeechNativeBuildConfig.test.ts \
  scripts/__test__/package-mac-speech-native.test.ts \
  scripts/__test__/verify-mac-speech-native-package.test.ts
```

预期：全部退出码为 0。

- [ ] **步骤 2：当前硬件开发与 ad-hoc 验收**

```bash
PYTHON=python3.11 pnpm run auto-native-electron
pnpm compile:app
pnpm package:prod:mac:adhoc
```

验证：查询不弹授权；用户动作才授权；start/partial/final/stop 正常；无额外 Dock 图标；
退出立即释放麦克风；ad-hoc 权限主体为“面试舱”；包内无 Helper。

- [ ] **步骤 3：Developer ID 与双架构证据**

有证书时运行 `pnpm package:prod:mac:developerid`。日志分别记录 `uname -m`、Node/
Electron 架构、`.node` 的 `file` 输出、权限主体、签名、公证和命令结果。无 Intel 真机
时必须写“x64 构建规则已覆盖，真实机验收未执行”。

- [ ] **步骤 4：最终扫描并提交验证日志**

```bash
if rg -n 'SpeechSttHelper|speech-stt-helper|MAC_SPEECH_STT_|open -n' \
  src scripts package.json electron-builder.ts; then exit 1; fi
git diff --check
git add docs/stt/MACOS_SPEECH_NATIVE_MIGRATION_VALIDATION_LOG.md
git commit -m "test(macos-stt): 记录原生迁移验收证据"
```

## 最终完成检查

- [ ] 正式包权限主体为“面试舱”，开发版允许为 Electron；
- [ ] arm64/x64 使用同一命令按本机自动构建，Rosetta 明确失败；
- [ ] 无 Helper、Dock 子图标、子进程和重复启动弹窗；
- [ ] Main/Preload/Renderer 边界未改变；
- [ ] start/stop/shutdown、异常清理和迟到事件通过测试；
- [ ] 当前可用架构的真实机、ad-hoc 与签名验收有证据；
- [ ] lint、typecheck、相关测试和发布门禁通过；
- [ ] 工作区没有无关修改。
