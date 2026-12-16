// 共享弹层宿主：局部主题通过 React 上下文继承，不查询其他主题节点。
import { createContext } from 'react';

/** undefined 表示旧页面；null 表示主题宿主尚未挂载，暂不向 body 泄漏弹层。 */
export const ThemePortalHostContext = createContext<
  HTMLDivElement | null | undefined
>(undefined);
