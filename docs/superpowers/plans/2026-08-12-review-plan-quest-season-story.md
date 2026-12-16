# 复习计划关卡赛季 Story 实现计划

> **面向当前执行代理：** 必须内联执行，禁止使用子代理。必须使用 `superpowers-zh:test-driven-development`；完成前使用 `superpowers-zh:verification-before-completion`。本计划只执行阶段 A，不得实现领域、持久化、Facade 或生产页面接线。

**目标：** 用无状态 Story 展示完整的关卡赛季 MVP 页面和专注会话状态，供产品先确认用户实际看到的任务、进度、反馈和动作。

**架构：** 在 `ui/questPreview/` 新建未接入生产容器的纯展示组件；临时 Preview 类型只描述 Story 所需视觉数据，不作为正式领域契约。现有专注页 Story 通过新增无状态任务横幅展示固定队列、一次补救和模拟约束。阶段 A 验收后才允许在阶段 B 将确认结果提升为正式 DisplayModel。

**技术栈：** React 19、TypeScript、Tailwind CSS、Storybook 9、Vitest、Testing Library、Lucide React。

---

## 文件结构

### 新建

- `src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestPreview.types.ts`：仅供阶段 A 使用的临时展示结构；全部类型、字段和回调参数带中文业务注释。
- `src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestStageTrack.tsx`：三关地图、当前进度和锁定状态。
- `src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestMissionList.tsx`：今天具体任务、FSRS 到期标记、共享计划标记和操作按钮。
- `src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestNotice.tsx`：关卡解锁、容量不足、赛季结算和 Provider 未配置提示。
- `src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestBoard.tsx`：组合关卡地图、今日任务和当前提示，不包含业务计算。
- `src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx`：展示和回调契约测试。
- `src/renderer/features/reviewPlan/ui/questPreview/__storybooks__/reviewPlanQuestPreviewFixtures.ts`：15 个视觉状态的纯 fixture。
- `src/renderer/features/reviewPlan/ui/questPreview/__storybooks__/ReviewPlanQuestBoard.stories.tsx`：阶段 A 总览视觉验收入口。
- `src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticeMissionBanner.tsx`：专注页任务类型、固定队列和一次补救说明。
- `src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticeMissionBanner.test.tsx`：专注任务横幅的展示契约测试。

### 修改

- `src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageShell.stories.tsx`：增加固定 `2/2`、补救 `2/3`、模拟通关和 AI 不可用状态。
- `src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageStates.stories.tsx`：增加本轮结束后出现新到期任务的状态。

### 明确不改

- `src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx`
- `src/renderer/pages/ReviewPracticePage.container.tsx`
- `src/renderer/application/domain/reviewPlan/**`
- `src/main/reviewPlan/**`
- `src/shared/review-plan/**`
- `src/renderer/facade/**`

阶段 A 的组件不得从以上业务模块导入类型或服务。

---

### 任务 1：建立临时 Preview 契约和关卡地图

**文件：**

- 创建：`src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestPreview.types.ts`
- 创建：`src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestStageTrack.tsx`
- 创建：`src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestBoard.tsx`
- 创建：`src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx`

- [ ] **步骤 1：先写关卡地图失败测试**

测试使用完整最小输入，锁定三关名称、第二关从零开始、动作回调只返回任务标识：

