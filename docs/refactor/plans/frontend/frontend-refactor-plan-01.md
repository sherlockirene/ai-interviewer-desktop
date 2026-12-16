# Frontend Structure Refactor Plan（Renderer 子仓）

> 日期：2026-02-18  
> 范围：仅前端子仓（以 `src/renderer` 为主）  
> 原则：不改功能语义；每步可小 PR、可验证、可回滚；不做大规模风格迁移。

## 0. 执行边界

- 仅覆盖 renderer 层：`components`、`screens`、`application`、`facade`、`store`。
- 不在本计划内执行 `main` / `preload` / `shared` 的改动。
- 若涉及跨层契约联动，归入“跨仓项”，仅登记不执行。

---

## 1) 值得拆分的候选文件清单（15 个）

| 路径 | 主要问题 | 拆分目标（文件/目录） | 风险 | 工作量 |
|---|---|---|---|---|
| `src/renderer/screens/main.tsx` | 页面入口聚合过多（路由容器+状态接线+UI装配） | `screens/main/` 下拆为 `MainScreenShell.tsx`、`MainScreenPanels.tsx`、`MainScreenDialogs.tsx` | M | M |
| `src/renderer/screens/hooks/useSettingScreenState.ts` | 状态编排过重（派生+副作用+handler 聚合） | 拆为 `useSettingScreenState.core.ts`、`useSettingScreenState.io.ts`、`useSettingScreenState.selectors.ts` | M | M |
| `src/renderer/screens/hooks/useMainScreenState.ts` | 一个 hook 承担多职责（权限/会话/视图派生） | 拆为 `useMainScreenState.ts`(门面) + `mainScreenState.machine.ts` + `mainScreenState.selectors.ts` | M | M |
| `src/renderer/screens/hooks/useSttValidation.ts` | 校验规则、错误映射、触发时机耦合 | 拆为 `sttValidation/rules.ts`、`sttValidation/mapper.ts`、`useSttValidation.ts` | M | M |
| `src/renderer/screens/hooks/useProviderValidation.ts` | Provider 校验+权限判断+文案映射混合 | 拆为 `providerValidation/rules.ts`、`providerValidation/messages.ts`、`useProviderValidation.ts` | M | M |
| `src/renderer/components/SettingsPage/sections/SettingsBehaviorSection.tsx` | 组件过大，UI 与行为项配置耦合 | 拆为 `behavior/BehaviorSection.tsx`、`behavior/BehaviorItems.tsx`、`behavior/behaviorSectionModel.ts` | L | M |
| `src/renderer/components/SettingsPage/sections/SettingsProviderSection.cards.tsx` | 卡片构造逻辑过重、可复用性差 | 拆为 `provider/cards/` 下 `providerCardFactory.tsx`、`providerCardMeta.ts`、`providerCardActions.ts` | M | M |
| `src/renderer/components/SettingsPage/SettingsPage.tsx` | 页面壳层与 section 装配耦合 | 拆为 `SettingsPageShell.tsx`、`SettingsPageSections.tsx`，保留 `SettingsPage.tsx` 为入口 | L | S |
| `src/renderer/components/InterviewOverlay/InterviewOverlay.tsx` | 视图状态分支过多，布局与事件处理混杂 | 拆为 `overlay/InterviewOverlayLayout.tsx`、`overlay/InterviewOverlayStates.tsx`、`overlay/useInterviewOverlayHandlers.ts` | M | M |
| `src/renderer/application/services/replay/interviewReplayCrud.ts` | 导出多、CRUD+转换+错误处理混杂 | 拆为 `replayCrud.read.ts`、`replayCrud.write.ts`、`replayCrud.mapper.ts` | M | M |
| `src/renderer/application/services/replay/InterviewReplayService.ts` | 服务层职责偏大（编排+策略+IO调用） | 拆为 `InterviewReplayService.ts`(门面) + `replayServiceCommands.ts` + `replayServiceQueries.ts` | M | M |
| `src/renderer/application/services/coordinator/interviewCoordinator.ts` | 协调器依赖多、路径深、边界不清 | 拆为 `interviewCoordinator.ts`(入口) + `coordinatorOrchestration.ts` + `coordinatorTransitions.ts` | H | L |
| `src/renderer/application/services/notification/notificationMappings.ts` | 规则映射过大，维护成本高 | 按域拆为 `notificationMappings.auth.ts`、`notificationMappings.stt.ts`、`notificationMappings.ai.ts`、`notificationMappings.index.ts` | L | M |
| `src/renderer/facade/PreloadInterviewFacade.ts` | Facade 同时做 IPC 适配、错误规范化、事件归一 | 拆为 `preloadInterviewFacade.calls.ts`、`preloadInterviewFacade.events.ts`、`preloadInterviewFacade.errors.ts` | M | M |
| `src/renderer/store/useSettingsStore.ts` | store 定义、默认值、actions 绑定过密 | 拆为 `settingsStore.state.ts`、`settingsStore.actions.ts`、`useSettingsStore.ts` | L | S |

