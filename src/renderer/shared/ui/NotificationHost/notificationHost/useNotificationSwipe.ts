// 中文：通知滑动的指针与触控板跟手、撤回及释放判定。
import { useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';

type Gesture = {
  id: string;
  element: HTMLElement;
  distance: number;
  x: number;
  y: number;
  pointerId?: number;
  active: boolean;
};
const THRESHOLD = 140;
const SETTLE_MS = 110;

export function useNotificationSwipe(
  onDismiss: (id: string, element: HTMLElement) => void,
  grouped: boolean
) {
  const current = useRef<Gesture | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressedClick = useRef(false);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const target = (element: HTMLElement) =>
    grouped ? (element.parentElement ?? element) : element;
  const paint = (gesture: Gesture) => {
    const distance = Math.max(0, gesture.distance);
    gesture.distance = distance;
    gesture.element.style.transition = 'none';
    gesture.element.style.transform = `translateX(${distance}px)`;
    gesture.element.style.opacity = String(Math.max(0.5, 1 - distance / 600));
  };
  const settle = (cancelled = false) => {
    const gesture = current.current;
    current.current = null;
    if (!gesture || !gesture.active) return;
    if (!cancelled && gesture.distance >= THRESHOLD) {
      dismissRef.current(gesture.id, gesture.element);
      return;
    }
    gesture.element.style.transition = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches
      ? 'none'
      : 'transform 220ms cubic-bezier(.2,.8,.2,1), opacity 180ms ease';
    gesture.element.style.transform = '';
    gesture.element.style.opacity = '';
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  return {
    onWheel: (event: WheelEvent, element: HTMLElement, id: string) => {
      if (
        (event.target as Element).closest('button') ||
        Math.abs(event.deltaX) <= Math.abs(event.deltaY)
      )
        return;
      if (event.cancelable) event.preventDefault();
      if (timer.current) clearTimeout(timer.current);
      if (
        !current.current ||
        current.current.id !== id ||
        current.current.pointerId !== undefined
      ) {
        settle(true);
        current.current = {
          id,
          element: target(element),
          distance: 0,
          x: 0,
          y: 0,
          active: true,
        };
      }
      // Natural scrolling reports a rightward finger gesture as negative deltaX.
      current.current.distance -= event.deltaX;
      paint(current.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        settle();
      }, SETTLE_MS);
    },
    onPointerDown: (event: PointerEvent<HTMLElement>, id: string) => {
      if (
        event.button !== 0 ||
        (event.target as Element).closest('button') ||
        (event.pointerType === 'mouse' &&
          (event.target as Element).closest('.notification-body'))
      )
        return;
      if (timer.current) clearTimeout(timer.current);
      settle(true);
      current.current = {
        id,
        element: target(event.currentTarget),
        distance: 0,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
        active: false,
      };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const gesture = current.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.active && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        current.current = null;
        return;
      }
      if (!gesture.active && dx > 8 && dx > Math.abs(dy) * 1.2) {
        gesture.active = true;
        suppressedClick.current = true;
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          /* 模拟指针和已结束的手势不具备捕获资格。 */
        }
      }
      if (gesture.active) {
        gesture.distance = dx;
        paint(gesture);
      }
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (current.current?.pointerId === event.pointerId) {
        settle();
        setTimeout(() => {
          suppressedClick.current = false;
        }, 0);
      }
    },
    onPointerCancel: () => {
      settle(true);
      suppressedClick.current = false;
    },
    consumeClick: () => {
      const suppress = suppressedClick.current;
      suppressedClick.current = false;
      return suppress;
    },
  };
}