```tsx
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPlanQuestBoard } from '../ReviewPlanQuestBoard';
import type {
  ReviewPlanMissionPreview,
  ReviewPlanQuestBoardPreview,
} from '../ReviewPlanQuestPreview.types';

afterEach(cleanup);

const createModel = (
  missions: ReviewPlanMissionPreview[] = []
): ReviewPlanQuestBoardPreview => ({
  seasonLabel: '7 天训练赛季 · 第 3 天',
  dailyBudgetLabel: '每天 20 分钟',
  stages: [
    { id: 'warmup', order: 1, title: '全面热身', status: 'completed', completedTasks: 5, targetTasks: 5, points: 50, targetPoints: 50 },
    { id: 'strengthening', order: 2, title: '重点突破', status: 'active', completedTasks: 0, targetTasks: 5, points: 0, targetPoints: 50 },
    { id: 'simulation', order: 3, title: '模拟通关', status: 'locked', completedTasks: 0, targetTasks: 5, points: 0, targetPoints: 50 },
  ],
  todayTitle: '今天强化 2 张薄弱卡',
  todaySummary: '约 8 分钟 · 可主动完成，不必等待记忆到期',
  missions,
});

describe('ReviewPlanQuestBoard', () => {
  it('显示三关并让刚解锁的重点突破从零开始', () => {
    render(
      <ReviewPlanQuestBoard
        model={createModel()}
        onMissionAction={() => undefined}
        onNoticeAction={() => undefined}
      />
    );

    expect(screen.getByText('全面热身')).toBeTruthy();
    expect(screen.getByText('重点突破')).toBeTruthy();
    expect(screen.getByText('模拟通关')).toBeTruthy();
    expect(screen.getByText('0 / 50 分')).toBeTruthy();
  });

  it('任务按钮只派发已展示的任务标识', () => {
    const onMissionAction = vi.fn();
    render(
      <ReviewPlanQuestBoard
        model={createModel([
          {
            id: 'mission-1',
            title: '如何保证缓存与数据库一致性？',
            kindLabel: '重点突破',
            reason: '上次自评为困难',
            durationLabel: '约 4 分钟',
            actionLabel: '开始挑战',
          },
        ])}
        onMissionAction={onMissionAction}
        onNoticeAction={() => undefined}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: '开始挑战' }));
    expect(onMissionAction).toHaveBeenCalledWith('mission-1');
  });
});
```

- [ ] **步骤 2：串行运行测试并确认红灯**

运行：

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：FAIL，模块 `../ReviewPlanQuestBoard` 不存在。

- [ ] **步骤 3：定义临时 Preview 类型**

`ReviewPlanQuestPreview.types.ts` 必须包含以下完整展示边界；不得导入领域类型：

```ts
// 阶段 A Story 使用的临时关卡展示结构；视觉确认后再提升为正式 DisplayModel。

/** Story 中一关的纯展示状态。 */
export interface ReviewPlanQuestStagePreview {
  /** Story 内稳定标识，只用于列表渲染和视觉动作。 */
  id: 'warmup' | 'strengthening' | 'simulation';
  /** 用户看到的关卡顺序，从 1 开始。 */
  order: number;
  /** 用户可直接理解的关卡名称。 */
  title: string;
  /** 已完成、当前可执行或尚未解锁。 */
  status: 'completed' | 'active' | 'locked';
  /** 本关已经完成的主线任务数。 */
  completedTasks: number;
  /** 本关通关所需的主线任务数。 */
  targetTasks: number;
  /** 本关已获得的固定积分。 */
  points: number;
  /** 本关通关所需积分。 */
  targetPoints: number;
}

/** Story 中一项用户可以立即执行的具体任务。 */
export interface ReviewPlanMissionPreview {
  /** 点击动作回传的稳定任务标识。 */
  id: string;
  /** 原始复习问题的短标题。 */
  title: string;
  /** 全面热身、重点突破、模拟通关或正式到期。 */
  kindLabel: string;
  /** 为什么今天推荐这项任务。 */
  reason: string;
  /** 当前任务的预计投入。 */
  durationLabel: string;
  /** 开始任务的明确动作文案。 */
  actionLabel: string;
  /** 同时更新长期记忆时显示的 FSRS 标记。 */
  dueLabel?: string;
  /** 同一张卡被多个活动计划引用时的去重说明。 */
  sharedPlanLabel?: string;
  /** Provider 未配置时说明 AI 复盘不可用但主线可继续。 */
  aiAvailabilityLabel?: string;
}

/** Story 中关卡总览需要的全部纯展示数据。 */
export interface ReviewPlanQuestBoardPreview {
  /** 赛季长度和当前自然日。 */
  seasonLabel: string;
  /** 用户承诺的每日投入。 */
  dailyBudgetLabel: string;
  /** 固定为三关的展示顺序。 */
  stages: ReviewPlanQuestStagePreview[];
  /** 今日任务区主标题。 */
  todayTitle: string;
  /** 今日任务数量、时长和等待边界。 */
  todaySummary: string;
  /** 当前计划今天可以执行的任务。 */
  missions: ReviewPlanMissionPreview[];
  /** 可选的解锁、结算、容量或配置提示。 */
  notice?: ReviewPlanQuestNoticePreview;
}

/** Story 中一个需要用户理解或处理的明确提示。 */
export interface ReviewPlanQuestNoticePreview {
  /** 决定提示语气和动作布局的视觉状态。 */
  kind: 'stage_unlocked' | 'new_due' | 'early_settlement' | 'season_expired' | 'capacity_blocked' | 'provider_unavailable';
  /** 提示标题。 */
  title: string;
  /** 提示原因和不会发生的副作用。 */
  description: string;
  /** 主动作按钮文案。 */
  primaryActionLabel?: string;
  /** 次动作按钮文案。 */
  secondaryActionLabel?: string;
}
```

