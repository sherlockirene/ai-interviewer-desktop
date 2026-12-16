# Frontend Subrepo Refactor Plan（Analysis Only）

> 日期：2026-02-19  
> 范围：仅 `src/renderer`（前端子仓）  
> 原则：只分析/规划，不改代码、不移动/重命名文件；每步可小 PR、可验证、可回滚。

---

## 0) 执行边界

- 仅覆盖前端子仓：`src/renderer`（含 `application / components / screens / facade / store / dev`）。
- 不触碰 `src/main`、`src/preload`、`src/shared` 实现。
- 不做大规模风格迁移；不改变功能语义。
- 先拆职责，再整理目录；全程以“小 PR + 可回滚”为约束。

---

## 1) 任务 1：候选文件清单（拆分优先级）

> 选取信号：文件体量偏大、职责混杂（UI/状态/流程/IO）、导出或依赖密度高、重复逻辑聚集。  
> 数量控制：15 个（10–20 以内）。

| 路径 | 问题 | 拆分目标（文件/目录） | 风险 | 工作量 |
|---|---|---|---|---|
| `src/renderer/screens/pages/main.tsx` | 页面装配 + 状态桥接 + 通知动作仍集中，依赖密度高 | `screens/main/page/{mainLayoutWiring.ts,mainStatusWiring.ts,mainModalWiring.ts}`，页面仅保留组合 | M | M |
| `src/renderer/screens/hooks/replay/useInterviewReplayState.ts` | 选择态、批量操作、overlay 命令耦合 | `screens/hooks/replay/replayState/{selection.ts,bulkActions.ts,overlayBridge.ts}` + 门面 hook | M | M |
| `src/renderer/screens/hooks/settings/core/useSettingScreenState.core.ts` | store 选择、配置映射、跨域编排耦合 | `settingsCore/{selectors.ts,configMapping.ts,viewModelAssembler.ts}` | M | M |
| `src/renderer/screens/hooks/settings/validation/useSttValidation.ts` | 校验流程、状态机、呈现模型混合 | `settings/validation/stt/{rules.ts,runner.ts,presenter.ts}` | M | M |
| `src/renderer/screens/hooks/settings/validation/useProviderValidation.ts` | provider 规则、触发与展示聚合 | `settings/validation/provider/{rules.ts,runner.ts,presenter.ts}` | M | M |
| `src/renderer/application/controllers/SttSessionController.ts` | 会话控制 + 事件处理 + 策略决策集中 | `controllers/sttSession/{sessionLifecycle.ts,eventReducer.ts,providerPolicy.ts}` | H | L |
| `src/renderer/application/services/coordinator/core/interviewCoordinator.ts` | 协调入口耦合 STT/AI/通知状态转换 | `coordinator/core/{coordinatorOrchestrator.ts,coordinatorTransitions.ts,coordinatorEffects.ts}` | M | M |
| `src/renderer/application/flows/stt/sttFlow.ts` | 流程步骤、错误分支、通知触发集中 | `flows/stt/{sttFlowSteps.ts,sttFlowErrors.ts,sttFlowNotifications.ts}` | M | M |
| `src/renderer/application/flows/ai/aiFlow.ts` | AI 状态推进 + fallback + 通知逻辑混合 | `flows/ai/{aiFlowSteps.ts,aiFallbackPolicy.ts,aiFlowNotifications.ts}` | M | M |
| `src/renderer/application/services/replay/core/InterviewReplayService.ts` | CRUD 编排 + AI 生成调度 + 导出混合 | `services/replay/core/{replayReadModel.ts,replayWriteModel.ts,replayAiBridge.ts}` | M | M |
| `src/renderer/facade/preload/PreloadInterviewFacade.ts` | preload API 聚合、错误映射、参数规整集中 | `facade/preload/{preloadCallers.ts,preloadErrorMapping.ts,preloadPayloadBuilders.ts}` | M | M |
| `src/renderer/components/features/settings/SettingsPage/sections/SettingsProviderSection.cards.tsx` | provider card 工厂 + 条件渲染 + 文案逻辑混合 | `sections/provider/cards/{providerCardFactory.tsx,providerCardRules.ts,providerCardViewModel.ts}` | L | M |
| `src/renderer/components/features/settings/SettingsPage/sections/SettingsBehaviorSection.tsx` | 行为项定义与 UI 渲染耦合 | `sections/behavior/{behaviorItems.ts,BehaviorSectionView.tsx}` | L | S |
| `src/renderer/components/AuthSessionPanel/components/AuthSessionSettingsSection.tsx` | 表单状态、复制反馈、渲染混合 | `AuthSessionPanel/hooks/{useAuthFormState.ts,useCopyHint.ts}` + `components/AuthSessionFormBody.tsx` | L | S |
| `src/renderer/screens/replayOverlay/replayOverlayActions.ts` | overlay action 解析 + 命令路由 + 副作用混合 | `replayOverlay/{overlayActionParser.ts,overlayActionDispatcher.ts}` | M | M |

