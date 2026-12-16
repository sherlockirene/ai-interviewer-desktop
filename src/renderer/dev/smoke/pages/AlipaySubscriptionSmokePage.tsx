/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：本机开发环境的订阅验收页，不属于正式购买界面。 */
import {
  ALIPAY_SUBSCRIPTION_PLAN_OPTIONS,
  ALIPAY_SUBSCRIPTION_SMOKE_TEXT as TEXT,
  formatAlipaySubscriptionAmount,
  formatAlipaySubscriptionDate,
} from './alipaySubscriptionSmokeModel';
import { useAlipaySubscriptionSmoke } from './useAlipaySubscriptionSmoke';

export function AlipaySubscriptionSmokePage() {
  const state = useAlipaySubscriptionSmoke();
  const subscription = state.snapshot?.subscription;

  return (
    <section
      className="space-y-4 p-6 text-sm"
      aria-labelledby="subscription-test-title"
    >
      <header className="space-y-1">
        <h2 id="subscription-test-title" className="text-base font-semibold">
          {TEXT.title}
        </h2>
        <p className="text-xs text-muted-foreground">{TEXT.description}</p>
      </header>

      {!state.api ? (
        <p role="alert" className="text-xs text-amber-300">
          {TEXT.localOnly}
        </p>
      ) : state.isCheckingSession ? (
        <output className="text-xs text-muted-foreground">
          {TEXT.checking}
        </output>
      ) : state.isAuthenticated ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-background/40 p-3">
          <span>{TEXT.loggedIn}</span>
          <button
            className="rounded border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
            type="button"
            disabled={state.isBusy}
            onClick={state.handleLogout}
          >
            {TEXT.logout}
          </button>
        </div>
      ) : (
        <form
          className="grid max-w-xl gap-3 rounded-md border border-border/60 bg-background/40 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={state.handleLogin}
        >
          <label className="grid gap-1.5 text-xs text-muted-foreground">
            {TEXT.email}
            <input
              className="rounded border border-border bg-background px-3 py-2 text-sm text-foreground"
              autoComplete="username"
              type="email"
              required
              value={state.email}
              onChange={event => state.setEmail(event.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-xs text-muted-foreground">
            {TEXT.password}
            <input
              className="rounded border border-border bg-background px-3 py-2 text-sm text-foreground"
              autoComplete="current-password"
              type="password"
              required
              value={state.password}
              onChange={event => state.setPassword(event.target.value)}
            />
          </label>
          <button
            className="rounded bg-primary px-3 py-2 text-xs text-primary-foreground disabled:opacity-50"
            type="submit"
            disabled={state.isBusy}
          >
            {state.isBusy ? TEXT.working : TEXT.login}
          </button>
        </form>
      )}

      {state.api && state.isAuthenticated ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-medium">{TEXT.currentSubscription}</h3>
              {subscription ? (
                <div className="mt-1 space-y-1 text-xs text-muted-foreground">
                  <p>
                    {subscription.planId} ·{' '}
                    {formatAlipaySubscriptionAmount(
                      subscription.monthlyAmountCents
                    )}
                  </p>
                  <p>
                    周期至{' '}
                    {formatAlipaySubscriptionDate(
                      subscription.currentPeriodEnd
                    )}
                  </p>
                  {subscription.cancelAtPeriodEnd ? (
                    <p className="text-amber-300">{TEXT.cancelScheduled}</p>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  {state.snapshot ? TEXT.noSubscription : TEXT.checking}
                </p>
              )}
            </div>
            <button
              className="rounded border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
              type="button"
              disabled={state.isBusy}
              onClick={state.refreshSubscription}
            >
              {TEXT.refresh}
            </button>
          </div>

          {subscription ? (
            subscription.cancelAtPeriodEnd ? null : (
              <div className="space-y-2">
                {!state.confirmCancel ? (
                  <button
                    className="rounded border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
                    type="button"
                    disabled={state.isBusy}
                    onClick={() => state.setConfirmCancel(true)}
                  >
                    {TEXT.cancel}
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-400/30 bg-amber-400/5 p-3">
                    <span className="text-xs text-muted-foreground">
                      {TEXT.cancelExplanation}
                    </span>
                    <button
                      className="rounded bg-destructive px-3 py-1.5 text-xs text-destructive-foreground disabled:opacity-50"
                      type="button"
                      disabled={state.isBusy}
                      onClick={state.handleCancel}
                    >
                      {state.isBusy ? TEXT.working : TEXT.confirmCancel}
                    </button>
                    <button
                      className="rounded border border-border px-3 py-1.5 text-xs hover:bg-muted"
                      type="button"
                      disabled={state.isBusy}
                      onClick={() => state.setConfirmCancel(false)}
                    >
                      {TEXT.keepSubscription}
                    </button>
                  </div>
                )}
              </div>
            )
          ) : null}

          {!subscription ? (
            <div className="flex flex-wrap items-end gap-3 border-t border-border/50 pt-4">
              <label className="grid gap-1.5 text-xs text-muted-foreground">
                {TEXT.plan}
                <select
                  className="min-w-48 rounded border border-border bg-background px-3 py-2 text-sm text-foreground"
                  value={state.planId}
                  onChange={event =>
                    state.setPlanId(event.target.value as typeof state.planId)
                  }
                >
                  {ALIPAY_SUBSCRIPTION_PLAN_OPTIONS.map(option => (
                    <option key={option.id} value={option.id}>
                      {option.label} · {option.id}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="rounded bg-primary px-3 py-2 text-xs text-primary-foreground disabled:opacity-50"
                type="button"
                disabled={state.isBusy}
                onClick={state.handleCreateCheckout}
              >
                {state.isBusy ? TEXT.working : TEXT.createCheckout}
              </button>
            </div>
          ) : null}

          {state.snapshot?.pendingCheckout ? (
            <p className="text-xs text-muted-foreground">
              {TEXT.pendingCheckout}：{state.snapshot.pendingCheckout.planId} ·{' '}
              {formatAlipaySubscriptionAmount(
                state.snapshot.pendingCheckout.amountCents
              )}{' '}
              · {state.snapshot.pendingCheckout.points} 积分
              {state.snapshot.pendingCheckout.expiresAt ? (
                <>
                  {' '}
                  · 到期{' '}
                  {formatAlipaySubscriptionDate(
                    state.snapshot.pendingCheckout.expiresAt
                  )}
                </>
              ) : (
                <>
                  {' '}
                  ·{' '}
                  {state.snapshot.pendingCheckout.status === 'CONFIRMING'
                    ? TEXT.waitingProvider
                    : TEXT.pendingExpiryUnknown}
                </>
              )}
            </p>
          ) : null}

          {state.checkout ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-background/40 p-3">
              <div className="text-xs">
                <p className="font-medium">{TEXT.checkoutCreated}</p>
                <p className="mt-1 text-muted-foreground">
                  {state.checkout.planId} ·{' '}
                  {formatAlipaySubscriptionAmount(state.checkout.amountCents)} ·{' '}
                  {state.checkout.points} 积分 · 到期{' '}
                  {formatAlipaySubscriptionDate(state.checkout.expiresAt)}
                </p>
              </div>
              <button
                className="rounded bg-primary px-3 py-2 text-xs text-primary-foreground"
                type="button"
                onClick={state.handleOpenCheckout}
              >
                {TEXT.openCheckout}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {state.error ? (
        <p role="alert" className="text-xs text-[var(--ui-status-error)]">
          {state.error}
        </p>
      ) : null}
    </section>
  );
}
