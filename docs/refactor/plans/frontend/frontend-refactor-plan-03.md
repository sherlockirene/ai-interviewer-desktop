# Frontend Structure Refactor Plan（Renderer Only）

> 日期：2026-02-19  
> 范围：仅 `src/renderer` 前端子仓  
> 约束：仅分析/规划；不改功能语义；每步可小 PR、可验证、可回滚。

---

## 0) 执行边界

- 仅规划 `src/renderer` 下：`components`、`screens`、`application`、`facade`、`store`、`dev`。
- 不触碰 `src/main` / `src/preload` / `src/shared` 的代码实现。
- 不包含风格大迁移（仅结构与职责整理）。
- 本文是可执行计划，不直接执行改造。

---

## 1) 任务一：值得拆分的文件与拆分计划

### 1.1 候选文件清单（15）

| 路径 | 问题 | 拆分目标（文件/目录） | 风险 | 工作量 |
|---|---|---|---|---|
| `src/renderer/screens/main.tsx` | 页面入口仍承载流程编排+通知动作+弹层装配 | `screens/main/page/` 下拆 `mainNotificationHandlers.ts`、`mainModalRouting.ts`、`mainActionBridge.ts`，`main.tsx` 保留视图拼装 | M | M |
| `src/renderer/screens/hooks/settings/useSettingScreenState.core.ts` | 单 Hook 聚合过多 store 字段与跨域协同 | 拆 `settingsCore.storeSelectors.ts`、`settingsCore.validationWiring.ts`、`settingsCore.viewModel.ts` | M | M |
| `src/renderer/screens/hooks/settings/useSttValidation.ts` | 校验流程、目录同步、权限门控耦合 | 拆 `sttValidation/catalogSync.ts`、`sttValidation/validatorRunner.ts`、`sttValidation/presentation.ts` | M | M |
| `src/renderer/screens/hooks/settings/useProviderValidation.ts` | provider catalog 同步、校验触发、错误映射混杂 | 拆 `providerValidation/catalogSync.ts`、`providerValidation/validateRunner.ts`、`providerValidation/presentation.ts` | M | M |
| `src/renderer/screens/hooks/main/mainScreenState.machine.ts` | state machine + 设备刷新 + 导航副作用聚集 | 拆 `mainState.effects.ts`、`mainState.devices.ts`、`mainState.nav.ts` | M | M |
| `src/renderer/screens/hooks/replay/useInterviewReplayState.ts` | replay UI 状态、overlay 派生、命令调用聚合偏重 | 拆 `replayState.selection.ts`、`replayState.actions.ts`、`replayState.overlay.ts` | M | M |
| `src/renderer/application/services/replay/InterviewReplayService.ts` | service 入口仍承担较多 orchestration（命令+查询+AI） | 拆 `replayService.facade.ts`（协调层）、`replayService.ai.ts`（AI 相关编排） | M | M |
| `src/renderer/application/services/replay/interviewReplayCrud.ts` | CRUD 读写分支与状态同步规则集中 | 拆 `crud/sessionCrud.ts`、`crud/cardCrud.ts`、`crud/stateSync.ts` | M | M |
| `src/renderer/application/services/coordinator/interviewCoordinator.ts` | coordinator 入口仍是高依赖聚合点 | 拆 `coordinator/publicApi.ts`、`coordinator/runtimeState.ts`、`coordinator/handlers.ts` | M | M |
| `src/renderer/application/services/auth/AuthSessionService.ts` | session 流程、profile 同步、错误归一、通知触发同文件 | 拆 `authSession/tasks.ts`、`authSession/errorHandling.ts`、`authSession/stateStore.ts` | M | M |
| `src/renderer/components/AuthSessionPanel/AuthSessionSettingsSection.tsx` | 视图层仍承载较多交互状态与表单行为 | 拆 `authSection/useAuthSectionForm.ts`、`authSection/useCopyFeedback.ts`、`authSection/AuthSectionHeader.tsx` | L | M |
| `src/renderer/components/features/settings/SettingsPage/sections/SettingsBehaviorSection.tsx` | 行为配置项映射+UI 结构混合 | 拆 `sections/behavior/behaviorItems.ts`、`sections/behavior/BehaviorSwitchGroup.tsx` | L | S |
| `src/renderer/components/features/settings/SettingsPage/sections/SettingsProviderSection.cards.tsx` | 卡片工厂、provider 分支、交互动作耦合 | 拆 `sections/provider/cards/providerCardFactory.tsx`、`providerCardActions.ts`、`providerCardModel.ts` | M | M |
| `src/renderer/components/QuickControls/QuickControls.tsx` | 文案/状态映射/交互桥接仍集中 | 拆 `quickControls/QuickControlsView.tsx`、`quickControls/useQuickControlActions.ts` | L | S |
| `src/renderer/components/NotificationHost/NotificationHost.tsx` | host 渲染与动作分发/副作用处理耦合 | 拆 `notificationHost/useNotificationActions.ts`、`notificationHost/NotificationList.tsx` | L | S |