- [ ] **步骤 4：实现无状态关卡地图和 Board 骨架**

`ReviewPlanQuestStageTrack.tsx` 只根据 `stages` 显示：关卡序号、名称、`completed/active/locked`、任务数和积分；不得计算状态。

`ReviewPlanQuestBoard.tsx` 的稳定公开入口：

```ts
/** 阶段 A 关卡预览参数。 */
export interface ReviewPlanQuestBoardProps {
  /** 已经完成全部展示格式化的 Story 模型。 */
  model: ReviewPlanQuestBoardPreview;
  /** 用户点击具体任务时回传任务标识。 */
  onMissionAction: (missionId: string) => void;
  /** 用户点击提示动作时回传动作位置。 */
  onNoticeAction: (action: 'primary' | 'secondary') => void;
}
```

Board 只负责布局，不使用 `useState`、`useEffect`、日期 API、FSRS 或积分公式。

- [ ] **步骤 5：串行复测并确认绿灯**

运行步骤 2 的相同命令。预期：当前文件全部 PASS。

- [ ] **步骤 6：提交任务 1**

```bash
git add src/renderer/features/reviewPlan/ui/questPreview
git commit -m "feat(review-plan): 增加关卡预览骨架"
```

---

### 任务 2：补齐今日任务、共享卡和状态提示

**文件：**

- 创建：`src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestMissionList.tsx`
- 创建：`src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestNotice.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/questPreview/ReviewPlanQuestBoard.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx`

- [ ] **步骤 1：先增加失败断言**

新增测试并明确锁定：

```tsx
it('区分主动挑战、正式到期和跨计划共享卡', () => {
  render(
    <ReviewPlanQuestBoard
      model={createModel([
        {
          id: 'mission-due-shared',
          title: '如何设计幂等写入？',
          kindLabel: '重点突破',
          reason: '上次自评为困难',
          durationLabel: '约 4 分钟',
          actionLabel: '开始挑战',
          dueLabel: '今天到期 · 完成后更新长期记忆',
          sharedPlanLabel: '关联 2 个活动计划 · 本轮只出现一次',
        },
      ])}
      onMissionAction={() => undefined}
      onNoticeAction={() => undefined}
    />
  );
  expect(screen.getByText('重点突破')).toBeTruthy();
  expect(screen.getByText('今天到期 · 完成后更新长期记忆')).toBeTruthy();
  expect(screen.getByText('关联 2 个活动计划 · 本轮只出现一次')).toBeTruthy();
});

it('容量不足时只展示调整入口而不展示开始任务', () => {
  render(
    <ReviewPlanQuestBoard
      model={{
        ...createModel(),
        todayTitle: '当前没有可执行任务',
        todaySummary: '5 张卡至少需要 3 天或每天 20 分钟',
        notice: {
          kind: 'capacity_blocked',
          title: '当前设置无法完成三关',
          description: '请提高每日分钟数或延长训练周期。',
          primaryActionLabel: '调整训练设置',
        },
      }}
      onMissionAction={() => undefined}
      onNoticeAction={() => undefined}
    />
  );
  expect(screen.getByText('当前设置无法完成三关')).toBeTruthy();
  expect(screen.getByRole('button', { name: '调整训练设置' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '开始挑战' })).toBeNull();
});
```

