# Frontend Subrepo Refactor Plan（Analysis Only）

> 日期：2026-02-19
> 范围：仅 `src/renderer`（前端子仓）
> 原则：只分析/规划，不改代码、不移动/重命名文件；每步可小 PR、可验证、可回滚。

---

## 0) 执行边界

- 仅覆盖前端子仓：`src/renderer`（含 `application / components / screens / facade / store / dev`）。
- 不触碰 `src/main`、`src/preload`、`src/shared` 实现。
- 不做大规模风格迁移；不改变功能语义。
- 每步按“小 PR + 可验证 + 可回滚”组织，避免跨域大包提交。

---

## 1) 任务 1：候选文件清单（拆分优先级）

> 选取信号：文件体量偏大、职责混杂（UI+状态+流程/IO）、重复逻辑、导出/依赖压力、调用链偏深。
> 数量控制：15 个（仅前端子仓生产代码优先，测试/故事文件不纳入主拆分目标）。

| 路径 | 主要问题 | 拆分目标（文件/目录） | 风险 | 工作量 |
|---|---|---|---|---|
| `src/renderer/screens/hooks/settings/core/orchestrator/useSettingScreenState.core.ts` | 单 hook 同时承担 store 聚合、validation wiring、IO effect、view model 拼装 | `orchestrator/{coreOrchestrator.ts,derived.ts,handlers.ts,viewModelBridge.ts}`；hook 仅保留门面 | M | L |
| `src/renderer/screens/hooks/replay/useInterviewReplayState.ts` | 订阅、批量选择、overlay action、pending question 回写耦合 | `replay/{subscription.ts,selectionState.ts,overlayActions.ts,replayStateHook.ts}` | M | L |
| `src/renderer/screens/hooks/settings/validation/useSttValidation.ts` | 平台权限、catalog sync、provider fallback、presentation 与 validate 流程混在一起 | `validation/stt/{permission.ts,catalogSync.ts,validateRunner.ts,presentation.ts,useSttValidation.ts}` | M | M |
| `src/renderer/screens/hooks/settings/validation/useProviderValidation.ts` | provider service 生命周期、catalog sync、来源策略、模型校验耦合 | `validation/provider/{providerService.ts,catalogSync.ts,sourcePolicy.ts,validateRunner.ts,useProviderValidation.ts}` | M | M |
| `src/renderer/screens/replayOverlay/replayOverlayActions.ts` | action 路由、AI 流式状态机、卡片持久化、副作用集中 | `replayOverlay/{actionRouter.ts,actionExecutors.ts,aiStreamFlow.ts,errorPolicy.ts}` | M | M |
| `src/renderer/facade/preload/PreloadInterviewFacade.ts` | STT/Streaming/AI 三个 facade 与 payload/error/event 映射仍在单文件 | `facade/preload/{sttFacade.ts,sttStreamingFacade.ts,aiFacade.ts,composeFacade.ts}` | M | M |
| `src/renderer/screens/pages/main.tsx` | 页面装配仍偏重：状态绑定、通知处理、对话框 wiring、面板组装 | `screens/main/page/{MainScreenContainer.tsx,mainNotifications.ts,mainQuickControls.ts}` | M | M |
| `src/renderer/application/services/coordinator/core/interviewCoordinator.ts` | 协调器公开 API + 运行态依赖绑定 + state reset 流程聚合 | `coordinator/core/{coordinatorApi.ts,coordinatorRuntime.ts,coordinatorReset.ts}` | M | M |
| `src/renderer/application/services/replay/core/facade/InterviewReplayService.ts` | replay 业务门面仍承载查询/写入/AI 协调多责任 | `replay/core/facade/{sessionFacade.ts,cardFacade.ts,aiFacade.ts,viewStateFacade.ts}` | M | M |
| `src/renderer/components/features/settings/SettingsPage/sections/provider/view/SettingsProviderSection.cards.tsx` | 三类 Provider Card 同文件，样式/行为/字段映射交织 | `sections/provider/view/cards/{AiProviderCard.tsx,EmbeddingProviderCard.tsx,SttProviderCard.tsx,cardShared.ts}` | L | M |
| `src/renderer/components/features/settings/SettingsPage/sections/behavior/view/SettingsBehaviorSection.tsx` | 行为项渲染、分支控制、表单解析函数耦合 | `sections/behavior/{view/BehaviorSectionView.tsx,model/behaviorSchema.ts,rules/inputParsers.ts}` | L | M |
| `src/renderer/store/settings/useSettingsStore.ts` | store 状态、动作、默认值、迁移/兼容逻辑在同文件 | `store/settings/{settingsState.ts,settingsActions.ts,settingsDefaults.ts,settingsSelectors.ts}` | M | M |
| `src/renderer/components/StatusBar/StatusBar.tsx` | UI + 状态映射 + 文案策略混杂，导出项偏多 | `StatusBar/{StatusBar.tsx,statusBarViewModel.ts,statusBarMessages.ts}` | L | M |
| `src/renderer/application/services/notification/mappings/shared/notificationMappingCatalog.ts` | 映射目录聚合太重，规则与映射清单耦合 | `notification/mappings/shared/{mappingCatalog.ts,mappingRegistry.ts,mappingRules.ts}` | L | S |
| `src/renderer/components/AuthSessionPanel/model/authSessionUiModel.ts` | UI model 构建集中，字段派生和状态判定混合 | `AuthSessionPanel/model/{sessionViewModel.ts,sessionStateRules.ts,sessionTextMapper.ts}` | L | S |

