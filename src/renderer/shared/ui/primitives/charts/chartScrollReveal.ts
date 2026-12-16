// 使用真实主滚动容器的原生时间轴，让显现进度随滚动位置变化。
interface ScrollTimelineConstructor {
  new (options: { source: Element; axis: 'block' }): AnimationTimeline;
}

interface RangedAnimation extends Animation {
  rangeStart: string;
  rangeEnd: string;
}

/** 图表布局变化时刷新范围；滚动逐帧由浏览器负责，不调用 React。 */
export interface ChartScrollRevealBinding {
  refresh: () => void;
  dispose: () => void;
}

const REVEAL_FRAMES: Keyframe[] = [
  { opacity: 0, transform: 'translateY(32px)' },
  { offset: 0.5, opacity: 0.35, transform: 'translateY(14px)' },
  { opacity: 1, transform: 'translateY(0)' },
];

const readTranslateY = (element: HTMLElement) => {
  const transform =
    element.ownerDocument.defaultView?.getComputedStyle(element).transform;
  if (!transform || transform === 'none') return 0;
  const matrix3d = transform.match(/^matrix3d\((.+)\)$/);
  if (matrix3d) return Number(matrix3d[1].split(',')[13]) || 0;
  const matrix2d = transform.match(/^matrix\((.+)\)$/);
  if (matrix2d) return Number(matrix2d[1].split(',')[5]) || 0;
  return 0;
};

const readRange = (
  source: HTMLElement,
  track: HTMLElement,
  layoutTarget: boolean
) => {
  const bounds = source.getBoundingClientRect();
  const isDocument = source === source.ownerDocument.scrollingElement;
  const scale = isDocument
    ? 1
    : bounds.height / (source.offsetHeight || 1) || 1;
  const viewportTop = isDocument ? 0 : bounds.top + source.clientTop * scale;
  // 优先读取稳定占位；正式卡片没有额外包装时，扣除自身显现位移。
  const top =
    source.scrollTop +
    (track.getBoundingClientRect().top -
      viewportTop -
      (layoutTarget ? readTranslateY(track) * scale : 0)) /
      scale;
  // 不在底边外完成动画：顶部进入视口 8% 后开始，行至视口 45% 处完成。
  // 这样渐显发生在用户真正看得见的区域，且小图不会瞬间走完整段。
  const start = top - source.clientHeight * 0.92;
  // 页面末尾也要走完显现，避免最后一张图无法滚到正常结束位置。
  const end = Math.min(
    start + source.clientHeight * 0.47,
    source.scrollHeight - source.clientHeight
  );
  const span = Math.max(1, end - start);
  return { start, span };
};

interface FallbackSample {
  refresh: () => void;
  sample: (scrollTop: number) => (() => void) | null;
}

interface FallbackRoot {
  samples: Set<FallbackSample>;
  schedule: () => void;
  stop: () => void;
}

const fallbackRoots = new WeakMap<HTMLElement, FallbackRoot>();

/** 旧浏览器每个滚动容器共享一个 passive 监听和一帧调度。 */
const subscribeFallback = (source: HTMLElement, sample: FallbackSample) => {
  let controller = fallbackRoots.get(source);
  if (!controller) {
    const view = source.ownerDocument.defaultView as Window;
    const target =
      source === source.ownerDocument.scrollingElement ? view : source;
    const samples = new Set<FallbackSample>();
    let frame: number | undefined;
    const schedule = () => {
      if (frame !== undefined) return;
      frame = view.requestAnimationFrame(() => {
        frame = undefined;
        const scrollTop = source.scrollTop;
        const writes: (() => void)[] = [];
        for (const binding of samples) {
          const write = binding.sample(scrollTop);
          if (write) writes.push(write);
        }
        for (const write of writes) write();
      });
    };
    const resize = () => {
      for (const binding of samples) binding.refresh();
      schedule();
    };
    target.addEventListener('scroll', schedule, { passive: true });
    view.addEventListener('resize', resize, { passive: true });
    controller = {
      samples,
      schedule,
      stop: () => {
        target.removeEventListener('scroll', schedule);
        view.removeEventListener('resize', resize);
        if (frame !== undefined) view.cancelAnimationFrame(frame);
      },
    };
    fallbackRoots.set(source, controller);
  }
  const current = controller;
  current.samples.add(sample);
  current.schedule();
  return {
    schedule: current.schedule,
    dispose: () => {
      current.samples.delete(sample);
      if (current.samples.size) return;
      current.stop();
      fallbackRoots.delete(source);
    },
  };
};