- [ ] **步骤 2：串行运行并确认新增测试失败**

运行任务 1 步骤 2 的命令。预期：找不到到期、共享或容量提示文本。

- [ ] **步骤 3：实现任务列表和提示组件**

`ReviewPlanQuestMissionList`：

- 显示题目、任务类型、推荐原因、预计时长；
- `dueLabel` 和 `sharedPlanLabel` 只在字段存在时显示；
- `aiAvailabilityLabel` 只能作为非阻塞说明；
- 空任务时显示 `todaySummary`，不自行推导“休息”或“等待”。

`ReviewPlanQuestNotice`：

- `stage_unlocked`、`new_due` 使用轻提示；
- `early_settlement`、`season_expired` 使用明确结算动作；
- `capacity_blocked` 禁止出现开始任务动作；
- `provider_unavailable` 保留主线入口，设置只作为恢复动作。

两个组件都必须是纯函数组件，不保存状态。

- [ ] **步骤 4：复测任务 1–2**

运行：

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：全部 PASS。

- [ ] **步骤 5：提交任务 2**

```bash
git add src/renderer/features/reviewPlan/ui/questPreview
git commit -m "feat(review-plan): 补齐关卡任务状态"
```

---

### 任务 3：完善专注会话的冻结与补救 Story

**文件：**

- 创建：`src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticeMissionBanner.tsx`
- 创建：`src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticeMissionBanner.test.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageShell.stories.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageStates.stories.tsx`

- [ ] **步骤 1：先写任务横幅失败测试**

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ReviewPracticeMissionBanner } from '../ReviewPracticeMissionBanner';

afterEach(cleanup);