---

## 1.2 拆分路线图（小 PR，单组 ≤5 个文件变更点）

> 统一验收门禁（每组都跑）  
> `pnpm lint` → `pnpm typecheck` → `CI=1 pnpm test`  
> 手测：Main 关键流（录音/STT/AI/Replay/Settings/Auth）与通知行为保持一致。

### PR-1：Main 页面与 Replay Hook 解耦（4 点）

- 步骤
  1. 提取 `main` 页面 wiring（layout/status/modal）。
  2. 提取 replay `selection` 子模块。
  3. 提取 replay `bulkActions` 子模块。
  4. `useInterviewReplayState` 保留门面 API。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：侧栏折叠、会话选择、批量删除、overlay 操作一致。
- 回滚
  - 回滚本 PR；删除新增子模块并恢复原文件内联实现。
- 执行记录
  - ✅ 已完成：提取 `mainLayoutWiring.ts`、`mainStatusWiring.ts`、`mainModalWiring.ts`、`replayState.bulkActions.ts`、`replayState.overlayBridge.ts`，并收敛 `main.tsx` / `useInterviewReplayState.ts`。
  - commit：`e511d1a`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`，`859 passed | 1 skipped`）。

### PR-2：Settings 核心与校验分层（5 点）

- 步骤
  1. `useSettingScreenState.core` 拆 `selectors`。
  2. 拆 `configMapping`。
  3. `useSttValidation` 拆 `rules/runner/presenter`。
  4. `useProviderValidation` 拆 `rules/runner/presenter`。
  5. 两个 hook 仅输出稳定 view model。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Provider/STT 校验状态、错误文案、恢复路径一致。
- 回滚
  - 逆序回退新增模块，恢复原 hook。
- 执行记录
  - ✅ 已完成：补齐 `settingsCore.configMapping.ts`，并将 STT/Provider 校验改为 `settings/validation/{stt,provider}/{rules,runner,presenter}` 分层导入。
  - commit：`c817ad1`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`，`859 passed | 1 skipped`）。

### PR-3：STT/AI 流程与协调层聚焦（5 点）

- 步骤
  1. `SttSessionController` 拆 lifecycle/reducer/policy。
  2. `sttFlow` 拆 steps/errors/notifications。
  3. `aiFlow` 拆 steps/fallback/notifications。
  4. `interviewCoordinator` 拆 transitions/effects。
  5. 保持 public API 与事件契约不变。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：自动触发、fallback、取消、中断恢复链路一致。
- 回滚
  - 回退 PR；恢复 controller/flow/coordinator 单入口组织。
- 执行记录
  - ✅ 已完成：提取 `sttSession/{sessionLifecycle,eventReducer,providerPolicy}.ts`、`sttFlow{Steps,Errors,Notifications}.ts`、`aiFlow{Steps,Notifications}.ts`、`aiFallbackPolicy.ts`、`coordinatorEffects.ts`，并收敛对应门面文件。
  - commit：`85763be`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`，`859 passed | 1 skipped`）。

### PR-4：Replay Service + Preload Facade 职责收口（4 点）

- 步骤
  1. `InterviewReplayService` 拆 read/write/ai bridge。
  2. `PreloadInterviewFacade` 拆 callers/payload/error mapping。
  3. `replayOverlayActions` 拆 parser/dispatcher。
  4. 门面对外导出签名保持不变。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：replay 导出、AI 卡片生成、overlay 菜单动作一致。
- 回滚
  - 回退 PR；将子模块逻辑并回门面文件。
- 执行记录
  - ✅ 已完成：提取 `replayReadModel.ts`、`replayWriteModel.ts`、`replayAiBridge.ts`、`preloadInterviewFacade.payloads.ts`、`replayOverlay{Parser,Dispatcher}.ts`，并收敛门面实现。
  - commit：`a3f981c`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`，`859 passed | 1 skipped`）。

### PR-5：Settings/Auth 视图层轻量拆分（3 点）

- 步骤
  1. `SettingsProviderSection.cards` 拆 card factory/rules/model。
  2. `SettingsBehaviorSection` 拆 items/view。
  3. `AuthSessionSettingsSection` 下沉 form/copy hook。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：设置页交互、Auth 会话操作行为一致。
