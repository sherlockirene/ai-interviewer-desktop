# Server 模式登录引导实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Server 模式 settings tour 中新增登录引导步骤，登录成功后自动前进，未登录时点击 Skip/Next 弹出二次确认。

**Architecture:** 在 `getServerSettingsSteps()` 中插入登录步骤作为第一步，使用 `useAuthSessionState()` 监听认证状态变化实现自动前进，在 `SettingsTourTooltip` 中增加确认状态处理未登录跳过。

**Tech Stack:** React, TypeScript, react-joyride, Zustand (auth store), Playwright E2E

---

## 文件结构

| 文件 | 职责 |
|------|------|
| `src/renderer/features/onboarding/text/tourText.ts` | 更新登录步骤文案 + 新增确认对话框文案 |
| `src/renderer/features/onboarding/settingsTourSteps.ts` | 在 server 模式 steps 中插入登录步骤 |
| `src/renderer/features/onboarding/SettingsPageTour.tsx` | 增加认证状态监听 + 自动前进 + 确认状态 |
| `test/e2e/onboarding/onboarding.e2e.spec.ts` | 增加登录步骤测试 + 二次确认测试 |

---

## Task 1: 更新 tourText 文案

**Files:**
- Modify: `src/renderer/features/onboarding/text/tourText.ts:50-51`

- [ ] **Step 1: 更新已有登录文案**

将 `serverLoginTitle` 和 `serverLoginDesc` 更新为中文营销文案：

```typescript
// line 50-51
serverLoginTitle: '登录账号',
serverLoginDesc: '登录后可直接使用 Server 模型，无需配置 API Key，按量计费更省心。',
```

- [ ] **Step 2: 新增确认对话框文案**

在 `settingsTour` 对象末尾（`byokSelectSttDesc_multi` 之后）新增：

```typescript
serverLoginConfirmTitle: '确定跳过登录？',
serverLoginConfirmDesc: '登录后订阅即可使用 Server 模型，免去配置 API Key 的繁琐，按实际用量计费。',
serverLoginConfirmBack: '返回登录',
serverLoginConfirmSkip: '暂时跳过',
```

- [ ] **Step 3: 验证 i18n proxy 正确加载**

