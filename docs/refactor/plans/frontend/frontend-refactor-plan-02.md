# Frontend Structure Refactor Plan（Renderer Only）

> 日期：2026-02-18  
> 范围：仅 `src/renderer` 前端子仓  
> 原则：不改功能语义；每步可小 PR、可验证、可回滚；不做大规模风格迁移。

---

## 0) 执行边界

- 仅分析并规划 `src/renderer`：`components`、`screens`、`application`、`facade`、`store`、`dev`。
- 不在本计划内执行 `src/main` / `src/preload` / `src/shared` 的实现改动。
- 仅输出可执行计划；本文件不包含任何代码改动方案实现细节。

---

## 1) 值得拆分的候选文件清单（15 个）

| 路径 | 问题 | 拆分目标（文件/目录） | 风险 | 工作量 |
|---|---|---|---|---|
| `src/renderer/screens/main.tsx` | 页面入口职责混杂（状态接线 + UI 装配 + 弹层分支） | `screens/main/` 下拆 `MainScreenShell.tsx`、`MainScreenPanels.tsx`、`MainScreenDialogs.tsx` | M | M |
| `src/renderer/screens/hooks/mainScreenState.machine.ts` | 状态机、派生状态、行为规则耦合 | 拆 `mainScreenState.core.ts`、`mainScreenState.transitions.ts`、`mainScreenState.selectors.ts` | M | M |
| `src/renderer/screens/hooks/useSettingScreenState.core.ts` | 设置页核心状态编排过重（跨 provider/stt/memory） | 拆 `settingState.core.ts`、`settingState.derived.ts`、`settingState.handlers.ts` | M | M |
| `src/renderer/screens/hooks/useSttValidation.ts` | 校验规则、文案映射、触发时机混合 | 拆 `sttValidation/rules.ts`、`sttValidation/messages.ts`、`useSttValidation.ts`（门面） | M | M |
| `src/renderer/screens/hooks/useProviderValidation.ts` | provider 规则判断、权限判断与结果映射耦合 | 拆 `providerValidation/rules.ts`、`providerValidation/messages.ts`、`providerValidation/mapper.ts` | M | M |
| `src/renderer/components/SettingsPage/SettingsPage.tsx` | 页面壳层与 section 装配混合 | 拆 `SettingsPageShell.tsx`、`SettingsPageSections.tsx`、入口 `SettingsPage.tsx` | L | S |
| `src/renderer/components/SettingsPage/sections/SettingsBehaviorSection.tsx` | 行为项配置与渲染逻辑耦合，组件过大 | 拆 `sections/behavior/BehaviorSection.tsx`、`BehaviorItems.tsx`、`behaviorModel.ts` | M | M |
| `src/renderer/components/SettingsPage/sections/SettingsProviderSection.cards.tsx` | 卡片构建逻辑过重、导出职责偏多 | 拆 `sections/provider/cards/providerCardFactory.tsx`、`providerCardMeta.ts`、`providerCardActions.ts` | M | M |
| `src/renderer/components/AuthSessionPanel/AuthSessionSettingsSection.tsx` | UI 渲染、字段处理、状态提示混杂 | 拆 `authSection/AuthSessionSettingsSection.tsx`、`AuthSessionFieldList.tsx`、`AuthSessionStatus.tsx` | M | M |
| `src/renderer/components/QuickControls/QuickControls.tsx` | 控件编排、事件动作、展示策略耦合 | 拆 `QuickControlsLayout.tsx`、`QuickControlsActions.ts`、`QuickControlsModel.ts` | L | S |
| `src/renderer/components/PendingQuestionPanel/usePendingQuestionDraft.ts` | 草稿状态机、动作分发、STT 语义更新混合 | 拆 `pendingQuestionDraft.state.ts`、`pendingQuestionDraft.actions.ts`、`usePendingQuestionDraft.ts` | M | M |
| `src/renderer/application/services/coordinator/interviewCoordinator.ts` | 构造编排 + 流程转移 + 操作代理职责过多 | 拆 `coordinatorOrchestration.ts`、`coordinatorTransitions.ts`、入口 `interviewCoordinator.ts` | M | M |
| `src/renderer/application/services/notification/notificationMappings.ts` | auth/ai/stt/replay 映射规则集中在单文件，维护成本高 | 拆 `notificationMappings.auth.ts`、`notificationMappings.stt.ts`、`notificationMappings.ai.ts`、`notificationMappings.index.ts` | L | M |
| `src/renderer/facade/PreloadInterviewFacade.ts` | IPC 调用、事件桥接、错误规范化聚合过度 | 拆 `preloadInterviewFacade.calls.ts`、`preloadInterviewFacade.events.ts`、`preloadInterviewFacade.errors.ts` | M | M |
| `src/renderer/application/services/replay/InterviewReplayService.ts` | replay 查询/命令/AI 与内存导出编排边界不清 | 拆 `replayServiceQueries.ts`、`replayServiceCommands.ts`、入口 `InterviewReplayService.ts` | M | M |

