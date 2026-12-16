/** 中文：为账户设置提供服务端驱动的一次性套餐购买状态与操作。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  PurchaseIntentCreated,
  PurchaseIntentSnapshot,
  PurchaseIntentStatus,
  PurchasePlanSummary,
} from 'shared/billing/purchase';

const STATUS_POLL_INTERVAL_MS = 5_000;
const PLAN_ORDER: Record<string, number> = { free: 0, pro: 1, max: 2 };

/** 中文：服务器确认付款后，账户资料刷新的进度状态。 */
export type PurchaseAccountSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'failed';

/** 中文：页面展示的最近一笔订单摘要，状态和金额均来自服务端。 */
export interface PurchaseIntentSummary {
  /** 中文：服务端生成的订单编号。 */
  orderNo: string;
  /** 中文：服务端确认的付款状态。 */
  status: PurchaseIntentStatus;
  /** 中文：服务端计算的应付金额，单位为分；未知时为空。 */
  amountCents: number | null;
  /** 中文：服务端订单过期时间；新建回执未包含时为空。 */
  expiresAt: string | null;
}

/** 中文：账户一次性购买区消费的只读视图状态与用户操作。 */
export interface PlanPurchaseSettingsState {
  /** 中文：由服务端公开套餐目录排序后的展示数据。 */
  plans: PurchasePlanSummary[];
  /** 中文：服务端最近一笔购买订单；不从支付回跳推断状态。 */
  intent: PurchaseIntentSummary | null;
  /** 中文：服务端确认付款后，账户套餐和额度的刷新状态。 */
  accountSyncStatus: PurchaseAccountSyncStatus;
  /** 中文：首次读取套餐和当前订单时的加载状态。 */
  isLoading: boolean;
  /** 中文：当前正在创建订单的套餐 ID。 */
  creatingPlanId: string | null;
  /** 中文：用户主动刷新服务端订单状态时为真。 */
  isRefreshing: boolean;
  /** 中文：读取数据或执行付款操作失败时显示简短提示。 */
  error: 'load' | 'action' | null;
  /** 中文：手动刷新当前账号的订单状态。 */
  refresh: () => Promise<void>;
  /** 中文：提交目标套餐，由服务端计算新购或升档金额。 */
  purchase: (planId: string) => Promise<void>;
  /** 中文：重新请求服务端表单并打开当前待付款订单。 */
  reopenPendingPayment: () => Promise<void>;
}

const sortPlans = (plans: PurchasePlanSummary[]): PurchasePlanSummary[] =>
  [...plans].sort(
    (left, right) =>
      (PLAN_ORDER[left.planId] ?? Number.MAX_SAFE_INTEGER) -
      (PLAN_ORDER[right.planId] ?? Number.MAX_SAFE_INTEGER)
  );

const toSummary = (
  intent: PurchaseIntentCreated | PurchaseIntentSnapshot
): PurchaseIntentSummary => ({
  orderNo: intent.orderNo,
  status: intent.status,
  amountCents: intent.amountCents,
  expiresAt: 'expiresAt' in intent ? intent.expiresAt : null,
});