### 1.2 拆分路线图（小 PR，单组 ≤5 个文件变更点）

> 约定门禁：每组必须跑 `pnpm lint` → `pnpm typecheck` → `CI=1 pnpm test`。

#### PR-A：Main Screen 入口降负载

- 步骤
  1. 从 `main.tsx` 提取通知动作桥接（`mainNotificationHandlers.ts`）。
  2. 提取 modal 路由/开关逻辑（`mainModalRouting.ts`）。
  3. `main.tsx` 仅保留页面组合与 props wiring。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：设置弹窗、about 弹窗、通知按钮行为一致。
- 回滚
  - 回滚本 PR commit；或删除新增 `main*.ts` 并恢复 `main.tsx`。
- 执行记录
  - ✅ 已完成：提取 `mainNotificationHandlers.ts`、`mainModalRouting.ts`、`mainActionBridge.ts`，`main.tsx` 仅保留组合/wiring。
  - commit：`9a7afd7`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-B：Settings 核心 Hook 分层

- 步骤
  1. `useSettingScreenState.core.ts` 提取 store selector 聚合层。
  2. 提取 provider/stt wiring 层。
  3. 核心 hook 仅拼装 `SettingsPageProps`。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Settings 全部开关、验证、保存提示一致。
- 回滚
  - 逆序回退新增文件，再恢复原 core hook。
- 执行记录
  - ✅ 已完成：提取 `settingsCore.storeSelectors.ts`、`settingsCore.validationWiring.ts`、`settingsCore.viewModel.ts`，`useSettingScreenState.core.ts` 仅拼装 `SettingsPageProps`。
  - commit：`f9ed4d9`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-C：Validation 双 Hook 结构化

- 步骤
  1. 拆 `useSttValidation.ts` 的 catalog sync 与 validate runner。
  2. 拆 `useProviderValidation.ts` 的 catalog sync 与 presentation mapper。
  3. 保持外部 hook API 不变。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：provider/stt 校验状态、错误文案、恢复路径一致。
- 回滚
  - 回退新增子模块并恢复两个 hook 门面实现。
- 执行记录
  - ✅ 已完成：提取 `providerValidation/{catalogSync,validateRunner,presentation}.ts` 与 `sttValidation/{catalogSync,validatorRunner,presentation}.ts`，`useProviderValidation.ts` 与 `useSttValidation.ts` 改为门面组装。
  - commit：`1a351ae`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-D：Main/replay 状态机职责拆分

- 步骤
  1. `mainScreenState.machine.ts` 拆 `devices/nav/effects` 三层。
  2. `useInterviewReplayState.ts` 拆选择状态与动作处理。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：设备列表刷新、replay 选中/删除/批量状态一致。
- 回滚
  - 回退新增状态子模块并恢复原 machine/replay hook。