### 1.2 拆分路线图（小 PR，单组 ≤5 个文件变更点）

> 统一验收门禁（每组都跑）
> `pnpm lint` → `pnpm typecheck` → `CI=1 pnpm test`
> 手测主线：Main（录音/STT/AI）+ Replay（选择/生成/导出）+ Settings（Provider/STT/Auth）

#### PR-A：Settings Validation 与 Core Orchestrator 收口（≤5）

- 步骤
  1. 拆 `useSttValidation.ts` 为 permission/catalog/validate/presentation 子模块。
  2. 拆 `useProviderValidation.ts` 为 service/sourcePolicy/validate/catalog 子模块。
  3. 轻量化 `useSettingScreenState.core.ts`：保留 orchestrator，搬走 derived/handlers。
  4. 保持对 `useSettingScreenState.ts` 与 `SettingsPage` 出参契约不变。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Provider 校验、STT 权限状态、source 切换、错误文案保持一致。
- 回滚
  - 回退 PR-A 提交并恢复原单文件入口；删除新增子模块文件。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 7ab122f
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

#### PR-B：Replay Hook 与 Overlay Action 解耦（≤5）

- 步骤
  1. 拆 `useInterviewReplayState.ts`：subscription/selection/overlay action 三段。
  2. 拆 `replayOverlayActions.ts`：router/executor/aiStreamFlow/errorPolicy。
  3. 对齐 `runReplayOverlayAction` 与 hook 侧调用，保持行为一致。
  4. 补齐 replay 关键路径类型导出。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：会话切换、批量删除、AI 生成/取消、卡片更新一致。
- 回滚
  - 回退 PR-B；恢复原 action 与 hook 文件；删除新增子模块。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 2ebe037
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

#### PR-C：Main 页面装配轻量化（≤5）

- 步骤
  1. 将 `screens/pages/main.tsx` 拆为 container + wiring helpers。
  2. 抽通知处理与 quickControls 事件拼装到独立 helper。
  3. 将 modal wiring 与 panel wiring 保持独立模块。
  4. 确保 UI props 与 callback 契约不变。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：主页面切换、通知按钮、弹窗、侧栏折叠一致。
- 回滚
  - 回退 PR-C，恢复 `main.tsx` 原 wiring 结构。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: e5c74da
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

#### PR-D：Facade/Coordinator/Replay Service 边界再清晰化（≤5）

- 步骤
  1. 拆 `PreloadInterviewFacade.ts`（stt/streaming/ai + compose）。
  2. 拆 `interviewCoordinator.ts`（api/runtime/reset）。
  3. 拆 `InterviewReplayService.ts`（session/card/ai facade）。
  4. 统一入口文件仅做聚合导出。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：STT 启停、AI 请求、Replay CRUD 流程保持一致。
- 回滚
  - 分层回滚：先 replay service，再 coordinator，最后 preload facade。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 1d060ce
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

#### PR-E：Settings 与 UI Model 收尾拆分（≤5）

- 步骤
  1. 拆 `SettingsProviderSection.cards.tsx` 为独立卡片组件 + shared card model。
  2. 拆 `SettingsBehaviorSection.tsx` 为 view/schema/parser。
  3. 拆 `StatusBar.tsx` 与 `authSessionUiModel.ts` 的状态派生逻辑。
  4. 清理重复 mapper，确保命名统一。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Settings 交互、Status 展示、Auth 面板显示一致。
- 回滚
  - 回退 PR-E；恢复原 cards/behavior/status/auth model 文件。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 当前 PR 提交（HEAD）
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

---

## 2) 任务 2：杂乱目录清单（整理与命名计划）

### 2.1 杂乱目录清单