---

## 1.2) 拆分路线图（按小 PR，单组 ≤ 5 个文件变更点）

> 每组均保持外部 API 与功能语义不变。

### PR1：Main Screen 壳层与状态边界清理（≤5）

- 步骤
  - 拆 `main.tsx` 为壳层/面板/弹层。
  - 将 `mainScreenState.machine.ts` 的派生逻辑迁入 selectors 子文件。
- 验收
  - `pnpm lint` / `pnpm typecheck` / `CI=1 pnpm test`
  - 手测：侧边栏切换、弹窗开关、通知展示一致。
- 回滚
  - 回滚本 PR commit；或按新增壳层文件逆序删除并恢复 `main.tsx`。
- 执行记录
  - ✅ commit `1ffaa67`（基础拆分）；本轮补齐 `mainScreenState.core.ts`、`mainScreenState.transitions.ts`。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR2：Settings 状态编排分层（≤5）

- 步骤
  - 拆 `useSettingScreenState.core.ts` 为 core/derived/handlers。
  - 调整调用方仅经门面 hook 访问。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：provider/stt/memory 设置交互与保存反馈一致。
- 回滚
  - 回退新增子模块，恢复原单体编排文件。
- 执行记录
  - ✅ commit `52d9702`（历史基线）；本轮补齐 `settingState.derived.ts`、`settingState.handlers.ts` 并由 `useSettingScreenState.core.ts` 门面编排。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR3：Validation 规则模块化（≤5）

- 步骤
  - 拆 `useSttValidation.ts` 与 `useProviderValidation.ts` 的规则/文案映射。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：错误提示文案、拦截时机、恢复行为一致。
- 回滚
  - 恢复两份 hook 单文件版本并删除新增规则文件。
- 执行记录
  - ✅ commit `841eda0`（历史基线）；本轮补齐 `sttValidation/messages.ts`、`providerValidation/mapper.ts` 并接入门面 hook。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR4：Settings UI Section 拆分（≤5）

- 步骤
  - 拆 `SettingsPage.tsx`、`SettingsBehaviorSection.tsx`。
  - 先提取纯渲染层，再提取模型/配置。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：设置页布局稳定无跳动，控件行为一致。
- 回滚
  - 先回滚 section 级拆分，再回滚 page 壳层。
- 执行记录
  - ✅ commit `77e90a0`（历史基线）；本轮补齐 `SettingsPageSections.tsx`，`SettingsPage.tsx` 仅保留壳层/头部入口并委托 sections 组装。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过（首次发现 `claudeModel` 透传缺口，已在 PR4 内修复后通过）。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR5：Provider/Auth 复杂区块拆分（≤5）

- 步骤
  - 拆 `SettingsProviderSection.cards.tsx`。
  - 拆 `AuthSessionSettingsSection.tsx`（字段与状态展示分离）。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：Key 输入、Auth 状态提示、操作按钮行为一致。
- 回滚
  - 逐个回滚 cards/auth 子模块，保留页面入口。