---

## 2) 拆分路线图（按小 PR）

> 约束：每个 PR ≤5 个文件变更点；保持外部 API 与功能语义不变。

### PR1：Main 壳层瘦身（4 变更点）

- 步骤：拆 `src/renderer/screens/main.tsx`，并对接 `src/renderer/screens/main/mainScreenModel.ts` 与 `src/renderer/screens/main/mainReplaySidebar.tsx` 的装配边界。
- 验收：
  - lint/typecheck 通过
  - MainScreen 的侧边栏、弹窗、通知展示行为一致
- 回滚：整 PR 回滚；或仅回退 `main.tsx` 与新增壳层文件。
- 执行记录：✅ commit `1ffaa67`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过（默认 `pnpm test` 为 watch 模式会退出码 1）。

### PR2：主屏状态 Hook 分层（4 变更点）

- 步骤：拆 `src/renderer/screens/hooks/useMainScreenState.ts`，保留原导出签名，内部改为门面 + machine/selectors。
- 验收：
  - lint/typecheck + 受影响单测通过
  - 主屏交互与权限 gate 无回归
- 回滚：回退新增 state 子文件并恢复单文件实现。
- 执行记录：✅ commit `52d9702`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### PR3：设置页状态编排拆分（5 变更点）

- 步骤：重组 `src/renderer/screens/hooks/useSettingScreenState.ts`，与现有 helpers/effects/derived 重新归责。
- 验收：
  - Settings 页 provider/stt/knowledge base 相关行为一致
- 回滚：按 core → io → selectors 顺序逐层回退。
- 执行记录：✅ commit `26bd0f7`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### PR4：校验模块化（4 变更点）

- 步骤：拆 `useSttValidation.ts` 与 `useProviderValidation.ts` 为 rules/mapper/messages + 门面 hook。
- 验收：
  - 设置页校验提示、错误文案、拦截时机不变
- 回滚：恢复两份原 hook，删除新增规则文件。
- 执行记录：✅ commit `841eda0`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### PR5：SettingsPage 视图拆分（5 变更点）

- 步骤：拆 `SettingsPage.tsx`、`SettingsBehaviorSection.tsx`、`SettingsProviderSection.cards.tsx`。
- 验收：
  - 设置页布局稳定、交互一致、无视觉偏差
- 回滚：先回退 section，再回退 page shell。
- 执行记录：✅ commit `77e90a0`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### PR6：Overlay 与草稿状态解耦（4 变更点）

- 步骤：拆 `InterviewOverlay.tsx`；与 `usePendingQuestionDraft.ts` 解耦事件处理。
- 验收：
  - Idle/Capturing/FinalizedQuestion/AwaitingAI/Generated/Error 各状态切换一致
- 回滚：恢复 Overlay 单文件版本并撤销 handler hook。
- 执行记录：✅ commit `83cd5b8`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### PR7：Replay 服务分层（5 变更点）

- 步骤：拆 `interviewReplayCrud.ts` 与 `InterviewReplayService.ts` 为 commands/queries/mapper。
- 验收：
  - Replay 列表、详情、编辑、导出链路回归通过
