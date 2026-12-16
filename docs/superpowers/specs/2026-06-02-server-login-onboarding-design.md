# Server 模式登录引导设计

**日期**：2026-06-02
**状态**：设计完成，待实现

## 概述

在 Server 模式的 settings tour 中新增登录引导步骤，作为设置页的第一步。引导用户完成登录操作，以便直接使用 Server 模型（无需配置 API Key，按量计费）。登录成功后自动前进到下一步；未登录时点击 Skip 或 Next 会弹出二次确认。

## 设计决策

### 步骤位置

- **位置**：Server 模式 settings tour 的第一步（在 billing 之前）
- **Server 模式 settings tour**：从 4 步变为 5 步
  1. 登录步骤（新增）→ 2. 账单 → 3. LLM Provider → 4. Embedding Provider → 5. STT Provider
- **BYOK 模式**：不受影响（登录步骤 `mode: 'server'`）

### 登录步骤定义

| 属性 | 值 |
|------|-----|
| target | `data-testid="settings-billing-section"` |
| placement | `'bottom'` |
| shimmer | `data-testid="auth-login-submit-button"` |
| 标题 | `"登录账号"` |
| 描述 | `"登录后可直接使用 Server 模型，无需配置 API Key，按量计费更省心。"` |

- 整个账号区域高亮（与第二步 billing 的高亮区域一致）
- 登录按钮加微光效果（shimmer）
- tooltip 在账号区域下方，指示器指向上方

### 自动前进逻辑

**核心思路**：监听认证状态变化，而非轮询。

**UI 实现**：
- 在 `SettingsPageTour.tsx` 中调用 `useAuthSessionState()` hook 获取认证状态
- 认证状态通过 `state.session.status` 获取，值为 `'anonymous'` | `'authenticated'` | `'expired'` 等
- 当 `state.session.status` 变为 `'authenticated'` 且当前步骤是登录步骤时：
  1. 等待 provider catalog 同步（轮询 `tourContext.textProviders.length > 0`，超时 15 秒）
  2. 调用 `next()` 自动前进到下一步
- 没有超时限制，用户可以按自己的节奏操作

**用户交互流程**：
1. 登录步骤出现，tooltip 显示
2. 用户按自己的节奏填写邮箱/密码，点击登录按钮
3. 登录成功 → 自动等待 provider 同步 → 自动前进到下一步
4. 登录失败 → 表单显示错误，用户可以重试
5. 用户点击 Skip/Next 但未登录 → 弹出二次确认

**边界情况：已登录用户**：
- 如果用户在 settings tour 开始时已登录，跳过登录步骤直接进入 billing 步骤
- 在 `getServerSettingsSteps()` 中根据 `isAuthenticated` 动态决定是否包含登录步骤

### 二次确认机制

**触发条件**：在登录步骤点击 Skip 或 Next 时，检测 `state.session.status !== 'authenticated'`

**确认状态 UI**（在 `SettingsPageTour.tsx` 的 `SettingsTourTooltip` 内实现）：
- 标题：`"确定跳过登录？"`
- 描述：`"登录后订阅即可使用 Server 模型，免去配置 API Key 的繁琐，按实际用量计费。"`
- 按钮：
  - **"返回登录"**（主按钮，高亮）→ 回到登录表单状态
  - **"暂时跳过"**（次按钮，灰色）→ 确认跳过，继续下一步

**实现方式**：在 `SettingsPageTour.tsx` 的 `SettingsTourTooltip` 函数中增加 `confirmState` 状态。当 `onSkip` 或 `onNext` 被触发且未登录时，切换到确认状态。确认状态有自己的标题、描述和按钮布局。用户选择后恢复正常 tooltip 状态。

**注意**：`TourTooltip.tsx` 是主界面 tour 的 tooltip，不涉及 settings tour。确认状态仅在 `SettingsPageTour.tsx` 中实现。

### 未登录时的 Provider 步骤

现有逻辑已处理：
- `resolveDomainDesc` 函数根据 provider 数量返回不同文案
- 0 个 provider 时显示："No LLM providers available yet. Log in to access server providers, or skip this step."
- shimmer target 为 `null`（不显示微光）

