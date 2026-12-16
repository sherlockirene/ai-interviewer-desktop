# STT 采集区重构方案（Pending 上方一体化）

## 文档关系（先后）

1. 本文档是 STT 改造的交互起点（入口重排、单入口发送）。
2. 后续数据与算法演进见：
   - `STT_ONLINE_VAD_CLOUD_TRACK_PLAN.md`
   - `STT_ONLINE_SILERO_ASYNC_REFINEMENT_PLAN.md`
3. 当前统一实施基线见：
   - `STT_LAYERED_BUFFER_TUNING_PLAN.md`

## 1. 背景与问题

当前 `sentence_window_commit` 模式下：

- STT 采集控制与窗口可视化位于右上角 `QuickControls`。
- 用户常见路径变成“右上角发送一次（commit）+ pending 再发送一次（AI 请求）”。
- 音量条与 60s 窗口不在 pending 上下文内，认知割裂，操作成本高。

已确认代码位置：

- 右上角入口：`src/renderer/features/stt/ui/quickControls/QuickControlsView.tsx`
- commit 行为绑定：`src/renderer/features/interview/container/page/mainQuickControls.ts`
- pending 区域：`src/renderer/features/interview/ui/PendingQuestionPanel.tsx`

## 2. 目标

1. 点击 `STT Start` 后，在 pending question 上方显示 STT 采集区（替代右上角发送入口）。
2. 左侧为竖直音量条 + 麦克风图标。
3. 中间为横向 60s 数据可视区，先支持“直观波形带”；VAD 有效段高亮可后置。
4. 右侧为 `清空 / 试听 / 发送(失败后重试)` 按钮组。
5. 用户单次操作可完成“发送到 AI”，消除双发送链路。

## 3. 非目标（本轮不做）

- 不改后端 STT 控制面协议。
- 不修改 STT provider 抽象层协议（仅扩展可选 UI telemetry 时再评估）。
- 不引入新的全局悬浮窗。

## 4. 现状能力约束

renderer 当前可用 STT 级别数据：

- `level`（实时音量，0~1）
- `bufferedSeconds`（窗口累计秒数）

来源：`window.App.stt.onLevel` -> `mainState.effects.ts`

因此：

- “波形带”可用 level 历史实现（可立即落地）。
- “仅显示 VAD 有效数据”目前缺少 speech-mask 级别输入，需在 preload 补 telemetry。
- “试听”当前无统一导出窗口音频的 renderer API，需新增只读接口。

## 5. 设计总览

## 5.1 交互重排

- `QuickControls`：
  - 保留：输入设备、透明度、置顶、`STT Start/Stop`。
  - 移除（或在 sentence 模式隐藏）：`Send`、音量条、窗口进度条。
- `PendingQuestionPanel`：
  - 新增 `SttCapturePanel`（显示在编辑器上方，且在 listening 或有可发送缓存时可见）。
  - `发送`按钮执行一键链路：`STT_WINDOW_COMMIT -> AI_REQUEST_ANSWER`。

## 5.2 布局结构

`SttCapturePanel` 三区：

1. 左区：Mic 图标 + 竖直音量柱（实时电平）。
2. 中区：60s 波形带（level ring buffer 渲染，非简单进度条）。
3. 右区：按钮组
   - 清空：`CLEAR_STT_TRANSCRIPT`
   - 试听：Phase 2 接通
   - 发送：触发 commit + AI request；失败态显示“重试”

## 5.3 状态机补充

新增 UI 层状态（挂在 pending/capture 视图模型）：

- `idle`
- `capturing`
- `commit_in_flight`
- `commit_failed_retryable`
- `ready_to_send`

关键切换：

- `capturing -> commit_in_flight`：点击发送
- `commit_in_flight -> ready_to_send`：commit 成功，待触发 AI
- `commit_in_flight -> commit_failed_retryable`：commit 失败
- `commit_failed_retryable -> commit_in_flight`：点击重试

## 6. 分阶段实施计划（TDD）

## Phase 1：UI 重排 + 单次发送闭环（先做）

### 先写红测

1. `QuickControls` 在 sentence 模式不展示 Send 与窗口条。
2. `PendingQuestionPanel` 渲染 `SttCapturePanel`。
3. 点击 `SttCapturePanel` 的发送，触发：
   - `STT_WINDOW_COMMIT`
   - 成功后 `AI_REQUEST_ANSWER`（使用 pending 草稿或最新合并文本）
4. commit 失败时按钮文案从“发送”切到“重试”。

### 再做最小实现

- 新组件：`src/renderer/features/interview/ui/pendingQuestionPanel/SttCapturePanel.tsx`
- 将 quick-controls 里的 STT 窗口可视化迁入 pending 上方。
- 接入主屏 action bridge，避免双入口语义冲突。

### 本阶段验收

- 用户只需一次“发送”即可拿到答案。
- 右上角不再承载 STT commit 核心操作。

## Phase 2：试听能力（接口补齐）

### 先写红测

1. `试听`按钮在无缓存音频时禁用。
2. 有缓存时可调用 `window.App.stt.previewWindowAudio`（拟新增）。
3. 预览失败时通知可恢复（`retryable`）。

### 再做最小实现

- preload 增加只读窗口音频导出/播放接口（不暴露长期存储）。
- renderer 只持有短生命周期 blob/url。

## Phase 3：VAD 有效段可视化（后置）

### 先写红测

1. 当 telemetry 含 VAD mask，波形带高亮有效段。
2. 无 VAD mask 时自动回退普通 level 波形，不影响发送流程。

### 再做最小实现

- preload `onLevel` 扩展可选字段（示例：`speechActive` / `speechBins`）。
- renderer 波形渲染层增加双轨视图（底层能量、上层有效语音）。

## 7. 测试清单（文件级）

1. `src/renderer/features/stt/ui/quickControls/__test__/QuickControls.test.tsx`
   - sentence 模式下不显示 commit/send UI。
2. `src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.behavior.test.tsx`
   - 新采集条显示、按钮行为、失败重试文案。
3. `src/renderer/features/interview/ui/interviewOverlay/__test__/InterviewOverlay.behavior.test.ts`
   - 从 STT Start 到 pending 采集条渲染链路。
4. `src/renderer/application/__test__/InterviewApplicationService.ai.test.ts`
   - commit + AI request 顺序断言（无双发送）。
5. Storybook：
   - `capturing / ready_to_send / commit_failed_retryable / disabled_preview`

## 8. 风险与缓解

1. 风险：将 STT commit 入口从 quick-controls 迁出后，老快捷路径丢失。
   - 缓解：Phase 1 保留快捷键触发，UI 仅改入口位置。
2. 风险：pending 文本来源与 commit 结果同步顺序出现竞态。
   - 缓解：发送链路串行化，commit 完成后再触发 AI 请求。
3. 风险：试听引入音频资源泄漏。
   - 缓解：统一 URL revoke 与组件卸载清理。

## 9. 验收标准

1. STT Start 后，用户在 pending 上方可看到采集条（不再依赖右上角发送）。
2. 单次点击发送可直接进入答题链路。
3. 失败场景可见“重试”且可恢复。
4. free/pro/max 或 provider 切换不影响采集条交互。
5. lint/typecheck/targeted tests/storybook 全部通过。