| 目录 | 现状问题 | 建议目标结构（2–3 层） | 迁移批次 | 风险 |
|---|---|---|---|---|
| `src/renderer/screens/hooks/settings` | `core` 与 `validation` 已分层但职责仍跨目录流动，入口与子模块边界不清 | `hooks/settings/{core,validation}/{orchestrator,selectors,mappers,io}` + 单入口 | 1 | M |
| `src/renderer/screens/hooks/sttValidation` 与 `src/renderer/screens/hooks/providerValidation` | 与 `hooks/settings/validation/*` 职责重叠，命名来源不统一 | 合并到 `hooks/settings/validation/{stt,provider,shared}` | 1 | M |
| `src/renderer/components/features/settings/SettingsPage/sections` | `view/model/rules` 已有，但 provider/behavior 内部组件分散 | `sections/{provider,behavior,common}/{view,model,rules}`；卡片聚合到 `view/cards` | 1 | L |
| `src/renderer/screens/replayOverlay` | action/parser/dispatcher/utils 混放，AI stream 与 error policy 不独立 | `replayOverlay/{actions,stream,errors,viewModel}` | 1 | M |
| `src/renderer/application/services/replay` | `core/crud/commands/queries/ai` 已分域，但跨域入口散落 | `replay/{core,crud,commands,queries,ai}`；每层只保留单一入口 `index.ts` | 2 | M |
| `src/renderer/screens/main` | `bindings/page/model/layout` 边界较近，部分 page wiring 残留 | `main/{page,bindings,layout,model,text}`；page 仅容器 | 2 | L |
| `src/renderer/facade/preload` | 存在空壳 `facades/`，calls/mappers/payloads 与主 facade 的边界可更清晰 | `preload/{facades,calls,mappers,payloads}`，或移除空目录并明确入口聚合策略 | 2 | L |
| `src/renderer/application/services/coordinator` | `core/effects/handlers/state` 已具备但导出边界还可收口 | `coordinator/{core,handlers,state,effects}` + `coordinator/index.ts` | 3 | M |
| `src/renderer/components/AuthSessionPanel` | `components/model/settings/text` 多层并行，入口约定不统一 | `AuthSessionPanel/{view,model,settings,text}` 或保留现状但统一入口 | 3 | L |
| `src/renderer/dev/smoke` | `pages/fixtures/shared/adapters` 已成形，仍有测试资产散放风险 | `dev/smoke/{pages,fixtures,shared,adapters}` + 目录职责说明 | 3 | L |

### 2.2 简短命名规范（≤8）

1. 组件文件用 `PascalCase.tsx`，Hook 用 `useX.ts`，类型文件用 `*.types.ts`。
2. 每个 feature 子目录优先三分：`view/model/rules`，避免 `utils/helpers/misc` 泛目录。
3. 语义后缀固定：`*Facade`、`*Bridge`、`*Mapper`、`*Policy`、`*Runner`。
4. `index.ts` 仅聚合同目录导出，不跨两层转发。
5. `shared` 只放跨子域复用；业务私有逻辑留在对应 feature/screen 下。
6. 文案集中在 `text/` 或 `*Text.ts`，避免 JSX 内拼接业务字符串。
7. 同一域只保留一个主入口（如 `useSettingScreenState.ts`），其余为内部模块。
8. 空目录（如临时兼容目录）需在单个 PR 内“补内容或删除”，避免长期空壳。

### 2.3 执行记录（2026-02-19）

- 批次 1（settings hooks + replayOverlay 分层）
  - ✅ 已完成：`hooks/settings/validation` 合流 + `replayOverlay/{actions,stream,errors,viewModel}` 落位，旧路径保留兼容导出。
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- 批次 2（replay/main/preload 入口收口）
  - ✅ 已完成：`replay` 各层 index 入口补齐，`screens/main` 与 `facade/preload` 聚合入口补齐并落 `facades/` 显式边界。
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- 批次 3（coordinator/auth/smoke 边界与职责）
  - ✅ 已完成：`coordinator`、`AuthSessionPanel` 统一导出入口补齐，`dev/smoke` 增加目录职责说明与 pages 入口。
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- 后续收口（兼容 re-export 层清理）
  - ✅ 已完成：移除 `settings/replay/preload/validation` 的兼容导出层，调用方全部切换到真实子模块路径。
  - commits: `d1c89d7`、`59a5ff2`
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

---

## 3) 跨仓项（登记，不在本计划执行）

- 若前端 facade 收口导致 IPC 接口变化，需要 `src/preload` / `src/shared` 同步类型（本计划不执行）。
- 若错误码归一策略变化影响主进程日志与上报，需要 `src/main` 协同验证（本计划不执行）。
- 若 smoke 计划扩展到主进程注入行为，需要 `main/preload` 提供额外 mock 能力（本计划不执行）。

---

## 4) 执行节奏建议（最小风险）

1. 先处理 settings validation/core（PR-A）。
2. 再处理 replay + overlay + main（PR-B、PR-C）。
3. 最后处理 facade/coordinator/replay service 与 UI 收尾（PR-D、PR-E）。

> 约束：每个 PR 聚焦单子域、≤5 个文件变更点、可独立回滚。
