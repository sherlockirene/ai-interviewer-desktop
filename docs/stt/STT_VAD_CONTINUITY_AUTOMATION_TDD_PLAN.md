# STT VAD 连续性与自动化体验优化方案（TDD 强制执行）

## 0. 文档定位

本方案在以下前提下推进：

1. 采集入口保持 `STT Start` 后全自动连续捕获。
2. 不引入按住说话（push-to-talk）交互。
3. 不引入“麦克风校准向导”作为依赖前提（面试官环境不可预知）。
4. 继续沿用当前链路：`energy -> cloud pending -> silero refine -> stable -> send`。

本文件是当前阶段“VAD 体验优化”实施规范；历史设计见 `README.md` 中的演进链路。

---

## 1. 目标与问题定义

## 1.1 主要问题

1. 一句话前后被切断（气口、尾词、句首被截断）。
2. 通话噪声环境动态变化时，固定阈值容易误判。
3. 用户期望更自动化，不希望增加手动步骤。

## 1.2 本期目标

1. 连续性优先：显著降低“句内断裂”。
2. 自动化优先：不增加额外按钮和操作负担。
3. 稳定性优先：Silero 异常不阻断主链路，保持可发送。

---

## 2. 方案概览（仅做自动化增强）

## 2.1 在线判活改造（energy 层）

1. 引入 `preRollMs`：语音段起点回补前置音频（建议默认 `200ms`）。
2. 引入 `hangoverMs` 参数化：替代固定值（建议默认 `240ms`）。
3. 引入 `mergeGapMs`：短静音间隙自动并段（建议默认 `220ms`）。
4. 引入自适应门限：
   - 维护 rolling noise floor；
   - 使用 enter/exit 双阈值迟滞，替代固定 `speechActive` 单阈值。

## 2.2 refine 与发送协同

1. 保留现有 `pending -> stable` 异步 refine 流程。
2. 发送前增加短暂稳定等待窗 `sendRefineWaitMs`（建议默认 `450ms`，上限 `800ms`）：
   - 若尾部 pending 正在 refine，则等待一次；
   - 超时后仍发送，不阻断流程。

## 2.3 非目标（本期不做）

1. 不新增按住说话模式。
2. 不新增校准向导 UI。
3. 不改 provider 协议与计费语义。

---

## 3. 配置项扩展（建议）

在 `sttTuningConfig` 新增：

1. `preRollMs`（80~400，默认 200）
2. `hangoverMs`（120~600，默认 240）
3. `mergeGapMs`（80~500，默认 220）
4. `sendRefineWaitMs`（0~800，默认 450）
5. `adaptiveGateEnabled`（boolean，默认 true）

说明：

1. 现有 `minSpeechMs/rightEdgeProtectionSec/refineSliceSec/fallbackIntervalSec` 保留。
2. 所有新配置必须具备 default + clamp + persistence + settings UI。

---

## 4. TDD 测试设计（先写测试，必须先红）

## 4.1 在线状态机与分段测试

文件建议：

- `src/preload/stt/runtime/online/__test__/sttOnlineVadStateMachine.test.ts`

新增用例：

1. `preRollMs` 生效：起点向前回补但不越界。
2. `hangoverMs` 可配置：120/240/400ms 下尾词不断裂。
3. `mergeGapMs` 生效：短静音后自动并段，长静音保持分段。
4. 自适应门限开启时，噪声抬升不导致连续误触发。
5. 配置热更新触发状态重置且不污染后续段。

## 4.2 捕获链路测试（chunk -> timeline -> cloud）

文件建议：

- `src/preload/stt/orchestration/batch/__test__/capture/sttBatchCaptureChunkHandler.test.ts`

新增用例：

1. 分段输出附带 pre-roll 区间时，cloud 写入范围正确。
2. 自适应门限开关切换后，`speechActive` 判定路径正确。
3. 在 `tencent-asr` 自动捕获模式下不依赖任何手动操作。

## 4.3 refine 与发送协同测试

文件建议：

- `src/preload/stt/orchestration/batch/__test__/actions/sttBatchCommitPreviewActions.test.ts`
- `src/preload/stt/orchestration/batch/__test__/controller/sttBatchController.previewCommit.test.ts`

新增用例：

1. 尾部 pending 且 refine 进行中时，`sendRefineWaitMs` 内等待一次 patch。
2. 超过 `sendRefineWaitMs` 后自动发送（不阻断）。
3. 等待逻辑不改变 reserve/authorize/report/settle 顺序。

## 4.4 配置模型与设置页测试

文件建议：

- `src/shared/stt/__test__/sttTuningConfig.test.ts`（若不存在则新增）
- `src/renderer/features/settings/ui/SettingsPage/sections/behavior/ui/__test__/SettingsBehaviorSection.sttTuning.test.tsx`
- `src/renderer/store/settings/__test__/sttTuningConfigStore.test.ts`

新增用例：

1. 新增字段默认值与边界 clamp 正确。
2. 设置页修改后 store 持久化正确。
3. Reset tuning 可恢复新增字段默认值。

---

## 5. 实施步骤（严格 Red -> Green -> Refactor）

## Step A：配置模型扩展（先红）

1. 先新增 `sttTuningConfig` 字段测试（默认值、边界、持久化）。
2. 确认测试失败（red）。
3. 实现 schema/defaults/store 同步使其变绿（green）。

## Step B：在线状态机连续性增强（先红）

1. 先补 `preRollMs/hangoverMs/mergeGapMs` 行为测试。
2. 确认红测。
3. 最小实现状态机与分段逻辑，跑绿。

## Step C：在线自适应门限（先红）

1. 先补噪声漂移与迟滞阈值测试。
2. 确认红测。
3. 最小实现 rolling noise floor + hysteresis 判定，跑绿。

## Step D：发送前短等待窗（先红）

1. 先补 commit/preview action 与 controller 行为测试。
2. 确认红测。
3. 最小实现等待窗并跑绿，确保控制面顺序不变。

## Step E：回归与验收

1. 跑 STT 相关 targeted tests、typecheck、lint。
2. 追加手工验证记录（断句场景、尾词场景、高噪场景）。
3. 更新验收日志文档。

验收日志：

- `STT_VAD_CONTINUITY_AUTOMATION_VALIDATION_LOG.md`

---

## 6. 验收标准

1. 句内断裂率显著下降（重点场景：尾词、连读、短停顿）。
2. 在噪声波动场景下误触发不明显上升。
3. `STT Start` 后全自动流程保持不变，无新增用户操作步骤。
4. Silero 异常/超时时仍可发送，且日志可诊断。
5. 所有改动均有先红后绿测试证据。

---

## 7. 风险与回滚

1. 风险：参数过大导致拖尾与误并段。  
   缓解：严格边界 + 默认值保守 + settings 可回退。

2. 风险：自适应门限过敏导致抖动。  
   缓解：启用迟滞 + 最小更新步长 + 观测日志。

3. 回滚：  
   可通过 `adaptiveGateEnabled=false` 与默认参数重置回到现有保守路径。