- 执行记录
  - ✅ commit `77e90a0`（`SettingsProviderSection.cards.tsx` 历史拆分基线）；本轮补齐 `AuthSessionFieldList.tsx` 与 `AuthSessionStatus.tsx`，并由 `AuthSessionSettingsSection.tsx` 接入。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR6：Pending/QuickControls 交互整理（≤5）

- 步骤
  - 拆 `usePendingQuestionDraft.ts` 状态与动作。
  - 拆 `QuickControls.tsx` 的动作映射。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：草稿接受/撤销、快捷动作触发一致。
- 回滚
  - 回退 action/state 子文件并恢复原 hook/组件。
- 执行记录
  - ✅ commit `83cd5b8`（历史基线）；本轮补齐 `pendingQuestionDraft.state.ts`、`QuickControlsModel.ts`、`QuickControlsActions.ts` 并接入入口组件。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过（首次发现 `QUICK_CONTROLS_TEXT` 导出兼容缺口，已在 PR6 内补回）。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR7：Coordinator + Notification 收口（≤5）

- 步骤
  - 拆 `interviewCoordinator.ts`（orchestration/transitions）。
  - 拆 `notificationMappings.ts` 按域映射。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：主流程状态迁移、通知映射（auth/ai/stt）一致。
- 回滚
  - 先回滚 notification 子映射，再回滚 coordinator 子模块。
- 执行记录
  - ✅ commit `d605051`（历史基线已包含 `coordinatorOrchestration.ts`、`coordinatorTransitions.ts` 与 notification 按域映射拆分）。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### PR8：Preload Facade 与 Replay 服务边界（≤5）

- 步骤
  - 拆 `PreloadInterviewFacade.ts` 的 calls/events/errors。
  - 拆 `InterviewReplayService.ts` 查询/命令边界。
- 验收
  - lint/typecheck/test 全通过。
  - 手测：STT 事件桥接、AI 流式回答、Replay 列表与详情一致。
- 回滚
  - 先回滚 facade 子模块，再回滚 replay service 子模块。
- 执行记录
  - ✅ commit `e57bf14`（Replay queries/commands 历史基线）+ `d605051`（Preload facade calls/events/errors 历史基线）。
  - `pnpm lint`：通过。
  - `pnpm typecheck`：通过。
  - `CI=1 pnpm test`：通过（177 passed / 1 skipped）。

### 每个 PR 的统一门禁与回滚策略

- 验证门禁：`pnpm lint` → `pnpm typecheck` → `CI=1 pnpm test`。
- 手测最小路径：Main / Settings / Replay 三条主链路。
- 回滚优先级：整 PR `git revert <commit>`；若串行执行则按逆序回滚。

---

## 2) 杂乱目录清单（整理与命名计划）

| 目录 | 现状问题 | 建议目标结构（2–3 层） | 迁移批次 | 风险 |
|---|---|---|---|---|
| `src/renderer/components` | 顶层组件过多，feature/shared 混放；`ui` 与 PascalCase 并存 | `components/features/<domain>/*` + `components/shared/ui/*` + `components/dev/*` | 1 | M |
| `src/renderer/components/SettingsPage` | section/text/types/validation 仍有同层堆叠 | `SettingsPage/sections/{provider,behavior,validation}` + `SettingsPage/model/*` | 1 | M |
| `src/renderer/screens/hooks` | hooks 与 validation 子域混排，命名层级不齐 | `screens/hooks/{main,settings,replay}/` + `screens/hooks/{providerValidation,sttValidation}` | 1 | M |
| `src/renderer/application/services` | 子域明确但文件放置不统一（index/入口/规则文件散落） | `services/<domain>/{index,commands,queries,types}` | 2 | M |
| `src/renderer/facade` | preload 适配与业务 facade 并列，边界不直观 | `facade/preload/*` + `facade/domain/*` + `facade/stt/*` | 2 | M |
| `src/renderer/dev` | smoke 页面与业务代码邻近，易被误依赖 | `dev/smoke/*` + `dev/fixtures/*` | 3 | L |
| `src/renderer/store` | store 与 defaults/actions 边界可见但目录扁平 | `store/settings/*` + `store/user/*` + `store/overlay/*` | 3 | L |

