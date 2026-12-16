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

> 选取信号：文件体量偏大、职责混杂（UI+状态+流程/IO）、重复逻辑聚集、跨域依赖耦合、调用链深。  
> 数量控制：15 个（仅前端子仓生产代码优先）。

| 路径 | 问题 | 拆分目标（文件/目录） | 风险 | 工作量 |
|---|---|---|---|---|
| `src/renderer/screens/hooks/settings/core/assembler/useSettingScreenState.core.ts` | 核心编排过重，store 选择+校验 wiring+view model 组装耦合 | `settings/core/assembler/{coreOrchestrator.ts,ioWiring.ts,viewModelBridge.ts}`，hook 仅门面 | M | L |
| `src/renderer/components/features/settings/SettingsPage/sections/provider/SettingsProviderSection.cards.tsx` | Provider 卡片渲染分支多，模型/样式/动作交织 | `sections/provider/cards/{AiProviderCard.tsx,EmbeddingProviderCard.tsx,SttProviderCard.tsx,cardViewModel.ts}` | L | M |
| `src/renderer/screens/hooks/replay/useInterviewReplayState.ts` | 订阅状态、批量选择、overlay action、副作用混在单 hook | `screens/hooks/replay/{replaySubscription.ts,replayCommands.ts,replaySelectionState.ts}` + 门面 | M | M |
| `src/renderer/screens/replayOverlay/replayOverlayActions.ts` | action 分发、创建卡片、AI 流式回写、副作用处理集中 | `replayOverlay/{actionDispatcher.ts,actionExecutors.ts,streamHandlers.ts,errorMapper.ts}` | M | M |
| `src/renderer/screens/hooks/settings/validation/useSttValidation.ts` | provider catalog、权限、校验流程、展示映射耦合 | `validation/stt/{catalogSync.ts,permissionBridge.ts,validateFlow.ts,presentationState.ts}` | M | M |
| `src/renderer/screens/hooks/settings/validation/useProviderValidation.ts` | provider 状态管理、校验 runner、源能力策略混合 | `validation/provider/{validateFlow.ts,sourcePolicy.ts,presentationState.ts}` | M | M |
| `src/renderer/facade/preload/PreloadInterviewFacade.ts` | facade API 聚合，STT/AI/streaming 桥接与错误映射集中 | `facade/preload/facades/{PreloadSttFacade.ts,PreloadAiFacade.ts,PreloadSttStreamingFacade.ts}` + 入口聚合 | M | M |
| `src/renderer/screens/pages/main.tsx` | 页面装配项仍多（状态接线、handlers 组合、UI 结构） | `screens/main/page/{mainPageActions.ts,mainPageBindings.ts,mainPageViewModel.ts}` | M | M |
| `src/renderer/application/services/coordinator/core/interviewCoordinator.ts` | 生命周期推进、事件路由、effect 执行责任边界仍宽 | `coordinator/core/{eventRouter.ts,stateTransition.ts,effectRunner.ts}` | M | M |
| `src/renderer/application/services/replay/core/facade/InterviewReplayService.ts` | 门面服务仍承载较多操作入口与状态驱动 | `replay/core/facade/{replaySessionFacade.ts,replayCardFacade.ts,replayAiFacade.ts}` | M | M |
| `src/renderer/application/controllers/SttSessionController.ts` | 状态更新、事件派发、provider 决策仍集中 | `controllers/sttSession/{stateMachine.ts,eventGateway.ts,providerDecision.ts}` | M | M |
| `src/renderer/components/features/settings/SettingsPage/sections/behavior/SettingsBehaviorSection.tsx` | 行为配置项定义与渲染细节耦合、条件分支偏多 | `sections/behavior/{BehaviorSectionView.tsx,behaviorFieldSchema.ts,behaviorHandlers.ts}` | L | M |
| `src/renderer/components/AuthSessionPanel/components/AuthSessionPanel.tsx` | 视图结构 + 状态派生 + 控制逻辑混合 | `AuthSessionPanel/components/{AuthSessionPanelView.tsx,AuthSessionPanelContainer.tsx}` | L | S |
| `src/renderer/components/AuthSessionPanel/components/AuthSessionSettingsSection.tsx` | 卡片框架、表单流程、文案/状态派生集中 | `AuthSessionPanel/settings/{SettingsHeader.tsx,SettingsSummary.tsx,SettingsActions.tsx}` | L | M |
| `src/renderer/application/services/settings/SettingsApplicationService.ts` | 配置 IO、校验入口、状态聚合职责边界偏宽 | `services/settings/{SettingsValidationService.ts,SettingsProviderService.ts,SettingsStoreBridge.ts}` | M | M |