在浏览器控制台检查 `TOUR_TEXT.settingsTour.serverLoginTitle` 返回正确值。

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/onboarding/text/tourText.ts
git commit -m "feat(onboarding): 更新登录步骤文案 + 新增确认对话框文案"
```

---

## Task 2: 在 settingsTourSteps 中插入登录步骤

**Files:**
- Modify: `src/renderer/features/onboarding/settingsTourSteps.ts:63-122`

- [ ] **Step 1: 修改 `getServerSettingsSteps` 函数签名**

增加 `isAuthenticated` 参数：

```typescript
export function getServerSettingsSteps(
  ctx: SettingsTourContext,
  isAuthenticated: boolean = false,
): SettingsTourResult {
```

- [ ] **Step 2: 在 steps 数组开头插入登录步骤**

在 `const steps: Step[] = [` 之后插入：

```typescript
// 登录步骤（第一步，仅未登录时显示）
...(!isAuthenticated ? [{
  target: '[data-testid="settings-billing-section"]',
  title: TOUR_TEXT.settingsTour.serverLoginTitle,
  content: TOUR_TEXT.settingsTour.serverLoginDesc,
  placement: 'bottom' as const,
  blockTargetInteraction: false,
  skipBeacon: true,
}] : []),
```

- [ ] **Step 3: 在 shimmerTargets 数组开头插入登录 shimmer**

```typescript
const shimmerTargets = [
  ...(!isAuthenticated ? ['[data-testid="auth-login-submit-button"]' as string | null] : []),
  null, // billing
  resolveShimmerTarget('text', ctx.textProviders, 'server', ctx.providerSourceByDomain),
  // ...
];
```

- [ ] **Step 4: 更新 `SettingsPageTour.tsx` 中的调用**

在 `SettingsPageTour` 组件中，将 `isAuthenticated` 传递给 `getServerSettingsSteps`：

```typescript
const tourResult: SettingsTourResult = useMemo(
  () => usageMode === 'server'
    ? getServerSettingsSteps(tourContext, isAuthenticated)
    : getByokSettingsSteps(tourContext),
  [usageMode, tourContext, isAuthenticated],
);
```

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/onboarding/settingsTourSteps.ts src/renderer/features/onboarding/SettingsPageTour.tsx
git commit -m "feat(onboarding): 在 server 模式 settings tour 中插入登录步骤"
```

---

## Task 3: 增加认证状态监听和自动前进

**Files:**
- Modify: `src/renderer/features/onboarding/SettingsPageTour.tsx`

- [ ] **Step 1: 导入 `useAuthSessionState`**

```typescript
import { useAuthSessionState } from 'renderer/features/auth';
```

- [ ] **Step 2: 在 `SettingsPageTour` 组件中获取认证状态**

```typescript
const authSession = useAuthSessionState();
const isAuthenticated = authSession.state.session.status === 'authenticated';
```

- [ ] **Step 3: 增加登录成功自动前进逻辑**

在 `useEffect` 中监听认证状态变化：

```typescript
// 登录成功自动前进
useEffect(() => {
  if (!isAuthenticated) return;
  if (usageMode !== 'server') return;

  // 当前步骤是登录步骤（第一步且未登录时的步骤）
  // 检查当前 step 的 target 是否是 billing section
  const currentStep = steps[stepIndex];
  if (!currentStep || currentStep.target !== '[data-testid="settings-billing-section"]') return;

  // 等待 provider catalog 同步后自动前进
  const waitForSync = async () => {
    const timeout = 15_000;
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (tourContext.textProviders.length > 0) break;
      await new Promise(r => setTimeout(r, 500));
    }
    setStepIndex(prev => Math.min(prev + 1, steps.length - 1));
  };
  waitForSync();
}, [isAuthenticated, usageMode, stepIndex, steps, tourContext.textProviders.length]);
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/onboarding/SettingsPageTour.tsx
git commit -m "feat(onboarding): 增加登录成功自动前进逻辑"
```

---

## Task 4: 增加二次确认状态

**Files:**
- Modify: `src/renderer/features/onboarding/SettingsPageTour.tsx`

- [ ] **Step 1: 在 `SettingsTourTooltip` 中增加确认状态**

修改 `SettingsTourTooltip` 函数签名，增加确认相关 props：

```typescript
function SettingsTourTooltip({
  step,
  index,
  isLastStep: _isLastStep,
  size: _size,
  backProps,
  closeProps: _closeProps,
  controls: _controls,
  primaryProps,
  skipProps,
  tooltipProps,
  onPrev,
  totalSteps,
  // 新增 props
  isAuthenticated,
  onConfirmSkip,
  onConfirmBack,
}: TooltipRenderProps & {
  onPrev: () => void;
  totalSteps: number;
  isAuthenticated: boolean;
  onConfirmSkip: () => void;
  onConfirmBack: () => void;
}) {
```

- [ ] **Step 2: 增加确认状态 UI**

在 `SettingsTourTooltip` 中增加确认状态渲染逻辑：

```typescript
const [confirmState, setConfirmState] = useState(false);

// 当点击 Skip 或 Next 且未登录时，切换到确认状态
const handleSkipOrNext = useCallback((originalOnClick: () => void) => {
  if (!isAuthenticated && step.target === '[data-testid="settings-billing-section"]') {
    setConfirmState(true);
    return;
  }
  originalOnClick();
}, [isAuthenticated, step.target]);

if (confirmState) {
  return (
    <div className="rounded-xl bg-zinc-800 p-5 shadow-xl max-w-sm" {...tooltipProps}>
      <h3 className="text-base font-semibold text-zinc-100 mb-2">
        {TOUR_TEXT.settingsTour.serverLoginConfirmTitle}
      </h3>
      <div className="text-sm text-zinc-300 leading-relaxed mb-4">
        {TOUR_TEXT.settingsTour.serverLoginConfirmDesc}
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          onClick={() => {
            setConfirmState(false);
            onConfirmSkip();
          }}
          className="text-xs text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
        >
          {TOUR_TEXT.settingsTour.serverLoginConfirmSkip}
        </button>
        <button
          onClick={() => {
            setConfirmState(false);
            onConfirmBack();
          }}
          className="bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium rounded-lg px-4 py-2 transition cursor-pointer"
        >
          {TOUR_TEXT.settingsTour.serverLoginConfirmBack}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: 修改 Skip 和 Next 按钮的 onClick**

将 `skipProps` 和 `primaryProps` 的 `onClick` 包装为 `handleSkipOrNext`：

```typescript
<button
  {...skipProps}
  onClick={() => handleSkipOrNext(skipProps.onClick)}
  className="text-xs text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
>
  {TOUR_TEXT.steps.skip}
</button>
// ... Next 按钮类似
```

- [ ] **Step 4: 在 `SettingsPageTour` 中传递确认 props**

```typescript
const tooltipComponent = useCallback(
  (props: TooltipRenderProps) => (
    <SettingsTourTooltip
      {...props}
      onPrev={handlePrev}
      totalSteps={steps.length}
      isAuthenticated={isAuthenticated}
      onConfirmSkip={onSkip}
      onConfirmBack={() => {/* 回到登录步骤，保持 stepIndex 不变 */}}
    />
  ),
  [handlePrev, steps.length, isAuthenticated, onSkip]
);
```

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/onboarding/SettingsPageTour.tsx
git commit -m "feat(onboarding): 增加登录步骤二次确认状态"
```

---

## Task 5: E2E 测试 - 增加登录步骤到 SETTINGS_STEPS

**Files:**
- Modify: `test/e2e/onboarding/onboarding.e2e.spec.ts`

- [ ] **Step 1: 导入 `waitForLoggedIn`**

在文件顶部增加导入：

```typescript
import { waitForLoggedIn } from '../auth/auth-helpers';
```

- [ ] **Step 2: 在 SETTINGS_STEPS 数组开头插入登录步骤**

在现有 SETTINGS_STEPS 定义之前插入：

```typescript
const SETTINGS_STEPS: StepDef[] = [
  // 登录步骤（server 模式）
  {
    num: 0,
    target: 'settings-billing-section',
    mode: 'server',
    placement: 'bottom',
    shimmerTestId: 'auth-login-submit-button',
    assert: async (page) => {
      await expect(page.locator('[data-testid="auth-login-email-input"]')).toBeVisible();
      await expect(page.locator('[data-testid="auth-login-password-input"]')).toBeVisible();
      await expect(page.locator('[data-testid="auth-login-submit-button"]')).toBeVisible();
    },
    afterClick: async (page) => {
      await page.fill('[data-testid="auth-login-email-input"]', 'manual_pro_01@example.com');
      await page.fill('[data-testid="auth-login-password-input"]', 'password123');
      await page.locator('[data-testid="auth-login-submit-button"]').click();
      await waitForLoggedIn(page);
      // 等待 tour 自动前进由引擎处理
      await page.waitForTimeout(delayMs(2000));
    },
  },
  // 原有步骤（num 全部 +1）
  { num: 1, target: 'settings-billing-section', placement: 'top' },
  // ... 其他步骤
];
```

- [ ] **Step 3: 更新现有步骤的 num**

将所有原有步骤的 `num` 值 +1（文档用途，不影响逻辑）。

- [ ] **Step 4: Commit**

```bash
git add test/e2e/onboarding/onboarding.e2e.spec.ts
git commit -m "test(onboarding): E2E 增加登录步骤到 SETTINGS_STEPS"
```

---

## Task 6: E2E 测试 - 增加二次确认测试场景

**Files:**
- Modify: `test/e2e/onboarding/onboarding.e2e.spec.ts`

- [ ] **Step 1: 在 Server 测试中增加二次确认子场景**

在 Server 全流程测试中，settings tour 部分增加：

```typescript
// 二次确认测试：点击 Skip 但未登录
await test.step('Login step: skip confirmation', async () => {
  // 等待登录步骤出现
  await waitForTooltip(page);

  // 点击 Skip 按钮
  const skipBtn = getSkipButton(page);
  await skipBtn.click({ force: true });

  // 断言：确认状态出现
  await expect(page.locator('text=确定跳过登录？')).toBeVisible({ timeout: UI_TIMEOUT });

  // 点击"暂时跳过"
  await page.locator('text=暂时跳过').click();

  // 断言：tour 前进到下一步（billing）
  await page.waitForTimeout(delayMs(1000));
});
```

- [ ] **Step 2: 更新 step counter 断言**

由于新增了登录步骤，settings tour 的 step counter 从 "1 / 4" 变为 "1 / 5"（server 模式）。

- [ ] **Step 3: Commit**

```bash
git add test/e2e/onboarding/onboarding.e2e.spec.ts
git commit -m "test(onboarding): E2E 增加登录二次确认测试场景"
```

---

## Task 7: 运行测试验证

- [ ] **Step 1: 运行 Server 全流程测试**

```bash
AI_INTERVIEWER_ROOT=./ai-interviewer/.worktrees/onboarding-sample-data \
  npx playwright test test/e2e/onboarding/onboarding.e2e.spec.ts -g "Server: full flow"
```

- [ ] **Step 2: 运行 BYOK 全流程测试（确认不受影响）**

```bash
AI_INTERVIEWER_ROOT=./ai-interviewer/.worktrees/onboarding-sample-data \
  npx playwright test test/e2e/onboarding/onboarding.e2e.spec.ts -g "BYOK: full flow"
```

- [ ] **Step 3: 修复测试中的问题**

根据测试结果修复问题，确保所有测试通过。

- [ ] **Step 4: 最终 Commit**

```bash
git add -A
git commit -m "fix(onboarding): 修复测试问题，确保登录引导功能完整"
```

---

## 验收标准

1. Server 模式 settings tour 第一步显示登录引导
2. 登录成功后自动前进到 billing 步骤
3. 未登录时点击 Skip 弹出二次确认
4. 二次确认中点击"返回登录"回到登录表单
5. 二次确认中点击"暂时跳过"继续下一步
6. BYOK 模式不受影响
7. 所有 E2E 测试通过