describe('ReviewPracticeMissionBanner', () => {
  it('明确本轮主任务固定且新任务返回总览后再显示', () => {
    render(
      <ReviewPracticeMissionBanner
        description="本轮主任务固定为 2 张；新到期任务将在返回总览后显示。"
        label="重点突破"
        tone="standard"
      />
    );
    expect(screen.getByText('重点突破')).toBeTruthy();
    expect(screen.getByText(/本轮主任务固定为 2 张/)).toBeTruthy();
  });

  it('把重来追加项明确标为本轮补救', () => {
    render(
      <ReviewPracticeMissionBanner
        description="由上一张选择重来追加；不重复计分，不再次修改 FSRS。"
        label="本轮补救 · 第 3 张"
        tone="reinforcement"
      />
    );
    expect(screen.getByText('本轮补救 · 第 3 张')).toBeTruthy();
  });
});
```

- [ ] **步骤 2：串行运行并确认红灯**

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticeMissionBanner.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：FAIL，组件模块不存在。

- [ ] **步骤 3：实现无状态横幅**

稳定参数如下，所有参数保留中文注释：

```ts
/** 阶段 A 专注任务提示参数。 */
export interface ReviewPracticeMissionBannerProps {
  /** 当前主任务或补救任务的用户可读类型。 */
  label: string;
  /** 队列冻结、FSRS 和积分边界说明。 */
  description: string;
  /** 普通任务、补救任务或模拟挑战的视觉语气。 */
  tone: 'standard' | 'reinforcement' | 'simulation';
}
```

不得修改 `ReviewPracticePageShellProps`；Story 将横幅作为 `children` 的第一项组合，避免阶段 A 提前改变生产页面接口。

- [ ] **步骤 4：增加四个专注 Story**

在 `ReviewPracticePageShell.stories.tsx` 增加：

- `FixedTwoOfTwo`：始终显示 `1/2` 或 `2/2`，说明普通完成不扩张；
- `ReinforcementTwoOfThree`：显示 `2/3` 和“本轮补救”；
- `SimulationChallenge`：显示“模拟通关 · 90 秒 · 结论、证据和权衡”；
- `AiUnavailableMainlineContinues`：显示“AI 复盘不可用，可继续自评并完成任务”。

在 `ReviewPracticePageStates.stories.tsx` 增加 `NewDueAfterSession`，只显示本轮结束后的继续提示，不修改已经完成的总数。

- [ ] **步骤 5：串行复测专注展示**

运行：

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticeMissionBanner.test.tsx src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticePageShell.test.tsx src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticePageState.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：3 个测试文件全部 PASS。

- [ ] **步骤 6：提交任务 3**

```bash
git add src/renderer/features/reviewPlan/ui/practicePage
git commit -m "feat(review-plan): 展示固定队列与本轮补救"
```

---

### 任务 4：建立完整 Story 矩阵并进行视觉门禁验收

**文件：**

- 创建：`src/renderer/features/reviewPlan/ui/questPreview/__storybooks__/reviewPlanQuestPreviewFixtures.ts`
- 创建：`src/renderer/features/reviewPlan/ui/questPreview/__storybooks__/ReviewPlanQuestBoard.stories.tsx`
- 修改：`src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx`

- [ ] **步骤 1：先写 fixture 完整性失败测试**

在 Board 测试中导入并断言 15 个具名 fixture：

```ts
expect(Object.keys(reviewPlanQuestPreviewFixtures).sort()).toEqual([
  'crossPlanIsolation',
  'dueAndStageMission',
  'earlySettlement',
  'fifteenDaySeason',
  'firstStageCompleted',
  'firstStageInProgress',
  'insufficientCapacity',
  'newDueAfterSession',
  'noDueButChallengeAvailable',
  'providerUnavailable',
  'seasonExpired',
  'sevenDaySeason',
  'simulationChallenge',
  'thirtyDaySeason',
  'threeDaySeason',
]);
```

- [ ] **步骤 2：串行运行并确认 fixture 测试失败**

运行任务 2 步骤 4 的命令。预期：fixture 模块不存在。

- [ ] **步骤 3：实现完整 fixture 矩阵**

每个 fixture 必须显式写出三关、今日标题、任务和提示，不在 fixture 工厂中执行业务公式。允许复用仅负责补齐重复视觉字段的 `createQuestPreview`，但每个 Story 的任务数、积分和文案必须在调用处可见。

状态语义固定为：

| Fixture | 必须展示的核心证据 |
| --- | --- |
| `threeDaySeason` | 1/1/1 天推荐节奏、5 张卡、每天容量足够 |
| `sevenDaySeason` | 热身完成、重点突破分散到中段 |
| `fifteenDaySeason` | 相同主线任务、更舒缓的每日投放 |
| `thirtyDaySeason` | 不显示隐藏重复次数，明确可提前通关 |
| `firstStageInProgress` | 第一关任务数和固定积分 |
| `firstStageCompleted` | 第二关解锁且从 0 分开始 |
| `noDueButChallengeAvailable` | 无到期卡仍有“开始挑战” |
| `dueAndStageMission` | 一次练习同时更新 FSRS 和关卡积分 |
| `simulationChallenge` | 原始问题、隐藏参考答案、90 秒固定约束 |
| `newDueAfterSession` | 新到期任务只在返回总览后出现 |
| `earlySettlement` | 三关完成，可立即结算 |
| `seasonExpired` | 到达结束日且主线未完成，可完成、延长或重新规划 |
| `providerUnavailable` | 单卡 AI 不可用，主线按钮仍可用 |
| `crossPlanIsolation` | B 独有卡不出现，共享卡只出现一次 |
| `insufficientCapacity` | 阻止开始，提供调整分钟或天数的动作 |

- [ ] **步骤 4：实现 Storybook 入口**

`ReviewPlanQuestBoard.stories.tsx` 必须：

- `title` 为 `Renderer/ReviewPlan/QuestPreview/ReviewPlanQuestBoard`；
- 使用 `layout: 'fullscreen'` 和现有深色背景；
- 一项 fixture 对应一个具名 Story；
- Story 仅允许用本地 `useState` 演示展开、选择或提示关闭；
- 点击任务只在 Story 内显示“已选择：任务标题”，不得模拟积分增长；
- 不导入 runtime、Facade、Store 或领域服务。

- [ ] **步骤 5：串行运行阶段 A 全部定向测试**

```bash
pnpm exec vitest run src/renderer/features/reviewPlan/ui/questPreview/__test__/ReviewPlanQuestBoard.test.tsx src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticeMissionBanner.test.tsx src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticePageShell.test.tsx src/renderer/features/reviewPlan/ui/practicePage/__test__/ReviewPracticePageState.test.tsx --maxWorkers=1 --minWorkers=1 --no-file-parallelism
```

预期：4 个测试文件全部 PASS。

- [ ] **步骤 6：运行静态门禁**

按顺序运行，禁止并行：

```bash
pnpm exec biome check src/renderer/features/reviewPlan/ui/questPreview src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticeMissionBanner.tsx src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageShell.stories.tsx src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageStates.stories.tsx
pnpm run typecheck
pnpm run lint:structure
git diff --check
```

预期：全部退出码为 0。

- [ ] **步骤 7：构建 Storybook**

```bash
pnpm run storybook:build
```

预期：构建成功，无 TypeScript、Story 索引或资源错误。

- [ ] **步骤 8：启动 Storybook 并进行人工视觉检查**

```bash
pnpm run storybook
```

逐项检查：

1. 用户无需解释即可说出当前关卡、今天做什么和完成后发生什么；
2. 3/7/15/30 天只体现节奏差异，不出现“迁移次数”等抽象参数；
3. 第二关清楚显示 0 分，不继承第一关；
4. 无到期卡时仍有突出且唯一的主动作；
5. `2/2` 和 `2/3` 的变化只由“重来”解释；
6. 模拟通关明确使用原题和 90 秒约束；
7. 容量不足状态没有误导性的“开始”按钮；
8. Provider 不可用不会让主线看起来被禁用；
9. 所有页面符合现有深色、低对比边框、单一强调色和稳定纵向布局；
10. 1280×720 和 1440×900 下无横向溢出、遮挡或布局跳动。

记录产品反馈；任何布局、文案、进度或动作修改都留在阶段 A 内迭代。产品明确确认前，不得开始阶段 B。

- [ ] **步骤 9：提交阶段 A Story**

```bash
git add src/renderer/features/reviewPlan/ui/questPreview src/renderer/features/reviewPlan/ui/practicePage
git commit -m "feat(review-plan): 完善关卡赛季视觉状态"
```

---

## 阶段 A 完成边界

完成本计划只代表：

- Story 中的页面形态和交互文案可以被产品审查；
- 临时 Preview 类型足以承载已展示元素；
- 无状态组件、Story 和定向测试通过；
- 生产应用行为完全没有改变。

以下工作必须等待产品视觉确认，并另写阶段 B 计划：

- 正式 DisplayModel；
- 共享领域类型和全部中文参数注释；
- SQLite 表、迁移和事务；
- 关卡、积分、任务、赛季和 FSRS 业务逻辑；
- mapper、容器、Facade、runtime 和真实页面接线。