---

## 1.2 拆分路线图（小 PR，单组 ≤5 个文件变更点）

> 统一验收门禁（每组都跑）  
> `pnpm lint` → `pnpm typecheck` → `CI=1 pnpm test`  
> 手测主线：Main（录音/STT/AI）+ Replay（选择/生成/导出）+ Settings（Provider/STT/Auth）

### PR-A：Settings 校验与核心编排收口（5 点）

- 步骤
  1. `useSettingScreenState.core` 拆 orchestrator/io/viewModel bridge。
  2. `useSttValidation` 拆 catalog/permission/validate/presentation。
  3. `useProviderValidation` 拆 validate/sourcePolicy/presentation。
  4. 保持对 `SettingsPage` 的输出契约不变。
  5. 补齐类型导出路径，避免兼容层回流。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Provider 切换、STT 校验、错误文案、source 切换一致。
- 回滚
  - 按模块逆序回退新增文件并恢复原 hook 单文件实现。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: ba914cb
  - lint: 通过（biome lint 全绿）
  - typecheck: 通过（tsc --noEmit 无错误）
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

### PR-B：Replay 状态与 Overlay action 解耦（4 点）

- 步骤
  1. `useInterviewReplayState` 拆订阅、命令、选择状态。
  2. `replayOverlayActions` 拆 dispatch/executor/stream handler。
  3. `InterviewReplayService` 门面切分 session/card/ai 子入口。
  4. 保持 overlay 与 replay runtime 对外行为一致。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：会话切换、批量删除、生成答案、取消生成、导出一致。
- 回滚
  - 回退本 PR，恢复旧入口文件；删除新增子模块。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 1db0c4e
  - lint: 通过（biome lint 全绿）
  - typecheck: 通过（tsc --noEmit 无错误）
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

### PR-C：Main 页接线层轻量化（4 点）

- 步骤
  1. `screens/pages/main.tsx` 抽离 page bindings/actions/viewModel。
  2. 将 UI 渲染层保持纯展示，逻辑仅在 wiring 层。
  3. 统一通知/模态/侧栏行为入口。
  4. 保留现有 props 与 callback 契约。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：主页面切换、模态弹层、通知操作、侧栏折叠一致。
- 回滚
  - 回退 PR 并恢复页面原 wiring 方式。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 675553f
  - lint: 通过（biome lint 全绿）
  - typecheck: 通过（tsc --noEmit 无错误）
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

### PR-D：Facade/Controller/Coordinator 三层边界强化（5 点）

- 步骤
  1. `PreloadInterviewFacade` 拆 STT/AI/Streaming facade 子模块。
  2. `SttSessionController` 拆 stateMachine/eventGateway/providerDecision。
  3. `interviewCoordinator` 拆 eventRouter/transition/effectRunner。
  4. `SettingsApplicationService` 拆 validation/provider/store bridge。
  5. 对齐日志点与错误边界，不改行为语义。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：STT 启停、AI 自动触发、失败回退、设置保存一致。
- 回滚
  - 先回退 coordinator/controller，再回退 facade/service，确保依赖顺序正确。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 98f027a
  - lint: 通过（biome lint 全绿）
  - typecheck: 通过（tsc --noEmit 无错误）
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

### PR-E：Settings/Auth 视图组件拆细（4 点）

- 步骤
  1. `SettingsProviderSection.cards` 拆多 provider 卡片组件。
  2. `SettingsBehaviorSection` 拆 schema + handlers + view。
  3. `AuthSessionPanel` / `AuthSessionSettingsSection` 拆 container 与 view。
  4. 统一 text/model 依赖注入方式。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Settings 各区块交互、Auth 登录/刷新/退出一致。
- 回滚
  - 回退各组件拆分提交，恢复原始组合。

- 执行记录（2026-02-19）
  - ✅ 已完成
  - commit: 待本 PR 提交后回填
  - lint: 通过（biome lint 全绿）
  - typecheck: 通过（tsc --noEmit 无错误）
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

---

## 2) 任务 2：杂乱目录清单（整理与命名计划）

### 2.1 杂乱目录清单

