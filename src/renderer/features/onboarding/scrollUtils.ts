/**
 * Scroll the target element into view with margin for tooltip space.
 *
 * - If the element is in the main content scroll container, uses manual
 *   scrollTop calculation with MutationObserver for layout shifts.
 * - Otherwise, uses scrollIntoView({ block: 'nearest' }) as fallback.
 */
export function scrollTargetIntoView(selector: string, delay = 50, margin = 0): void {
  const startTime = Date.now();
  const maxWait = 2000;

  const doScroll = () => {
    const el = document.querySelector(selector) as HTMLElement | null;
    if (!el) return;

    const mainContainer = document.querySelector(
      '[data-testid="main-shell-content-scroll"]'
    ) as HTMLElement | null;

    if (mainContainer?.contains(el)) {
      // Main content: manual scroll with margin
      const FLOATER_OFFSET = 36;
      const totalMargin = margin + FLOATER_OFFSET;
      const elOffsetTop = getElementOffsetInContainer(el, mainContainer);
      const elHeight = el.offsetHeight;
      const visibleHeight = mainContainer.clientHeight;
      const maxBottom = window.innerHeight - totalMargin;

      const containerTopInViewport = mainContainer.getBoundingClientRect().top;
      const elTopInViewport = containerTopInViewport + (elOffsetTop - mainContainer.scrollTop);
      const elBottomInViewport = elTopInViewport + elHeight;

      if (elTopInViewport >= 0 && elBottomInViewport <= maxBottom) return;

      const effectiveHeight = visibleHeight - totalMargin;
      const targetScrollTop = elOffsetTop - Math.max(0, (effectiveHeight - elHeight) / 2);
      mainContainer.scrollTop = Math.max(0, targetScrollTop);
    } else {
      // Settings page or other: center the element in the viewport
      const rect = el.getBoundingClientRect();
      const centerY = rect.top + rect.height / 2;
      if (centerY >= window.innerHeight * 0.2 && centerY <= window.innerHeight * 0.8) return;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  };

  const tryScroll = () => {
    const el = document.querySelector(selector);
    if (!el || el.getBoundingClientRect().height < 1) {
      if (Date.now() - startTime < maxWait) {
        requestAnimationFrame(tryScroll);
      }
      return;
    }

    doScroll();

    // Re-check after layout shifts (main content only)
    const mainContainer = document.querySelector(
      '[data-testid="main-shell-content-scroll"]'
    ) as HTMLElement | null;
    if (mainContainer?.contains(el)) {
      let debounceTimer: ReturnType<typeof setTimeout>;
      const observer = new MutationObserver(() => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(doScroll, 50);
      });
      observer.observe(mainContainer, { childList: true, subtree: true, attributes: true });
      setTimeout(() => observer.disconnect(), 2000);
    }
  };

  setTimeout(() => requestAnimationFrame(tryScroll), delay);
}

/** Get element's top offset relative to a scroll container. */
function getElementOffsetInContainer(el: HTMLElement, container: HTMLElement): number {
  let offset = 0;
  let current: HTMLElement | null = el;
  while (current && current !== container) {
    offset += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  return offset;
}
