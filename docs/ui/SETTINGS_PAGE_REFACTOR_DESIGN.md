# 设置页重构设计（Settings Page Refactor Design）

## 1. 范围与目标

本文定义设置页的 UI/交互与工程重构方案。
核心目标：

- 降低页面视觉负担与认知负担。
- 让 STT 配置与真实执行链路一致、可理解。
- 默认场景易用，高级能力可按需展开。
- 所有行为变更都能通过严格 TDD 证明。

非目标：

- 不改 provider 协议。
- 不改设置展示与映射之外的业务语义。

## 2. 当前问题

- 单页过长，滚动成本高，上下文切换频繁。
- 卡片密度大且层级不统一，信息难以扫描。
- STT 参数平铺展示，和实际 pipeline 不一致。
- 部分控件传达“并列选择”错觉，但运行时是“有前后依赖+开关门控”。
- 高级参数默认可见，干扰常规用户。

## 3. 信息架构

采用“两栏设置结构”：

- 左侧固定导航：
  - `通用（General）`
  - `音频与 STT（Audio & STT）`
  - `AI Provider`
  - `记忆（Memory）`
  - `账号（Account）`
  - `高级（Advanced）`
- 右侧详情区：
  - 仅渲染当前激活分组。
  - 分组内独立保存/重置语义。

收益：

- 页面定位稳定。
- 每屏只看当前任务相关配置。
- 键盘与可访问性路径更清晰。

## 4. STT 分组设计（Audio & STT）

### 4.1 Basic / Advanced 双层

- Basic（默认可见）：
  - 输入设备
  - 自动提交静音时长
  - 最小字符数
  - 会话模式
  - 紧凑提示/状态
- Advanced（默认折叠）：
  - 完整 STT tuning 与诊断参数

### 4.2 按执行链路分段

在 Advanced 内按固定顺序展示：

1. `Capture（Energy Gate）`
2. `Windowing`
3. `Refine（Silero）`
4. `Commit / Diagnostics`

每段包含：

- 一个主开关。
- 一个状态芯片（`Enabled` / `Disabled`）。
- 一条“延迟 vs 准确率”影响提示。
- 开关关闭后隐藏该段参数。

### 4.3 VAD Engine 语义

- `VAD engine` 不应始终表现为完全并列选择。
- 当 `Silero refine` 关闭时：
  - engine 强制为 `energy`
  - 下拉显示为禁用/只读态
- 当 `Silero refine` 开启时：
  - engine 才允许编辑（高级参数）

此规则必须与运行时 gating 一致，避免误导用户。

### 4.4 预设（Presets）

在 `Audio & STT` 增加可选预设：

- `Balanced`（默认）
- `Noisy Room`
- `Soft Voice`
- `Low Latency`

规则：

- 应用预设时写入明确参数值。
- 用户手动修改后，预设状态变为 `Custom`。
- 同时提供“重置当前分组”和“重置 STT 全部 tuning”。

## 5. 视觉与交互规范

- 仅保留三级层级：页面标题、分组标题、字段标签。
- 数值输入统一双列网格；开关统一整行。
- 统一间距系统：8/12/16。
- 避免深层卡片嵌套。
- 仅在高风险决策处展示简短帮助文案。
- 键盘焦点顺序必须与视觉顺序一致。

## 6. 组件重构方案

目标拆分（renderer）：

- `SettingsPageShell`（左侧导航 + 右侧详情）
- `SettingsNav`
- `SettingsSectionGeneral`
- `SettingsSectionAudioStt`
- `SettingsSectionAiProvider`
- `SettingsSectionMemory`
- `SettingsSectionAccount`
- `SettingsSectionAdvanced`

STT 内部进一步拆分：

- `SttBasicPanel`
- `SttAdvancedPanel`
- `SttStageCapturePanel`
- `SttStageWindowingPanel`
- `SttStageRefinePanel`
- `SttStageCommitDiagnosticsPanel`
- `SttPresetBar`

状态模型：

- 业务状态继续使用现有 settings store 作为单一事实源。
- 新增 UI 层状态：当前激活 tab、Advanced 折叠态。
- 保持现有 IPC/分层边界不变。

## 7. TDD 执行要求（硬性门禁）

每个重构步骤必须执行：

1. 先写失败测试（Red）。
2. 做最小实现让测试通过（Green）。
3. 在全绿基础上重构（Refactor）。

必备测试层次：

- 单元测试：
  - 分组切换与 tab 状态持久化
  - STT 分段开关与字段可见性
  - engine 禁用/只读态
  - 预设应用与 `Custom` 状态迁移
- 集成测试：
  - settings -> `resolveSttListenConfig` 映射正确
  - settings -> preload runtime gating 生效
- 回归测试：
  - auth/provider 等非 STT 设置行为不受影响

验收门槛：

- 目标 vitest 套件全绿。
- `typecheck` 全绿。
- STT start/stop 主链路行为无漂移。

## 8. 分步落地计划

- Step A：壳层与导航拆分（不改业务语义）。
- Step B：STT 改为 pipeline 分段面板。
- Step C：预设条与分组重置语义。
- Step D：视觉精修与可访问性补齐。
- Step E：遗留清理与死代码删除。

每一步都必须可独立发布、可独立回滚。

## 9. 风险与缓解

- 风险：视觉改造误改业务语义。
  - 缓解：先补映射/运行时门控测试，再改 UI。
- 风险：用户迁移期不适应。
  - 缓解：保留核心文案，新增分段提示，默认值不变。
- 风险：文件继续膨胀。
  - 缓解：强制执行第 6 节组件边界与拆分策略。