const attachFallback = (
  host: HTMLElement,
  source: HTMLElement,
  track: HTMLElement,
  layoutTarget: boolean
) => {
  const animation = host.animate(REVEAL_FRAMES, {
    duration: 1000,
    fill: 'both',
  });
  animation.pause();
  host.setAttribute('data-chart-scroll-driven', '');
  let range = readRange(source, track, layoutTarget);
  let previous = Number.NaN;
  const subscription = subscribeFallback(source, {
    refresh: () => {
      range = readRange(source, track, layoutTarget);
    },
    sample: scrollTop => {
      const progress = Math.max(
        0,
        Math.min(1, (scrollTop - range.start) / range.span)
      );
      if (progress === previous) return null;
      previous = progress;
      // 更新暂停动画的时间，不写 style 属性，避免触发图表主题观察器。
      return () => {
        animation.currentTime = progress * 1000;
      };
    },
  });
  return {
    refresh: () => {
      range = readRange(source, track, layoutTarget);
      subscription.schedule();
    },
    dispose: () => {
      subscription.dispose();
      animation.cancel();
      host.removeAttribute('data-chart-scroll-driven');
    },
  };
};

/** 指定实际滚动源，避免卡片 overflow:hidden 被误识别为滚动容器。 */
export const attachChartScrollReveal = (
  host: HTMLElement,
  options: { layoutTarget?: boolean } = {}
): ChartScrollRevealBinding | null => {
  const document = host.ownerDocument;
  const view = document.defaultView as
    | (Window & { ScrollTimeline?: ScrollTimelineConstructor })
    | null;
  const source =
    host.closest<HTMLElement>('[data-chart-viewport-root]') ??
    (document.scrollingElement as HTMLElement | null);
  const layoutTarget = options.layoutTarget ?? false;
  const track = layoutTarget ? host : host.parentElement;
  if (
    !view ||
    typeof host.animate !== 'function' ||
    !source ||
    !track ||
    source.scrollHeight <= source.clientHeight
  )
    return null;

  let activeAnimation: Animation | undefined;
  try {
    if (!view.ScrollTimeline)
      return attachFallback(host, source, track, layoutTarget);
    const timeline = new view.ScrollTimeline({ source, axis: 'block' });
    const options: KeyframeAnimationOptions & {
      timeline: AnimationTimeline;
      rangeStart: string;
      rangeEnd: string;
    } = {
      timeline,
      fill: 'both',
      rangeStart: '0px',
      rangeEnd: '1px',
    };
    const animation = host.animate(REVEAL_FRAMES, options) as RangedAnimation;
    activeAnimation = animation;
    host.setAttribute('data-chart-scroll-driven', '');
    const refresh = () => {
      if (source.clientHeight <= 0) return;
      const { start, span } = readRange(source, track, layoutTarget);
      animation.rangeStart = `${start}px`;
      animation.rangeEnd = `${start + span}px`;
    };
    refresh();
    return {
      refresh,
      dispose: () => {
        animation.cancel();
        host.removeAttribute('data-chart-scroll-driven');
      },
    };
  } catch {
    // 个别宿主缺少范围偏移能力，改用共享帧调度保持相同的滚动语义。
    activeAnimation?.cancel();
    host.removeAttribute('data-chart-scroll-driven');
    try {
      return attachFallback(host, source, track, layoutTarget);
    } catch {
      return null;
    }
  }
};