无需额外修改。

## 文件变更

### 1. `src/renderer/features/onboarding/settingsTourSteps.ts`

在 `getServerSettingsSteps()` 函数的 steps 数组开头插入登录步骤：

```typescript
// 登录步骤（第一步）
{
  target: '[data-testid="settings-billing-section"]',
  title: TOUR_TEXT.settingsTour.serverLoginTitle,
  content: TOUR_TEXT.settingsTour.serverLoginDesc,
  placement: 'bottom',
  blockTargetInteraction: false,
  skipBeacon: true,
},
```

在 shimmerTargets 数组开头增加：
```typescript
'[data-testid="auth-login-submit-button"]', // 登录按钮 shimmer
```

支持 `isAuthenticated` 参数：如果已登录，不包含登录步骤。

### 2. `src/renderer/features/onboarding/text/tourText.ts`

更新已有文案（line 50-51）：
```typescript
serverLoginTitle: '登录账号',  // 原值: 'Login'
serverLoginDesc: '登录后可直接使用 Server 模型，无需配置 API Key，按量计费更省心。',  // 原值: 'Login first to use Server mode AI services.'
```

新增确认对话框文案：
```typescript
serverLoginConfirmTitle: '确定跳过登录？',
serverLoginConfirmDesc: '登录后订阅即可使用 Server 模型，免去配置 API Key 的繁琐，按实际用量计费。',
serverLoginConfirmBack: '返回登录',
serverLoginConfirmSkip: '暂时跳过',
```

### 3. `src/renderer/features/onboarding/SettingsPageTour.tsx`

主要变更：
- 调用 `useAuthSessionState()` hook 获取认证状态（`state.session.status`）
- 增加登录状态监听：当 `state.session.status` 变为 `'authenticated'` 且当前步骤是登录步骤时，等待 provider 同步后调用 `next()`
- 在 `SettingsTourTooltip` 函数中增加 `confirmState` 状态和确认 UI
- 新增 props：`isAuthenticated`
- 确认状态触发条件：在登录步骤点击 Skip 或 Next 且 `state.session.status !== 'authenticated'`

### 4. `src/renderer/features/interview/MainScreen.view.tsx`

传递 `isAuthenticated` 状态给 `SettingsPageTour` 组件：
- 从 `useAuthSessionState()` 获取 `state.session.status`
- 计算 `isAuthenticated = state.session.status === 'authenticated'`
- 作为 prop 传递给 `SettingsPageTour`

## E2E 测试变更

### 测试文件

`test/e2e/onboarding/onboarding.e2e.spec.ts`（已有文件，需修改）

### 复用测试用户

使用 `ensureTestUsers()` 创建的 `manual_pro_01@example.com`（pro 用户），密码 `password123`。

### 导入 waitForLoggedIn

从 `test/e2e/auth/auth-helpers.ts` 导入 `waitForLoggedIn` 函数（已存在，无需新建）。

### 变更 1：SETTINGS_STEPS 增加登录步骤

在 SETTINGS_STEPS 数组开头插入（所有现有步骤 num +1）：

```typescript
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
  },
},
```

### 变更 2：测试用例调整

- Server 测试：settings tour 步骤数从 4 步变为 5 步
- BYOK 测试：不受影响

### 变更 3：二次确认测试场景

- 登录步骤出现
- 点击 Skip 按钮（未登录状态）
- 断言：tooltip 切换为确认状态
- 点击"暂时跳过"按钮
- 断言：tour 前进到下一步

### 变更 4：登录成功自动前进测试

- 登录步骤出现
- 填写 `manual_pro_01@example.com` / `password123`
- 点击登录提交
- 断言：tour 自动前进到 billing 步骤

### 超时调整

Server 测试超时从 240s 增加到 300s。

## TDD 实现顺序

1. 先写 E2E 测试（测试会失败）
2. 实现 UI 组件变更
3. 运行测试验证
4. 修复测试中的问题
5. 最终确认所有测试通过
