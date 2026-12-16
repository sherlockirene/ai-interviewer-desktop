// 导航作用域只控制图表调度，不保存会话或卡片数据。
import { type ReactNode, createContext, useContext, useMemo } from 'react';

interface ChartViewportState {
  navigationKey?: string | null;
  suspended: boolean;
}
const Context = createContext<ChartViewportState>({ suspended: false });

/** 主屏切换中暂停绘图；新会话需重新计算图表与视口的相交状态。 */
export const ChartViewportScope = ({
  navigationKey,
  suspended,
  children,
}: ChartViewportState & { children: ReactNode }) => {
  const value = useMemo(
    () => ({ navigationKey, suspended }),
    [navigationKey, suspended]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
};

/** 图表读取离它最近的导航作用域；独立 Story 默认正常绘制。 */
export const useChartViewportScope = () => useContext(Context);
