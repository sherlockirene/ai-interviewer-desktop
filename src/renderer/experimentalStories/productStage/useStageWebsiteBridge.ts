// 官网 iframe 的布局与显式探索边界，独立于内部软件镜头协议。
import { useEffect, useRef } from 'react';
import type { StageStep } from './stageTimeline';

interface StageWebsiteBridgeInput {
  /** 仅 Website Story 与官网宿主交换消息。 */
  embedded: boolean;
  /** 当前宿主加载尝试的身份；拒绝迟到旧消息。 */
  runId: string;
  /** 内部正式应用已经准备完成。 */
  ready: boolean;
  /** 把应用的沉浸展开状态同步给官网宿主。 */
  expanded: boolean;
  /** 官网点击画布外区域时收起本地展开态。 */
  setExpanded: (expanded: boolean) => void;
  /** 沿用当前镜头控制器的显式探索动作。 */
  explore: () => void;
  /** 官网叙事章节使用当前镜头控制器定位，不复制场景状态。 */
  choose?: (step: StageStep) => void;
  /** 宿主关闭弹层时立即停止自动导览。 */
  onDismiss?: () => void;
}
/** 同步真实内容高度，只接收同源当前宿主的探索指令。 */
export function useStageWebsiteBridge(input: StageWebsiteBridgeInput) {
  const explore = useRef(input.explore);
  explore.current = input.explore;
  const choose = useRef(input.choose);
  choose.current = input.choose;
  const setExpanded = useRef(input.setExpanded);
  setExpanded.current = input.setExpanded;
  const dismiss = useRef(input.onDismiss);
  dismiss.current = input.onDismiss;
  useEffect(() => {
    if (!input.embedded) return;
    window.parent.postMessage(
      {
        source: 'interviewpod-marketing',
        version: 1,
        runId: input.runId,
        type: 'fullscreen',
        expanded: input.expanded,
      },
      location.origin
    );
  }, [input.embedded, input.expanded, input.runId]);
  useEffect(() => {
    if (!input.embedded) return;
    const send = () => {
      const height = Math.ceil(
        document.querySelector('.ps-page')?.getBoundingClientRect().height ??
          700
      );
      window.parent.postMessage(
        {
          source: 'interviewpod-marketing',
          version: 1,
          runId: input.runId,
          type: input.ready ? 'ready' : 'resize',
          height: Math.min(1800, Math.max(400, height)),
        },
        location.origin
      );
    };
    const receive = (event: MessageEvent) => {
      const value = event.data;
      if (
        event.source !== window.parent ||
        event.origin !== location.origin ||
        !value ||
        value.source !== 'interviewpod-host' ||
        value.version !== 1 ||
        value.runId !== input.runId ||
        !['explore', 'chapter', 'fullscreen'].includes(value.type) ||
        (value.type === 'chapter' &&
          !['overview', 'evidence', 'practice'].includes(value.step)) ||
        (value.type === 'fullscreen' && typeof value.expanded !== 'boolean') ||
        Object.keys(value).some(
          key =>
            ![
              'source',
              'version',
              'runId',
              'type',
              ...(value.type === 'chapter' ? ['step'] : []),
              ...(value.type === 'fullscreen' ? ['expanded'] : []),
            ].includes(key)
        )
      )
        return;
      if (value.type === 'fullscreen') {
        if (!value.expanded) dismiss.current?.();
        setExpanded.current(value.expanded);
      } else if (value.type === 'chapter') choose.current?.(value.step);
      else explore.current();
    };
    const observer = new ResizeObserver(send);
    observer.observe(document.body);
    window.addEventListener('message', receive);
    send();
    return () => {
      observer.disconnect();
      window.removeEventListener('message', receive);
    };
  }, [input.embedded, input.runId, input.ready]);
}