- 回滚：按 CRUD → Service 顺序回退。
- 执行记录：✅ commit `e57bf14`；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### PR8：Coordinator / Notification / Facade 收口（5 变更点）

- 步骤：拆 `interviewCoordinator.ts`、`notificationMappings.ts`、`PreloadInterviewFacade.ts`。
- 验收：
  - 主流程事件转发、通知映射、IPC facade 行为一致
- 回滚：先回退 facade，再回退 notification，最后回退 coordinator。
- 执行记录：✅ 本 PR 已完成拆分与回归；`pnpm lint` 通过；`pnpm typecheck` 通过；`CI=1 pnpm test` 通过。

### 每个 PR 的统一验收基线

- `pnpm lint`
- `pnpm typecheck`
- 仅运行受影响模块单测（避免大范围测试噪声）
- 手测三条主链路：Main / Settings / Replay

### 每个 PR 的统一回滚策略

- 不依赖跨 PR 中间态
- 出现风险时可直接 `git revert <PR commit>`
- 如已串行合并，按逆序回滚

---

## 3) 杂乱目录清单（整理与命名）

| 目录 | 现状问题 | 建议目标结构（2–3 层） | 迁移批次 | 风险 |
|---|---|---|---|---|
| `src/renderer/components` | 顶层聚集过多，业务与基础组件并置 | `components/features/*` + `components/shared/*` + `components/dev/*` | 1 | M |
| `src/renderer/components/ui` | 与 PascalCase 目录并存，命名风格跳变 | 合并为 `components/shared/ui/*`（先不改现有文件名） | 2 | M |
| `src/renderer/screens` | screen、hooks、settings/replay 工具散落 | `screens/main/*`、`screens/settings/*`、`screens/replay/*`、`screens/hooks/*` | 1 | L |
| `src/renderer/screens/hooks` | hooks 数量多且粒度不齐，helper/effects 命名混排 | `hooks/main/*`、`hooks/settings/*`、`hooks/replay/*` | 2 | M |
| `src/renderer/application/services` | 子域边界有但入口散、文件风格不一 | `services/<domain>/{index,commands,queries,types}` | 1 | M |
| `src/renderer/facade` | Preload 前缀与业务 facade 混排，helper 零散 | `facade/preload/*`、`facade/domain/*`、`facade/stt/*` | 2 | M |
| `src/renderer/store` | store 与 defaults/测试组织扁平 | `store/settings/*`、`store/user/*`、`store/overlay/*` | 3 | L |
| `src/renderer/dev` | smoke 页面与 storybook fixture 邻接，临时感强 | `dev/smoke/*`、`dev/story-fixtures/*` | 3 | L |

---

## 4) 简短命名规范（不超过 8 条）

1. 组件文件统一 PascalCase；Hook 文件统一 `useX`。
2. 目录名优先小写短语；业务域目录用单数名词（如 `replay`、`notification`）。
3. 同一域仅保留一个入口 `index`，禁止多层 `index` 链式转发。
4. 文件名表达职责，避免 `helpers/utils` 泛命名；优先 `xxxAction` / `xxxSelector`。
5. 页面壳层命名统一（建议 `Screen`），避免 `Page/Screen` 混用。
6. 纯类型文件统一后缀 `.types.ts`，与运行时代码分离。
7. `shared` 与 `features` 划分：跨页面复用进 `shared`；单域私有进 `features`。
8. UI 文案集中在 `text/` 或 `xxxText.ts`，禁止在 JSX 条件分支里拼接文案。

---

## 5) 跨仓项（登记，不纳入本计划执行）

- 若 facade 公共签名调整触及 IPC 类型：需要同步 `src/preload` 与 `src/shared` 契约。
- 若路由/页面命名统一影响窗口启动参数：需要评估 `src/main` 侧联动。

---

## 6) 执行顺序建议（最小风险）

1. 先做“文件内拆分、不挪目录”（PR1–PR4）
2. 再做“组件与服务拆分”（PR5–PR8）
3. 最后做“目录整理迁移批次 1/2/3”（仅路径移动 + import 修正）

该顺序可避免“逻辑重构 + 路径迁移”叠加，降低回归与回滚复杂度。