- 执行记录
  - ✅ 已完成：提取 `mainState.{devices,nav,effects}.ts` 与 `replayState.{selection,actions}.ts`，`mainScreenState.machine.ts`、`useInterviewReplayState.ts` 改为编排门面。
  - commit：`20d9952`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-E：Replay 服务层收敛

- 步骤
  1. `InterviewReplayService.ts` 进一步拆 AI 编排层。
  2. `interviewReplayCrud.ts` 拆 session/card/state-sync 细分文件。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Replay 列表、详情、AI 生成、写入记忆行为一致。
- 回滚
  - 回退 replay 子模块，恢复 service/crud 单入口。
- 执行记录
  - ✅ 已完成：提取 `replayService.ai.ts`；新增 `crud/{sessionCrud,cardCrud,stateSync}.ts` 并让 `interviewReplayCrud.ts` 成为兼容门面。
  - commit：`9e04241`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-F：Coordinator/Auth 服务边界清晰化

- 步骤
  1. `interviewCoordinator.ts` 提取 public API 与运行时状态。
  2. `AuthSessionService.ts` 提取 task/error/state 子模块。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：STT/AI 状态流、登录/刷新/登出、错误提示一致。
- 回滚
  - 按模块逆序回退，恢复原 coordinator/auth service。
- 执行记录
  - ✅ 已完成：提取 `coordinator/{publicApi,runtimeState,handlers}.ts` 与 `auth/authSession/{tasks,errorHandling,stateStore}.ts`，主 service/coordinator 收敛为门面编排。
  - commit：`d5ec6c2`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-G：Settings/Auth 组件内逻辑再下沉

- 步骤
  1. `AuthSessionSettingsSection.tsx` 提取 form/copy feedback hook。
  2. `SettingsBehaviorSection.tsx` 和 `SettingsProviderSection.cards.tsx` 提取 model/actions。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：Auth 卡片 UI、行为设置、provider 卡片交互一致。
- 回滚
  - 删除新增 hook/model 文件，回收逻辑到原组件。
- 执行记录
  - ✅ 已完成：提取 `authSection/{useAuthSectionForm,useCopyFeedback}.ts`、`sections/behavior/{behaviorItems,BehaviorSwitchGroup}.tsx`、`providerCard{Model,Actions}.ts`，组件保留渲染编排。
  - commit：`6394799`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

#### PR-H：QuickControls/NotificationHost 收口

- 步骤
  1. 拆 `QuickControls.tsx` 视图与动作。
  2. 拆 `NotificationHost.tsx` 动作处理与渲染层。
- 验收
  - 自动化：lint/typecheck/test 全绿。
  - 手测：快捷按钮状态、通知交互（点击/关闭）一致。
- 回滚
  - 回滚新增 view/hook 文件，恢复原组件。
