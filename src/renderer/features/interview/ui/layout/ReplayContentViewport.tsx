// 主屏导航中保持旧内容只读，避免重绘中间态；不保存历史会话。
import { type ReactNode, useLayoutEffect, useRef } from 'react';

/** 只保留当前显示节点，ready 后立即替换；侧栏与 pending 输入不受影响。 */
export const ReplayContentViewport = ({
  content,
  loading,
}: {
  content: ReactNode;
  loading: boolean;
}) => {
  const committed = useRef<ReactNode>(null);
  useLayoutEffect(() => {
    if (!loading) committed.current = content;
  }, [content, loading]);
  return (
    <div
      className="contents"
      data-replay-content-viewport
      inert={loading || undefined}
    >
      {loading ? (committed.current ?? content) : content}
    </div>
  );
};

/** 不使用平滑滚动，防止途中经过所有图表并触发初始化。 */
export const resetReplayContentScroll = (host: HTMLElement | null) => {
  if (!host) return;
  if (typeof host.scrollTo === 'function') {
    host.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  } else {
    host.scrollTop = 0;
  }
};
