// 中文：设置是独立整页；来源路由保持挂载，避免导航中断运行任务或丢失页面状态。
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useRef,
} from 'react';
import {
  type Location,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';

/** 中文：只提供设置导航状态，不保存任何模型、凭据或业务状态。 */
interface SettingsNavigationContextValue {
  /** 中文：回到保留的来源页面。 */
  returnToSource: () => void;
  /** 中文：供页面引导判断目标是否仍存在。 */
  isSettings: boolean;
}
const SettingsReturnContext =
  createContext<SettingsNavigationContextValue | null>(null);

/** 中文：返回已保留的来源页；直接进入设置或隔离预览时返回主页。 */
export function useSettingsPageReturn() {
  const returnToSource = useContext(SettingsReturnContext);
  const navigate = useNavigate();
  return returnToSource?.returnToSource ?? (() => navigate('/'));
}

/** 中文：隔离组件预览没有导航框架时返回 undefined。 */
export function useSettingsPageActive() {
  return useContext(SettingsReturnContext)?.isSettings;
}

/** 中文：普通页面路由和设置内容由现有页面容器提供，不重复创建业务运行时。 */
interface SettingsPageNavigationFrameProps {
  /** 中文：非设置页的 Route 定义。 */
  children: ReactNode;
  /** 中文：唯一设置容器，离开设置时卸载其表单和订阅。 */
  settings: ReactNode;
}

export function SettingsPageNavigationFrame({
  children,
  settings,
}: SettingsPageNavigationFrameProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isSettings = location.pathname === '/settings';
  /** 中文：仅保留最近非设置页面的位置；设置直达不额外挂载面试页。 */
  const sourceLocation = useRef<Location | null>(null);
  if (!isSettings) sourceLocation.current = location;
  const source = sourceLocation.current;
  const returnToSource = useCallback(() => {
    navigate(
      source
        ? {
            pathname: source.pathname,
            search: source.search,
            hash: source.hash,
          }
        : '/',
      { state: source?.state }
    );
  }, [navigate, source]);

  return (
    <SettingsReturnContext.Provider value={{ returnToSource, isSettings }}>
      <div hidden={isSettings} style={{ height: '100%' }}>
        {source ? <Routes location={source}>{children}</Routes> : null}
      </div>
      {isSettings ? settings : null}
    </SettingsReturnContext.Provider>
  );
}