- 执行记录
  - ✅ 已完成：提取 `quickControls/{QuickControlsView,useQuickControlActions}.ts(x)` 与 `notificationHost/{NotificationList,useNotificationActions,notificationHostIcon}.ts(x)`，原组件保留策略与编排。
  - commit：`bab47c0`
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`）。

---

## 2) 任务二：杂乱目录整理与命名计划

### 2.1 杂乱目录清单

| 目录 | 现状问题 | 建议目标结构（2–3 层） | 迁移批次 | 风险 |
|---|---|---|---|---|
| `src/renderer/screens/hooks/settings` | 单目录文件密度高，core/validation/helpers 同层 | `hooks/settings/{core,validation,io}/` | 1 | M |
| `src/renderer/application/services/coordinator` | coordinator 相关文件并列过多，意图不直观 | `services/coordinator/{core,handlers,state}/` | 1 | M |
| `src/renderer/application/services/replay` | replay service、crud、ai、commands/queries 混排 | `services/replay/{core,crud,commands,queries,ai}/` | 1 | M |
| `src/renderer/application/runtime` | runtime helper、factory、snapshot 并列，职责边界弱 | `application/runtime/{bootstrap,factories,snapshots}/` | 2 | M |
| `src/renderer/components/AuthSessionPanel` | UI 组件、model、text、section 子目录混杂 | `AuthSessionPanel/{components,hooks,model,text}/` | 2 | L |
| `src/renderer/components/InterviewReplay` | 顶层与 `detail/list` 分层并存，入口关系不清 | `InterviewReplay/{core,detail,list}/` | 2 | M |
| `src/renderer/screens` | 页面入口、测试、hooks、main 子域并列偏散 | `screens/{pages,main,hooks,__test__}/`（仅重排，不改语义） | 3 | M |
| `src/renderer/application/services/notification` | host、mapping、catalog、formatter 并列，层级多入口 | `notification/{core,mappings,formatters,types}/` | 3 | L |
| `src/renderer/dev/smoke` | smoke 页面与 story 并置，后续 fixture 扩展位不足 | `dev/smoke/{pages,__storybooks__,fixtures}/` | 3 | L |

#### 2.1 执行记录（目录批次迁移）

- ✅ batch 1 已完成
  - `screens/hooks/settings`：落位 `core/validation/io`。
  - `application/services/coordinator`：落位 `core/handlers/state`。
  - `application/services/replay`：落位 `core/crud/commands/queries/ai`。
- ✅ batch 2 已完成
  - `application/runtime`：落位 `bootstrap/factories/snapshots`。
  - `components/AuthSessionPanel`：落位 `components/hooks/model/text`。
  - `components/InterviewReplay`：落位 `core/detail/list`。
- ✅ batch 3 已完成
  - `screens`：页面入口落位 `screens/pages`，保留兼容导出层。
  - `application/services/notification`：落位 `core/mappings/formatters/types`。
  - `dev/smoke`：页面落位 `pages`，预留 `fixtures`。
- 兼容策略
  - 为旧路径补充 re-export 兼容层，避免一次性大规模调用方改动。
  - 新目录内部导入改为目标层级路径，确保后续可逐步移除兼容层。
  - ✅ 兼容导出层已清理：旧路径调用方已迁移至目标目录，临时 shim 文件已删除。
- 门禁结果
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `pnpm test`：通过（`CI=1`，`177 passed | 1 skipped`，`859 passed | 1 skipped`）。
  - commit：`c48a4e7`
  - compat cleanup commit：`55a6fb5`

### 2.2 简短命名规范（≤8）

1. 组件使用 `PascalCase.tsx`；Hook 使用 `useX.ts`；纯模型使用 `*.model.ts`。
2. 同域分层目录优先：`core / handlers / state / io / view`，避免平铺。
3. `index.ts` 仅做单层导出，不跨两层以上转发。
4. `shared` 放跨域复用；`features` 放业务私有，不跨页面引用内部实现。
5. commands/queries 明确后缀：`*.commands.ts`、`*.queries.ts`，禁止语义不明文件名。
6. 文案集中到 `*Text.ts`，避免 JSX 内拼接字符串。
7. 测试与故事文件固定在同级 `__test__` / `__storybooks__`，避免散落。
8. 新文件命名优先复用现有风格（2 空格、单引号、命名导出）。

---

## 3) 跨仓项（登记，不在本计划执行）

- 若前端重构导致 IPC facade 类型入口变更，需要同步 `src/preload` 与 `src/shared` 的导出路径（仅接口对齐，不在本计划执行）。
- 若 auth/stt/notification 错误码模型发生扩展，需要与 `src/main` 错误来源映射核对（仅登记，不在本计划执行）。

---

## 4) 推荐执行顺序（最小风险）

1. 先做 hook/service 的“职责拆分不迁移目录”（PR-A ~ PR-F）。
2. 再做组件层拆分与轻量重排（PR-G ~ PR-H）。
3. 最后做目录批次迁移（2.1 的 batch 1/2/3），每批后跑完整门禁。

> 每个 PR 只处理一个子域，控制在 ≤5 文件变更点；严格保持 API 向后兼容并提供可逆回滚。