| 目录 | 现状问题 | 建议目标结构（2–3 层） | 迁移批次 | 风险 |
|---|---|---|---|---|
| `src/renderer/screens/hooks/settings/core` | assembler/mappers/selectors 分层后仍有职责交叉 | `settings/core/{orchestrator,selectors,mappers,io}` | 1 | M |
| `src/renderer/screens/hooks/settings/validation` | stt/provider 与旧 validation 子域交错 | `settings/validation/{stt,provider,shared}` | 1 | M |
| `src/renderer/components/features/settings/SettingsPage/sections` | provider/behavior/common 边界可见但 view/model/rules 混置 | `sections/{provider,behavior,common}/{view,model,rules}` | 1 | L |
| `src/renderer/application/services/replay/core` | read/write/ai/facade 已拆，调用入口分布仍散 | `replay/core/{facade,read,write,ai}/index.ts` | 2 | M |
| `src/renderer/application/services/replay/crud` | read/write/mapper/stateSync 关系不直观 | `replay/crud/{read,write,shared}` | 2 | M |
| `src/renderer/screens/main` | page/layout/model/text 已拆，bindings 仍散在 page | `screens/main/{page,layout,model,text,bindings}` | 2 | M |
| `src/renderer/facade/preload` | calls/mappers/payloads 形成后缺 facades 聚合层 | `facade/preload/{facades,calls,mappers,payloads}` | 2 | M |
| `src/renderer/application/services/coordinator` | core/handlers/state 三层边界可继续显式化 | `coordinator/{core,handlers,state,effects}` | 3 | M |
| `src/renderer/dev/smoke` | pages/fixtures/shared 已有骨架，资产与适配器未分层 | `dev/smoke/{pages,fixtures,shared,adapters}` | 3 | L |

### 2.1 执行记录（2026-02-19）

- Batch 1（`settings/core`、`settings/validation`、`SettingsPage/sections`）
  - ✅ 已完成（目录已对齐 `orchestrator/selectors/mappers/io`、`stt/provider/shared`、`{provider,behavior,common}/{view,model,rules}`）
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- Batch 2（`replay/core`、`replay/crud`、`screens/main`、`facade/preload`）
  - ✅ 已完成（`replay/crud` 对齐 `read/write/shared`；`mainPage*` 归入 `screens/main/bindings`；补齐 `core/*/index.ts` 与 `facades/index.ts`）
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- Batch 3（`coordinator`、`dev/smoke`）
  - ✅ 已完成（新增 `coordinator/effects`；补齐 `dev/smoke/adapters`）
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- 兼容 re-export 清理（Batch 1）
  - ✅ 已完成（移除 settings validation 与 replayOverlay 的旧转发入口；调用方改为直连新路径）
  - commit: 79af17d
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- 兼容 re-export 清理（Batch 2）
  - ✅ 已完成（移除 `mainPageBindings`、provider cards 桥接、coordinator 桥接、preload facades 桥接；调用方改直连新路径）
  - commit: 249fc82
  - lint: 通过
  - typecheck: 通过
  - test: 通过（177 passed | 1 skipped；859 passed | 1 skipped）

- 兼容 re-export 清理（Batch 3）
  - ✅ 已完成（全局检索确认无剩余兼容 re-export 旧路径引用；仅保留同目录 `index.ts` 聚合导出）
  - commit: 85ae255

### 2.2 简短命名规范（≤8）

1. 组件文件使用 `PascalCase.tsx`；Hook 使用 `useX.ts`；纯类型使用 `*.types.ts`。
2. 同一功能目录优先 `view/model/rules` 三分，不混放 `helpers/utils/misc`。
3. 层级语义后缀固定：`*Facade`、`*Bridge`、`*Mapper`、`*Policy`、`*Runner`。
4. `index.ts` 仅做同目录聚合导出，不跨两层转发。
5. `shared` 只放跨子域复用；业务私有逻辑放回对应 feature/screen 下。
6. 文案集中在 `*Text.ts` 或 `text/`，避免 JSX 内拼接业务文案。
7. 测试与故事文件分别放 `__test__`、`__storybooks__`，命名与源文件一一对应。
8. 新增命名与仓库当前风格保持一致（2 空格、单引号、命名导出）。

---

## 3) 跨仓项（登记，不在本计划执行）

- 若前端 facade 接口收口引起 IPC 契约变化，需要 `src/preload` / `src/shared` 同步类型对齐（本计划不执行）。
- 若错误码映射来源调整影响主进程日志与错误归一化，需要 `src/main` 协同验证（本计划不执行）。
- 若 smoke 工具链依赖主进程注入能力扩展，需要主/预加载层提供新 mock 接口（本计划不执行）。

---

## 4) 执行顺序建议（最小风险）

1. 先清理 settings 相关核心 hook 与 validation 边界（PR-A）。
2. 再处理 replay + overlay + main 页面接线（PR-B、PR-C）。
3. 最后处理 facade/controller/coordinator 与 auth/settings 视图层细化（PR-D、PR-E）。

> 约束：每个 PR 聚焦单子域、≤5 个文件变更点、可独立回滚。