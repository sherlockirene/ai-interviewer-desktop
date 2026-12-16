/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：集中管理订阅沙箱验收页的认证、签约、查询与取消状态。 */
import { type FormEvent, useCallback, useEffect, useState } from 'react';

import type {
  AlipaySubscriptionCheckout,
  AlipaySubscriptionSnapshot,
} from 'shared/billing/alipaySubscription';
import { getAlipaySubscriptionSmokeErrorMessage } from './alipaySubscriptionSmokeModel';

/** 中文：为订阅验收 UI 提供状态和业务动作，不直接持有认证令牌。 */
export const useAlipaySubscriptionSmoke = () => {
  const app = window.App;
  const api = app?.alipaySubscriptionTest;
  const auth = app?.auth;
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [planId, setPlanId] = useState<'free' | 'pro' | 'max'>('free');
  const [snapshot, setSnapshot] = useState<AlipaySubscriptionSnapshot | null>(
    null
  );
  const [checkout, setCheckout] = useState<AlipaySubscriptionCheckout | null>(
    null
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshSubscription = useCallback(async () => {
    if (!api) return;
    setError(null);
    setIsBusy(true);
    try {
      setSnapshot(await api.getMine());
    } catch (requestError) {
      setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
    } finally {
      setIsBusy(false);
    }
  }, [api]);

  useEffect(() => {
    let isMounted = true;
    if (!api || !auth?.getSessionSnapshot) {
      setIsCheckingSession(false);
      return () => {
        isMounted = false;
      };
    }
    void auth
      .getSessionSnapshot()
      .then(session => {
        if (!isMounted) return;
        const authenticated = session.status === 'authenticated';
        setIsAuthenticated(authenticated);
        setIsCheckingSession(false);
        if (authenticated) void refreshSubscription();
      })
      .catch(requestError => {
        if (!isMounted) return;
        setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
        setIsCheckingSession(false);
      });
    return () => {
      isMounted = false;
    };
  }, [api, auth, refreshSubscription]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth?.loginPassword) return;
    setError(null);
    setIsBusy(true);
    try {
      const session = await auth.loginPassword({
        email,
        password,
        rememberSession: false,
      });
      const authenticated = session.status === 'authenticated';
      setIsAuthenticated(authenticated);
      setPassword('');
      if (authenticated) setSnapshot((await api?.getMine()) ?? null);
    } catch (requestError) {
      setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
    } finally {
      setIsBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!auth?.logout) return;
    setError(null);
    setIsBusy(true);
    try {
      await auth.logout();
      setIsAuthenticated(false);
      setSnapshot(null);
      setCheckout(null);
    } catch (requestError) {
      setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateCheckout = async () => {
    if (!api) return;
    setError(null);
    setCheckout(null);
    setIsBusy(true);
    try {
      setCheckout(await api.createCheckout({ planId }));
    } catch (requestError) {
      setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenCheckout = async () => {
    if (!checkout || !app?.external?.openExternal) return;
    try {
      await app.external.openExternal(checkout.checkoutUrl);
    } catch (requestError) {
      setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
    }
  };

  const handleCancel = async () => {
    const subscription = snapshot?.subscription;
    if (!api || !subscription) return;
    setError(null);
    setIsBusy(true);
    try {
      await api.cancelAtPeriodEnd(subscription.id);
      setConfirmCancel(false);
      setSnapshot(await api.getMine());
    } catch (requestError) {
      setError(getAlipaySubscriptionSmokeErrorMessage(requestError));
    } finally {
      setIsBusy(false);
    }
  };

  return {
    api,
    isAuthenticated,
    isCheckingSession,
    isBusy,
    email,
    password,
    planId,
    snapshot,
    checkout,
    confirmCancel,
    error,
    setEmail,
    setPassword,
    setPlanId,
    setConfirmCancel,
    refreshSubscription,
    handleLogin,
    handleLogout,
    handleCreateCheckout,
    handleOpenCheckout,
    handleCancel,
  };
};