/** 中文：只通过 preload 计费 API 访问订单，不读取支付宝回跳参数或本地价格。 */
export const usePlanPurchaseSettings = (
  /** 中文：未登录时只读取公开套餐目录，不请求个人订单。 */
  isAuthenticated: boolean,
  /** 中文：服务端确认付款后刷新共享认证资料与账户额度。 */
  onAccountRefresh?: () => void | Promise<void>
): PlanPurchaseSettingsState => {
  const [plans, setPlans] = useState<PurchasePlanSummary[]>([]);
  const [intent, setIntent] = useState<PurchaseIntentSummary | null>(null);
  const [accountSyncStatus, setAccountSyncStatus] =
    useState<PurchaseAccountSyncStatus>('idle');
  const [isLoading, setIsLoading] = useState(true);
  const [creatingPlanId, setCreatingPlanId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<PlanPurchaseSettingsState['error']>(null);
  const requestVersion = useRef(0);
  const refreshInFlight = useRef(false);
  const notifiedApprovedOrder = useRef<string | null>(null);
  const accountSyncStatusRef = useRef<PurchaseAccountSyncStatus>('idle');
  const onAccountRefreshRef = useRef(onAccountRefresh);
  onAccountRefreshRef.current = onAccountRefresh;

  const updateAccountSyncStatus = useCallback(
    (status: PurchaseAccountSyncStatus): void => {
      accountSyncStatusRef.current = status;
      setAccountSyncStatus(status);
    },
    []
  );

  const notifyApprovedOrder = useCallback(
    (nextIntent: PurchaseIntentSummary | null): void => {
      if (nextIntent?.status !== 'APPROVED') return;
      const closePaymentWindow = window.App?.billing?.closePaymentWindow;
      if (closePaymentWindow) {
        void closePaymentWindow().catch(() => undefined);
      }
      if (
        notifiedApprovedOrder.current === nextIntent.orderNo &&
        accountSyncStatusRef.current !== 'failed'
      )
        return;
      notifiedApprovedOrder.current = nextIntent.orderNo;
      const refreshAccount = onAccountRefreshRef.current;
      if (!refreshAccount) {
        updateAccountSyncStatus('idle');
        return;
      }
      updateAccountSyncStatus('syncing');
      void Promise.resolve()
        .then(() => refreshAccount())
        .then(() => updateAccountSyncStatus('synced'))
        .catch(() => updateAccountSyncStatus('failed'));
    },
    [updateAccountSyncStatus]
  );

  const readCurrentIntent =
    useCallback(async (): Promise<PurchaseIntentSummary | null> => {
      if (!isAuthenticated) return null;
      const api = window.App?.billing;
      if (!api) throw new Error('billing_api_unavailable');
      const snapshot = await api.getCurrentIntent();
      const nextIntent = snapshot ? toSummary(snapshot) : null;
      notifyApprovedOrder(nextIntent);
      setIntent(nextIntent);
      return nextIntent;
    }, [isAuthenticated, notifyApprovedOrder]);

  const load = useCallback(async (): Promise<void> => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    setError(null);
    try {
      const api = window.App?.billing;
      if (!api) throw new Error('billing_api_unavailable');
      const [nextPlans, nextIntent] = await Promise.all([
        api.listPlans(),
        isAuthenticated ? api.getCurrentIntent() : Promise.resolve(null),
      ]);
      if (version !== requestVersion.current) return;
      const summary = nextIntent ? toSummary(nextIntent) : null;
      setPlans(sortPlans(nextPlans));
      setIntent(summary);
      notifyApprovedOrder(summary);
    } catch {
      if (version === requestVersion.current) setError('load');
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, [isAuthenticated, notifyApprovedOrder]);

  const refresh = useCallback(async (): Promise<void> => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setIsRefreshing(true);
    setError(null);
    try {
      const nextIntent = await readCurrentIntent();
      setIntent(nextIntent);
    } catch {
      setError('load');
    } finally {
      refreshInFlight.current = false;
      setIsRefreshing(false);
    }
  }, [readCurrentIntent]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  const silentRefresh = useCallback(async (): Promise<void> => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    try {
      await readCurrentIntent();
    } catch {
      // 中文：静默轮询失败不覆盖页面，用户仍可手动刷新查看服务端状态。
    } finally {
      refreshInFlight.current = false;
    }
  }, [readCurrentIntent]);

  useEffect(() => {
    if (!isAuthenticated || intent?.status !== 'PENDING') return;
    const timer = window.setInterval(() => {
      void silentRefresh();
    }, STATUS_POLL_INTERVAL_MS);
    window.addEventListener('focus', silentRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', silentRefresh);
    };
  }, [intent?.status, isAuthenticated, silentRefresh]);

  const purchase = useCallback(
    async (planId: string): Promise<void> => {
      if (!isAuthenticated || creatingPlanId) return;
      setCreatingPlanId(planId);
      setError(null);
      try {
        const api = window.App?.billing;
        if (!api) throw new Error('billing_api_unavailable');
        const created = await api.createIntent({ planId });
        const summary = toSummary(created);
        setIntent(summary);
        notifyApprovedOrder(summary);
        if (created.status === 'PENDING') {
          await api.openPaymentFormForOrder(created.orderNo);
          try {
            const snapshot = await api.getCurrentIntent();
            if (snapshot?.orderNo === created.orderNo) {
              const latest = toSummary(snapshot);
              setIntent(latest);
              notifyApprovedOrder(latest);
            }
          } catch {
            // 中文：付款页已打开时，状态查询失败由后续轮询或手动刷新恢复。
          }
        }
      } catch {
        setError('action');
        try {
          await readCurrentIntent();
        } catch {
          // 中文：冲突恢复也失败时保留操作错误，供用户稍后刷新重试。
        }
      } finally {
        setCreatingPlanId(null);
      }
    },
    [creatingPlanId, isAuthenticated, notifyApprovedOrder, readCurrentIntent]
  );

  const reopenPendingPayment = useCallback(async (): Promise<void> => {
    if (!isAuthenticated || intent?.status !== 'PENDING') return;
    setError(null);
    try {
      const api = window.App?.billing;
      if (!api) throw new Error('billing_api_unavailable');
      await api.openPaymentFormForOrder(intent.orderNo);
    } catch {
      setError('action');
    }
  }, [intent, isAuthenticated]);

  return {
    plans,
    intent,
    accountSyncStatus,
    isLoading,
    creatingPlanId,
    isRefreshing,
    error,
    refresh,
    purchase,
    reopenPendingPayment,
  };
};