---

## 2.2) 简短命名规范（≤8 条）

1. 组件文件用 `PascalCase.tsx`，Hook 文件用 `useX.ts`。
2. 目录名优先小写语义词；按业务域命名（如 `replay`、`notification`）。
3. `index.ts` 仅做单层导出；禁止多层链式 re-export。
4. 以职责命名文件：`*.commands.ts` / `*.queries.ts` / `*.mapper.ts` / `*.types.ts`。
5. `shared` 放跨页面可复用 UI/工具；`features` 放单业务域私有实现。
6. 文案集中到 `text/*` 或 `*Text.ts`，避免 JSX 内散落字面量拼接。
7. 入口文件保留门面角色，复杂逻辑下沉到同域子模块。
8. 保持现有仓库风格：2 空格、TypeScript、命名导出优先。

---

## 3) 跨仓项（登记，不在本计划执行）

- 若 `facade` 对 IPC 契约类型产生变更，需要同步 `src/preload` 与 `src/shared` 类型定义。
- 若通知错误码枚举扩展触及主进程错误源，需与 `src/main` 错误映射策略同步。
- 若 STT provider 能力模型字段调整，需要与跨层 provider capability 合约对齐。

---

## 4) 建议执行顺序（最小风险）

1. 先做“文件内拆分，不迁移目录”（PR1–PR4）。
2. 再做“服务与 facade 收口拆分”（PR5–PR8）。
3. 最后做“目录迁移批次 1/2/3”（仅路径与 import 修正）。

该顺序避免“逻辑重构 + 路径迁移”叠加，降低回归与回滚复杂度。

---

## 5) 目录迁移执行记录

### Batch 1（components + hooks）

- 完成迁移：
  - `components/SettingsPage/**` → `components/features/settings/SettingsPage/**`
  - `components/ui/**` → `components/shared/ui/**`
  - `screens/hooks/{mainScreenState*,useMainScreenState}` → `screens/hooks/main/**`
  - `screens/hooks/useInterviewReplayState` → `screens/hooks/replay/**`
  - `screens/hooks/{useSettingScreenState*,useProviderValidation,useSttValidation,useProviderSpeechPermissionGate,settingState*}` → `screens/hooks/settings/**`
- 完成项：批量 import 路径修正（含页面、hooks、测试）。
- 验证结果：
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅（`177 passed | 1 skipped`）

### Batch 2（facade + services）

- 完成迁移：
  - `facade` 新增分层：`facade/preload/*`、`facade/domain/*`。
  - `notificationMappings*` 下沉到 `application/services/notification/mappings/*`。
  - `replayServiceCommands/Queries` 下沉到 `application/services/replay/{commands,queries}/*`。
- 兼容策略：保留旧路径门面导出（re-export），避免跨层调用方一次性大改。
- 验证结果：
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅（`177 passed | 1 skipped`）

### Batch 3（dev + store）

- 完成迁移：
  - `dev/*SmokePage` 迁移到 `dev/smoke/*`，stories 迁移到 `dev/smoke/__storybooks__/*`。
  - `store` 分组：`store/settings/*`、`store/user/*`、`store/overlay/*`。
- 兼容策略：保留 `store` 与 `dev` 顶层旧入口 re-export，平滑过渡。
- 验证结果：
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅（`177 passed | 1 skipped`）

### 兼容层收口（batch 1/2/3 后续）

- 完成项：移除批次迁移阶段新增的旧路径 re-export 兼容文件（facade / services / dev / store 顶层门面）。
- 导入修正：所有调用方改为直接引用新目录路径（包含 runtime、flows、services、screens、storybook、测试）。
- 验证结果：
  - `pnpm typecheck` ✅
  - `pnpm lint` ✅
  - `CI=1 pnpm test` ✅（`177 passed | 1 skipped`）