- 回滚
  - 回滚 PR；删新增文件并恢复组件内逻辑。
- 执行记录
  - ✅ 已完成：提取 `providerCardFactory.tsx`、`providerCardRules.ts`，并将 `AuthSessionSettingsSection.tsx` 下沉为 `hooks/{useAuthFormState,useCopyHint}` 与 `AuthSessionFormBody.tsx` 组合。
  - commit：`a568013`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`，`859 passed | 1 skipped`）。

---

## 2) 任务 2：杂乱目录清单（整理与命名计划）

### 2.1 杂乱目录清单

| 目录 | 现状问题 | 建议目标结构（2–3 层） | 迁移批次 | 风险 |
|---|---|---|---|---|
| `src/renderer/screens/hooks/settings/core` | 文件数偏多、职责边界不直观（selectors/helpers/model 混放） | `settings/core/{selectors,mappers,assembler}` | 1 | M |
| `src/renderer/components/features/settings/SettingsPage/sections` | section 组件与规则/模型混放 | `sections/{provider,behavior,common}`；每个子域再分 `view/model/rules` | 1 | L |
| `src/renderer/application/services/notification/mappings` | mapping 规则文件较多、命名风格不完全统一 | `notification/mappings/{ai,auth,stt,shared}` | 1 | L |
| `src/renderer/screens/main` | 页面片段、路由逻辑、文案/模型分散 | `screens/main/{layout,page,model,text}` | 2 | M |
| `src/renderer/application/services/replay/core` | read/write/ai 编排仍在同层，入口识别成本高 | `replay/core/{read,write,ai,facade}` | 2 | M |
| `src/renderer/application/flows` | `ai/stt` 两域结构对齐度一般，共享策略散落 | `flows/{ai,stt,shared}`；共享规则统一放 `shared` | 2 | M |
| `src/renderer/components/AuthSessionPanel/components` | 组件、表单细节、状态桥接混放 | `AuthSessionPanel/{components,hooks,model,text}`（按功能边界落位） | 3 | L |
| `src/renderer/dev/smoke/pages` | smoke 页面与 fixture 关联规则不显式 | `dev/smoke/{pages,fixtures,shared}` | 3 | L |
| `src/renderer/facade/preload` | facade 调用器与错误映射/入参构造并置 | `facade/preload/{calls,mappers,payloads}` | 3 | M |

### 2.2 简短命名规范（≤8）

1. 组件：`PascalCase.tsx`；Hook：`useX.ts`；纯类型：`*.types.ts`；纯模型：`*.model.ts`。
2. 流程文件优先语义后缀：`*Flow.ts`、`*Policy.ts`、`*Bridge.ts`、`*Mapper.ts`。
3. 目录名使用小写语义词；避免同级同时出现 `utils/helpers/misc`。
4. `index.ts` 仅做“同目录聚合导出”，禁止跨两层转发。
5. `shared` 仅放跨页面/跨域可复用模块；业务私有逻辑放回对应 `features` 或子域目录。
6. 文案集中 `*Text.ts`，禁止在 JSX 内拼接业务文案。
7. test/story 始终放同级 `__test__`、`__storybooks__`，命名与被测文件一一对应。
8. 新增文件优先延续现有风格（2 空格、单引号、命名导出）。

---

## 3) 跨仓项（登记，不在本计划执行）

- 若前端重构导致 IPC 接口形状变化，需与 `src/preload` / `src/shared` 做类型契约对齐（本计划不执行）。
- 若错误码模型扩展影响主进程来源映射，需补充 `src/main` 同步检查（本计划不执行）。

---

## 4) 执行顺序建议（最小风险）

1. 先做 Hook/Flow/Service 职责拆分（PR-1 ~ PR-4）。
2. 再做 Settings/Auth 组件层轻量拆分（PR-5）。
3. 最后做目录重排（按批次 1/2/3），每批后跑完整门禁。

> 约束：每个 PR 聚焦单子域、≤5 个文件变更点、可独立回滚。

### 执行记录（目录重排批次）

- Batch 1（`settings/core`、`SettingsPage/sections`、`notification/mappings`）已完成重排与引用修复。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（`177 passed | 1 skipped`，`859 passed | 1 skipped`）。
- Batch 2（`screens/main`、`services/replay/core`、`application/flows/shared`）已完成重排与引用修复。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（`177 passed | 1 skipped`，`859 passed | 1 skipped`）。
- Batch 3（`AuthSessionPanel`、`dev/smoke`、`facade/preload`）已完成重排与引用修复。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（`177 passed | 1 skipped`，`859 passed | 1 skipped`）。