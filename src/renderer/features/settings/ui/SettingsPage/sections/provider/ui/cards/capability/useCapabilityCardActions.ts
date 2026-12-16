/** 中文：仅管理展示层等待与失败，不改变业务选择或执行领域副作用。 */
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type {
  CapabilityCardIntent,
  CapabilityCardProps,
} from './capabilityCardTypes';

/** 中文：嵌套字段和菜单共享正在执行的动作，避免重复提交。 */
export const CapabilityPendingContext = createContext<ReadonlySet<string>>(
  new Set()
);
export const useCapabilityPending = () => useContext(CapabilityPendingContext);

/** 中文：每个卡片身份由带 key 的展示边界隔离，迟到结果不会污染新目标。 */
export function useCapabilityCardActions({
  view,
  copy,
  onIntent,
}: CapabilityCardProps) {
  const locks = useRef(new Set<string>());
  const mounted = useRef(true);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string>();
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const dispatch = (intent: CapabilityCardIntent) => {
    const identity = intent.type === 'action' ? intent.actionId : intent.type;
    if (locks.current.has(identity)) return;
    locks.current.add(identity);
    setError(undefined);
    setPending(new Set(locks.current));
    const finish = () => {
      locks.current.delete(identity);
      if (mounted.current) setPending(new Set(locks.current));
    };
    const fail = () => {
      if (!mounted.current) return;
      const actions = [
        ...(view.menuActions ?? []),
        ...(view.footerActions ?? []),
        ...view.fields.flatMap(field => field.actions ?? []),
        ...(view.access.credential?.actions ?? []),
        ...(view.access.deployment?.actions ?? []),
        ...(view.access.authorization?.action
          ? [view.access.authorization.action]
          : []),
        ...(view.voice?.preview ? [view.voice.preview] : []),
        ...(view.voice?.field.actions ?? []),
      ];
      setError(
        actions.find(action => action.id === identity)?.failureMessage ??
          copy.actionFailed
      );
    };
    try {
      const result = onIntent(intent);
      if (result && typeof result.then === 'function') {
        void result.catch(fail).finally(finish);
      } else finish();
    } catch {
      fail();
      finish();
    }
  };
  return { dispatch, pending, error };
}
