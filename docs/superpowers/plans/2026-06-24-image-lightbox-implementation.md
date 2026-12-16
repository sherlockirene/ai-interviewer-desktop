# 面试图片 Lightbox 实施计划

> **供执行代理使用：** 必须使用 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans`，严格按任务顺序执行。所有步骤使用复选框跟踪。

**目标：** 为 pending question 截图缩略图和 QA 当前图片增加共用的窗口内 Lightbox，支持适配窗口、比例显示、分级缩放、1:1、滚动、拖拽和多图切换。

**架构：** 在 renderer 共享 UI 中新增 `ImageLightbox`，使用 `ImageViewport` 和 `useImageViewport` 隔离几何计算与拖拽滚动。两个业务入口只维护打开状态和初始索引，不修改 `InterviewViewState`，也不进入 main/preload。

**技术栈：** React 19、TypeScript、Tailwind CSS、react-i18next、Vitest/jsdom、Storybook、Biome。

---

## 文件结构

新增文件：

- `src/renderer/shared/ui/ImageLightbox/ImageLightbox.tsx`：Lightbox 外壳、键盘、多图导航、焦点和错误状态。
- `src/renderer/shared/ui/ImageLightbox/ImageViewport.tsx`：图片视口、尺寸测量、滚动和指针事件绑定。
- `src/renderer/shared/ui/ImageLightbox/useImageViewport.ts`：适配、缩放档位和拖拽状态。
- `src/renderer/shared/ui/ImageLightbox/imageViewportMath.ts`：纯函数形式的缩放计算。
- `src/renderer/shared/ui/ImageLightbox/imageSource.ts`：统一图片地址转换。
- `src/renderer/shared/ui/ImageLightbox/index.ts`：唯一公开入口。
- `src/renderer/shared/ui/ImageLightbox/__test__/*.test.ts(x)`：共享组件测试。
- `src/renderer/shared/ui/ImageLightbox/__storybooks__/ImageLightbox.stories.tsx`：单图、多图、大图、1:1 溢出和错误态。

修改文件：

- `src/renderer/shared/ui/index.ts`：导出 Lightbox。
- `src/renderer/features/interview/ui/answerArea/ImagePreview.tsx`：主图单击打开并复用地址转换。
- `src/renderer/features/interview/ui/answerArea/__test__/ImagePreview.test.tsx`：QA 集成测试。
- `src/renderer/features/interview/ui/PendingQuestionPanel.tsx`：截图按钮化并打开 Lightbox。
- `src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.screenshot.test.tsx`：pending 集成与冒泡回归测试。
- `src/locales/en/interview.json`、`src/locales/zh-CN/interview.json`：预览文案。
- `src/locales/__test__/interview.updateKeys.test.ts`：中英文键一致性继续通过。

## Task 1：图片地址与缩放纯函数

**Files:**

- Create: `src/renderer/shared/ui/ImageLightbox/imageSource.ts`
- Create: `src/renderer/shared/ui/ImageLightbox/imageViewportMath.ts`
- Test: `src/renderer/shared/ui/ImageLightbox/__test__/imageSource.test.ts`
- Test: `src/renderer/shared/ui/ImageLightbox/__test__/imageViewportMath.test.ts`

- [ ] **Step 1：先写图片地址转换失败测试**

```ts
import { describe, expect, it } from 'vitest';
import { normalizeImageSource } from '../imageSource';

describe('normalizeImageSource', () => {
  it.each([
    'data:image/png;base64,abc',
    'app://screenshots/session/a.png',
    'blob:http://localhost/image-id',
  ])('保持已带协议的地址不变：%s', source => {
    expect(normalizeImageSource(source)).toBe(source);
  });

  it('将普通本地路径转换为 file URL', () => {
    expect(normalizeImageSource('/tmp/a b.png')).toBe(
      'file:///tmp/a%20b.png'
    );
  });
});
```

- [ ] **Step 2：运行测试并确认红灯**

Run:

```bash
pnpm vitest --run src/renderer/shared/ui/ImageLightbox/__test__/imageSource.test.ts
```

Expected: FAIL，提示无法解析 `../imageSource`。

- [ ] **Step 3：实现地址转换**

```ts
// 统一 renderer 图片来源，避免各图片组件重复处理协议。
const PRESERVED_SCHEMES = ['data:', 'app:', 'blob:', 'file:'];

export function normalizeImageSource(source: string): string {
  if (PRESERVED_SCHEMES.some(scheme => source.startsWith(scheme))) {
    return source;
  }
  return `file://${encodeURI(source)}`;
}
```

- [ ] **Step 4：写缩放计算失败测试**

```ts
import { describe, expect, it } from 'vitest';
import {
  calculateFitScale,
  clampScale,
  stepScale,
} from '../imageViewportMath';

describe('imageViewportMath', () => {
  it('大图按视口等比例缩小', () => {
    expect(calculateFitScale(2000, 1000, 1000, 700)).toBe(0.5);
  });

  it('小图不被放大', () => {
    expect(calculateFitScale(400, 300, 1000, 700)).toBe(1);
  });

  it('无效尺寸回退到 100%', () => {
    expect(calculateFitScale(0, 300, 1000, 700)).toBe(1);
  });

  it('缩放档位限制在 25%-400%', () => {
    expect(clampScale(0.1)).toBe(0.25);
    expect(clampScale(5)).toBe(4);
    expect(stepScale(1, 1)).toBe(1.25);
    expect(stepScale(1, -1)).toBe(0.75);
  });
});
```

- [ ] **Step 5：运行测试并确认红灯**

Run:

```bash
pnpm vitest --run src/renderer/shared/ui/ImageLightbox/__test__/imageViewportMath.test.ts
```

Expected: FAIL，提示无法解析 `../imageViewportMath`。

- [ ] **Step 6：实现缩放纯函数**

```ts
// 图片预览缩放边界和步长。
export const MIN_IMAGE_SCALE = 0.25;
export const MAX_IMAGE_SCALE = 4;
export const IMAGE_SCALE_STEP = 0.25;

export function clampScale(scale: number): number {
  return Math.min(MAX_IMAGE_SCALE, Math.max(MIN_IMAGE_SCALE, scale));
}

export function calculateFitScale(
  naturalWidth: number,
  naturalHeight: number,
  viewportWidth: number,
  viewportHeight: number
): number {
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return 1;
  }
  return Math.min(
    1,
    viewportWidth / naturalWidth,
    viewportHeight / naturalHeight
  );
}

export function stepScale(scale: number, direction: -1 | 1): number {
  return clampScale(scale + direction * IMAGE_SCALE_STEP);
}
```

- [ ] **Step 7：运行两个测试并确认绿灯**

Run:

```bash
pnpm vitest --run \
  src/renderer/shared/ui/ImageLightbox/__test__/imageSource.test.ts \
  src/renderer/shared/ui/ImageLightbox/__test__/imageViewportMath.test.ts
```

Expected: PASS。

- [ ] **Step 8：提交 Task 1**

```bash
git add src/renderer/shared/ui/ImageLightbox
git commit -m "feat(image-preview): 增加图片地址与缩放计算"
```

## Task 2：图片视口 Hook 与拖拽滚动

**Files:**

- Create: `src/renderer/shared/ui/ImageLightbox/useImageViewport.ts`
- Create: `src/renderer/shared/ui/ImageLightbox/ImageViewport.tsx`
- Test: `src/renderer/shared/ui/ImageLightbox/__test__/ImageViewport.test.tsx`

- [ ] **Step 1：写视口行为失败测试**

测试中用 `Object.defineProperties` 固定视口尺寸，并直接触发图片 `load`：

```tsx
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageViewport } from '../ImageViewport';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

function renderViewport() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(
      <ImageViewport
        source="data:image/png;base64,abc"
        alt="图片 1"
        imageKey="image-1"
        onLoadError={vi.fn()}
      />
    );
  });
  const viewport = container.querySelector(
    '[data-testid="image-lightbox-viewport"]'
  ) as HTMLDivElement;
  const image = container.querySelector('img') as HTMLImageElement;
  Object.defineProperties(viewport, {
    clientWidth: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 700 },
    scrollWidth: { configurable: true, value: 2000 },
    scrollHeight: { configurable: true, value: 1000 },
  });
  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: 2000 },
    naturalHeight: { configurable: true, value: 1000 },
  });
  act(() => image.dispatchEvent(new Event('load')));
  return { container, viewport, image };
}

describe('ImageViewport', () => {
  it('大图加载后按视口显示 50%', () => {
    const { container, image } = renderViewport();
    expect(container.textContent).toContain('50%');
    expect(image.style.width).toBe('1000px');
    expect(image.style.height).toBe('500px');
  });

  it('支持加减档位和 1:1', () => {
    const { container } = renderViewport();
    const zoomIn = container.querySelector(
      '[data-testid="image-lightbox-zoom-in"]'
    ) as HTMLButtonElement;
    const original = container.querySelector(
      '[data-testid="image-lightbox-original"]'
    ) as HTMLButtonElement;
    act(() => zoomIn.click());
    expect(container.textContent).toContain('75%');
    act(() => original.click());
    expect(container.textContent).toContain('100%');
  });

  it('拖拽溢出图片时更新滚动位置', () => {
    const { viewport } = renderViewport();
    viewport.scrollLeft = 300;
    viewport.scrollTop = 200;
    act(() => {
      viewport.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 1,
          clientX: 400,
          clientY: 300,
          bubbles: true,
        })
      );
      viewport.dispatchEvent(
        new PointerEvent('pointermove', {
          pointerId: 1,
          clientX: 350,
          clientY: 250,
          bubbles: true,
        })
      );
    });
    expect(viewport.scrollLeft).toBe(350);
    expect(viewport.scrollTop).toBe(250);
  });
});
```

若 jsdom 没有 `PointerEvent`，在测试文件顶部增加：

```ts
globalThis.PointerEvent = MouseEvent as typeof PointerEvent;
```

- [ ] **Step 2：运行测试并确认红灯**

Run:

```bash
pnpm vitest --run src/renderer/shared/ui/ImageLightbox/__test__/ImageViewport.test.tsx
```

Expected: FAIL，提示无法解析 `../ImageViewport`。

- [ ] **Step 3：实现 `useImageViewport`**

```ts
// 管理图片适配、手动缩放和拖拽滚动。
import * as React from 'react';
import { calculateFitScale, stepScale } from './imageViewportMath';

interface ImageSize {
  width: number;
  height: number;
}

interface DragState {
  pointerId: number;
  clientX: number;
  clientY: number;
  scrollLeft: number;
  scrollTop: number;
}

export function useImageViewport(imageKey: string) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const imageSizeRef = React.useRef<ImageSize | null>(null);
  const dragRef = React.useRef<DragState | null>(null);
  const [scale, setScale] = React.useState(1);
  const [mode, setMode] = React.useState<'fit' | 'manual'>('fit');
  const [isDragging, setIsDragging] = React.useState(false);

  const fit = React.useCallback(() => {
    const viewport = viewportRef.current;
    const imageSize = imageSizeRef.current;
    if (!viewport || !imageSize) return;
    setScale(
      calculateFitScale(
        imageSize.width,
        imageSize.height,
        viewport.clientWidth,
        viewport.clientHeight
      )
    );
    setMode('fit');
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }, []);

  React.useEffect(() => {
    imageSizeRef.current = null;
    setScale(1);
    setMode('fit');
    dragRef.current = null;
    setIsDragging(false);
  }, [imageKey]);

  React.useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (mode === 'fit') fit();
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [fit, mode]);

  const onImageLoad = React.useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      imageSizeRef.current = {
        width: event.currentTarget.naturalWidth,
        height: event.currentTarget.naturalHeight,
      };
      fit();
    },
    [fit]
  );

  const zoom = React.useCallback((direction: -1 | 1) => {
    setMode('manual');
    setScale(current => stepScale(current, direction));
  }, []);

  const showOriginal = React.useCallback(() => {
    setMode('manual');
    setScale(1);
  }, []);

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const viewport = event.currentTarget;
      const overflows =
        viewport.scrollWidth > viewport.clientWidth ||
        viewport.scrollHeight > viewport.clientHeight;
      if (!overflows) return;
      dragRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        scrollLeft: viewport.scrollLeft,
        scrollTop: viewport.scrollTop,
      };
      viewport.setPointerCapture?.(event.pointerId);
      setIsDragging(true);
    },
    []
  );

  const onPointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      event.currentTarget.scrollLeft =
        drag.scrollLeft + drag.clientX - event.clientX;
      event.currentTarget.scrollTop =
        drag.scrollTop + drag.clientY - event.clientY;
    },
    []
  );

  const stopDragging = React.useCallback(() => {
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  return {
    viewportRef,
    scale,
    isDragging,
    onImageLoad,
    zoom,
    showOriginal,
    onPointerDown,
    onPointerMove,
    stopDragging,
  };
}
```

- [ ] **Step 4：实现 `ImageViewport`**

```tsx
// 渲染可缩放、滚动和拖拽的图片视口。
import * as React from 'react';
import { Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useImageViewport } from './useImageViewport';

interface ImageViewportProps {
  source: string;
  alt: string;
  imageKey: string;
  onLoadError: () => void;
}

export function ImageViewport({
  source,
  alt,
  imageKey,
  onLoadError,
}: ImageViewportProps) {
  const { t } = useTranslation('interview');
  const viewport = useImageViewport(imageKey);
  const [naturalSize, setNaturalSize] = React.useState({ width: 0, height: 0 });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          data-testid="image-lightbox-zoom-out"
          aria-label={t('imageLightbox.zoomOut')}
          onClick={() => viewport.zoom(-1)}
        >
          <Minus size={15} />
        </button>
        <output className="min-w-12 text-center text-xs text-zinc-300">
          {Math.round(viewport.scale * 100)}%
        </output>
        <button
          type="button"
          data-testid="image-lightbox-zoom-in"
          aria-label={t('imageLightbox.zoomIn')}
          onClick={() => viewport.zoom(1)}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          data-testid="image-lightbox-original"
          onClick={viewport.showOriginal}
        >
          {t('imageLightbox.originalSize')}
        </button>
      </div>
      <div
        ref={viewport.viewportRef}
        data-testid="image-lightbox-viewport"
        className={[
          'min-h-0 flex-1 overflow-auto rounded-lg bg-zinc-950/70',
          viewport.isDragging ? 'cursor-grabbing' : 'cursor-grab',
        ].join(' ')}
        onPointerDown={viewport.onPointerDown}
        onPointerMove={viewport.onPointerMove}
        onPointerUp={viewport.stopDragging}
        onPointerCancel={viewport.stopDragging}
      >
        <div className="flex min-h-full min-w-full items-center justify-center">
          <img
            src={source}
            alt={alt}
            draggable={false}
            onError={onLoadError}
            onLoad={event => {
              setNaturalSize({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              });
              viewport.onImageLoad(event);
            }}
            style={{
              width: `${naturalSize.width * viewport.scale}px`,
              height: `${naturalSize.height * viewport.scale}px`,
              maxWidth: 'none',
            }}
          />
        </div>
      </div>
    </div>
  );
}
```

实现时将按钮的重复 className 抽成文件内常量，保持 Biome 80 字符行宽。

- [ ] **Step 5：运行视口测试并确认绿灯**

Run:

```bash
pnpm vitest --run src/renderer/shared/ui/ImageLightbox/__test__/ImageViewport.test.tsx
```

Expected: PASS。

- [ ] **Step 6：提交 Task 2**

```bash
git add src/renderer/shared/ui/ImageLightbox
git commit -m "feat(image-preview): 实现缩放与拖拽视口"
```

## Task 3：Lightbox 外壳、多图导航和无障碍

**Files:**

- Create: `src/renderer/shared/ui/ImageLightbox/ImageLightbox.tsx`
- Create: `src/renderer/shared/ui/ImageLightbox/index.ts`
- Modify: `src/renderer/shared/ui/index.ts`
- Modify: `src/locales/en/interview.json`
- Modify: `src/locales/zh-CN/interview.json`
- Test: `src/renderer/shared/ui/ImageLightbox/__test__/ImageLightbox.test.tsx`

- [ ] **Step 1：先增加中英文键**

在两个 `interview.json` 根节点增加同构对象：

```json
"imageLightbox": {
  "title": "Image preview",
  "close": "Close image preview",
  "previous": "Previous image",
  "next": "Next image",
  "zoomIn": "Zoom in",
  "zoomOut": "Zoom out",
  "originalSize": "1:1",
  "imageAlt": "Image {{index}} of {{total}}",
  "openImage": "Preview image {{index}}",
  "loadFailed": "Unable to load this image"
}
```

中文值依次使用：`图片预览`、`关闭图片预览`、`上一张图片`、`下一张图片`、`放大`、`缩小`、`1:1`、`第 {{index}} 张图片，共 {{total}} 张`、`预览第 {{index}} 张图片`、`无法加载此图片`。

- [ ] **Step 2：写 Lightbox 失败测试**

测试应渲染到 `document.body`，因为实现使用 Portal：

```tsx
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageLightbox } from '../ImageLightbox';

describe('ImageLightbox', () => {
  const roots: ReturnType<typeof createRoot>[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) act(() => root.unmount());
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  function renderLightbox(
    images: string[],
    initialIndex = 0,
    onClose = vi.fn()
  ) {
    const trigger = document.createElement('button');
    const mount = document.createElement('div');
    document.body.append(trigger, mount);
    trigger.focus();
    const root = createRoot(mount);
    roots.push(root);
    act(() => {
      root.render(
        <ImageLightbox
          images={images}
          initialIndex={initialIndex}
          isOpen={true}
          onClose={onClose}
        />
      );
    });
    return { trigger, root, onClose };
  }

  it('通过 Escape 关闭并恢复触发器焦点', () => {
    const onClose = vi.fn();
    const { root, trigger } = renderLightbox(
      ['data:image/png;base64,a'],
      0,
      onClose
    );
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onClose).toHaveBeenCalledOnce();
    act(() => root.render(
      <ImageLightbox
        images={['data:image/png;base64,a']}
        initialIndex={0}
        isOpen={false}
        onClose={onClose}
      />
    ));
    expect(document.activeElement).toBe(trigger);
  });

  it('左右方向键切图并在切图后显示对应序号', () => {
    renderLightbox([
      'data:image/png;base64,a',
      'data:image/png;base64,b',
    ]);
    expect(document.body.textContent).toContain('1 / 2');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    });
    expect(document.body.textContent).toContain('2 / 2');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    });
    expect(document.body.textContent).toContain('1 / 2');
  });

  it('图片加载失败后仍可切图和关闭', () => {
    const { onClose } = renderLightbox([
      'data:image/png;base64,a',
      'data:image/png;base64,b',
    ]);
    const image = document.body.querySelector('img') as HTMLImageElement;
    act(() => image.dispatchEvent(new Event('error')));
    expect(document.body.textContent).toContain('Unable to load this image');
    const next = document.body.querySelector(
      'button[aria-label="Next image"]'
    ) as HTMLButtonElement;
    act(() => next.click());
    expect(document.body.textContent).not.toContain('Unable to load this image');
    const close = document.body.querySelector(
      'button[aria-label="Close image preview"]'
    ) as HTMLButtonElement;
    act(() => close.click());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('单击遮罩关闭，单击对话框内容不关闭', () => {
    const { onClose } = renderLightbox(['data:image/png;base64,a']);
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    act(() => dialog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
    expect(onClose).not.toHaveBeenCalled();
    const backdrop = document.body.querySelector(
      '[data-testid="image-lightbox-backdrop"]'
    ) as HTMLElement;
    act(() => backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 3：运行测试并确认红灯**

Run:

```bash
pnpm vitest --run src/renderer/shared/ui/ImageLightbox/__test__/ImageLightbox.test.tsx
```

Expected: FAIL，提示无法解析 `../ImageLightbox`。

- [ ] **Step 4：实现 Lightbox**

```tsx
// 提供 renderer 内共享图片预览弹层。
import * as React from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ImageViewport } from './ImageViewport';
import { normalizeImageSource } from './imageSource';

export interface ImageLightboxProps {
  images: string[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ImageLightbox({
  images,
  initialIndex,
  isOpen,
  onClose,
}: ImageLightboxProps) {
  const { t } = useTranslation('interview');
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const safeIndex = Math.min(Math.max(initialIndex, 0), images.length - 1);
  const hasMultiple = images.length > 1;

  React.useEffect(() => {
    if (!isOpen || images.length === 0) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    setCurrentIndex(safeIndex);
    setLoadFailed(false);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [isOpen, images.length, safeIndex]);

  const showPrevious = React.useCallback(() => {
    setCurrentIndex(index => (index === 0 ? images.length - 1 : index - 1));
    setLoadFailed(false);
  }, [images.length]);

  const showNext = React.useCallback(() => {
    setCurrentIndex(index => (index + 1) % images.length);
    setLoadFailed(false);
  }, [images.length]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (hasMultiple && event.key === 'ArrowLeft') showPrevious();
      if (hasMultiple && event.key === 'ArrowRight') showNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasMultiple, isOpen, onClose, showNext, showPrevious]);

  if (!isOpen || images.length === 0) return null;
  const currentImage = images[currentIndex];

  return createPortal(
    <div
      data-testid="image-lightbox-backdrop"
      className="app-no-drag fixed inset-0 z-[70] flex bg-zinc-950/85 p-4"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('imageLightbox.title')}
        tabIndex={-1}
        className="m-auto flex h-full max-h-[92vh] w-full max-w-[94vw] flex-col rounded-xl border border-zinc-700/70 bg-zinc-900/95 p-3 shadow-xl backdrop-blur"
      >
        <header className="mb-2 flex items-center justify-between">
          <span className="text-xs text-zinc-400">
            {currentIndex + 1} / {images.length}
          </span>
          <button type="button" aria-label={t('imageLightbox.close')} onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        {loadFailed ? (
          <div role="status" className="flex flex-1 items-center justify-center text-sm text-rose-300">
            {t('imageLightbox.loadFailed')}
          </div>
        ) : (
          <ImageViewport
            source={normalizeImageSource(currentImage)}
            imageKey={`${currentIndex}:${currentImage}`}
            alt={t('imageLightbox.imageAlt', {
              index: currentIndex + 1,
              total: images.length,
            })}
            onLoadError={() => setLoadFailed(true)}
          />
        )}
        {hasMultiple ? (
          <>
            <button type="button" aria-label={t('imageLightbox.previous')} onClick={showPrevious}>
              <ChevronLeft size={18} />
            </button>
            <button type="button" aria-label={t('imageLightbox.next')} onClick={showNext}>
              <ChevronRight size={18} />
            </button>
          </>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
```

实现时将关闭和切图按钮定位为低对比度 macOS utility 控件，并保持一个强调色以内。不得增加渐变。

- [ ] **Step 5：增加公开导出**

`ImageLightbox/index.ts`：

```ts
export { ImageLightbox } from './ImageLightbox';
export type { ImageLightboxProps } from './ImageLightbox';
export { normalizeImageSource } from './imageSource';
```

`shared/ui/index.ts` 增加：

```ts
export { ImageLightbox } from 'renderer/shared/ui/ImageLightbox';
```

- [ ] **Step 6：运行 Lightbox 与本地化测试**

Run:

```bash
pnpm vitest --run \
  src/renderer/shared/ui/ImageLightbox/__test__/ImageLightbox.test.tsx \
  src/locales/__test__/interview.updateKeys.test.ts
```

Expected: PASS。

- [ ] **Step 7：提交 Task 3**

```bash
git add src/renderer/shared/ui/ImageLightbox src/renderer/shared/ui/index.ts \
  src/locales/en/interview.json src/locales/zh-CN/interview.json
git commit -m "feat(image-preview): 增加共享图片预览弹层"
```

## Task 4：QA 图片入口接入

**Files:**

- Modify: `src/renderer/features/interview/ui/answerArea/ImagePreview.tsx:1-104`
- Modify: `src/renderer/features/interview/ui/answerArea/__test__/ImagePreview.test.tsx`

- [ ] **Step 1：先写 QA 单击预览失败测试**

```tsx
function renderImagePreview(images: string[]) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => root.render(<ImagePreview images={images} />));
  return container;
}

it('单击当前主图会从当前索引打开 Lightbox', () => {
  const container = renderImagePreview([
    'data:image/png;base64,a',
    'data:image/png;base64,b',
  ]);
  const next = container.querySelector(
    'button[aria-label="Next image"]'
  ) as HTMLButtonElement;
  act(() => next.click());
  const open = container.querySelector(
    'button[aria-label="Preview image 2"]'
  ) as HTMLButtonElement;
  act(() => open.click());
  expect(document.body.querySelector('[role="dialog"]')).toBeTruthy();
  expect(document.body.textContent).toContain('2 / 2');
});

it('小缩略图只切换行内图片，不直接打开 Lightbox', () => {
  const container = renderImagePreview([
    'data:image/png;base64,a',
    'data:image/png;base64,b',
  ]);
  const thumbnailImages = container.querySelectorAll('button > img');
  expect(thumbnailImages).toHaveLength(2);
  const secondThumbnail = thumbnailImages[1]?.parentElement as HTMLButtonElement;
  act(() => secondThumbnail.click());
  expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  expect(container.textContent).toContain('2 / 2');
});

it('复用图片地址转换并保留 blob 地址', () => {
  const container = renderImagePreview(['blob:http://localhost/a']);
  const image = container.querySelector('img') as HTMLImageElement;
  expect(image.getAttribute('src')).toBe('blob:http://localhost/a');
});
```

- [ ] **Step 2：运行测试并确认红灯**

Run:

```bash
pnpm vitest --run src/renderer/features/interview/ui/answerArea/__test__/ImagePreview.test.tsx
```

Expected: FAIL，主图不是按钮且 Lightbox 不存在。

- [ ] **Step 3：接入共享 Lightbox**

在 `ImagePreview` 中增加：

```tsx
import { ImageLightbox, normalizeImageSource } from 'renderer/shared/ui/ImageLightbox';

const [previewOpen, setPreviewOpen] = React.useState(false);

<button
  type="button"
  aria-label={t('imageLightbox.openImage', { index: currentIndex + 1 })}
  onClick={() => setPreviewOpen(true)}
  className="h-full w-full cursor-zoom-in overflow-hidden rounded-lg border border-zinc-700/50 bg-zinc-800/50"
>
  <img
    src={normalizeImageSource(currentImage)}
    alt={t('imageLightbox.imageAlt', {
      index: currentIndex + 1,
      total: images.length,
    })}
    className="h-full w-full object-contain"
  />
</button>

<ImageLightbox
  images={images}
  initialIndex={currentIndex}
  isOpen={previewOpen}
  onClose={() => setPreviewOpen(false)}
/>
```

所有缩略图的 `src` 同时改为 `normalizeImageSource(img)`。不得改变现有行内切图逻辑。

- [ ] **Step 4：运行 QA 测试并确认绿灯**

Run:

```bash
pnpm vitest --run src/renderer/features/interview/ui/answerArea/__test__/ImagePreview.test.tsx
```

Expected: PASS。

- [ ] **Step 5：提交 Task 4**

```bash
git add src/renderer/features/interview/ui/answerArea/ImagePreview.tsx \
  src/renderer/features/interview/ui/answerArea/__test__/ImagePreview.test.tsx
git commit -m "feat(image-preview): 接入问答区图片预览"
```

## Task 5：Pending question 截图入口接入

**Files:**

- Modify: `src/renderer/features/interview/ui/PendingQuestionPanel.tsx:140-148,535-592`
- Modify: `src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.screenshot.test.tsx`

- [ ] **Step 1：先写 pending 入口失败测试**

在现有截图测试文件中复用 `renderPanel`、`findButtonByLabel` 和截图 mock：

```tsx
async function capturePendingScreenshot(container: HTMLElement) {
  const screenshotButton = findButtonByLabel(container, 'Screenshot');
  if (!screenshotButton) throw new Error('Screenshot button not found');
  await act(async () => {
    screenshotButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

it('单击 pending 截图缩略图会打开 Lightbox', async () => {
  const onCaptureScreenshot = vi.fn().mockResolvedValue({
    image: new Uint8Array([1, 2, 3]),
    format: 'image/png' as const,
    width: 10,
    height: 10,
    source: 'region' as const,
  });
  const { container } = renderPanel({
    pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
    onCaptureScreenshot,
  });
  await capturePendingScreenshot(container);
  const open = container.querySelector(
    '[data-testid="pending-screenshot-open"]'
  ) as HTMLButtonElement;
  act(() => open.click());
  expect(document.body.querySelector('[role="dialog"]')).toBeTruthy();
  expect(document.body.textContent).toContain('1 / 1');
});

it('删除截图不会打开 Lightbox', async () => {
  const onCaptureScreenshot = vi.fn().mockResolvedValue({
    image: new Uint8Array([1, 2, 3]),
    format: 'image/png' as const,
    width: 10,
    height: 10,
    source: 'region' as const,
  });
  const { container } = renderPanel({
    pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
    onCaptureScreenshot,
  });
  await capturePendingScreenshot(container);
  const remove = container.querySelector(
    '[data-testid="pending-screenshot-delete"]'
  ) as HTMLButtonElement;
  act(() => {
    remove.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[data-testid="pending-screenshot-thumb"]')).toBeNull();
  expect(document.body.querySelector('[role="dialog"]')).toBeNull();
});
```

- [ ] **Step 2：运行测试并确认红灯**

Run:

```bash
pnpm vitest --run \
  src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.screenshot.test.tsx
```

Expected: FAIL，找不到 `pending-screenshot-open`。

- [ ] **Step 3：接入共享 Lightbox**

在组件顶部导入：

```tsx
import { ImageLightbox } from 'renderer/shared/ui/ImageLightbox';
import { useTranslation } from 'react-i18next';
```

在截图 manager 状态之后增加：

```tsx
const { t } = useTranslation('interview');
const [previewIndex, setPreviewIndex] = React.useState<number | null>(null);
const screenshotImages = React.useMemo(
  () => capturedScreenshots.map(item => item.previewUrl),
  [capturedScreenshots]
);
```

将截图容器改为：

```tsx
{capturedScreenshots.map((item, index) => (
  <div key={item.id} data-testid="pending-screenshot-thumb" className="relative">
    <button
      type="button"
      data-testid="pending-screenshot-open"
      aria-label={t('imageLightbox.openImage', { index: index + 1 })}
      onClick={() => setPreviewIndex(index)}
      className="block cursor-zoom-in rounded-md"
    >
      <img
        src={item.previewUrl}
        alt={t('imageLightbox.imageAlt', {
          index: index + 1,
          total: capturedScreenshots.length,
        })}
        className="h-14 w-24 rounded-md border border-zinc-700/70 object-cover"
      />
    </button>
    <button
      type="button"
      data-testid="pending-screenshot-delete"
      aria-label={TEXT.actions.removeScreenshot}
      onClick={event => {
        event.stopPropagation();
        removeScreenshot(item.id);
      }}
    >
      ×
    </button>
  </div>
))}
```

在 section 末尾、关闭标签之前增加：

```tsx
<ImageLightbox
  images={screenshotImages}
  initialIndex={previewIndex ?? 0}
  isOpen={previewIndex !== null}
  onClose={() => setPreviewIndex(null)}
/>
```

`PendingQuestionPanel` 当前超过 500 行且混合多个职责。本任务不得把任何视口或键盘逻辑放入该文件；仅保留上述入口状态和 wiring，并在交付说明中保留“文件大小与拆分建议”。

- [ ] **Step 4：运行 pending 测试并确认绿灯**

Run:

```bash
pnpm vitest --run \
  src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.screenshot.test.tsx
```

Expected: PASS。

- [ ] **Step 5：提交 Task 5**

```bash
git add src/renderer/features/interview/ui/PendingQuestionPanel.tsx \
  src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.screenshot.test.tsx
git commit -m "feat(image-preview): 接入待处理截图预览"
```

## Task 6：Storybook 状态与完整验证

**Files:**

- Create: `src/renderer/shared/ui/ImageLightbox/__storybooks__/ImageLightbox.stories.tsx`
- Modify if required: `src/renderer/globals.css`

- [ ] **Step 1：添加 Storybook stories**

```tsx
// ImageLightbox 的可视化状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ImageLightbox } from '../ImageLightbox';

const wideImage =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="900">' +
      '<rect width="100%" height="100%" fill="#27272a"/>' +
      '<text x="80" y="140" fill="#d4d4d8" font-size="72">1800 × 900</text>' +
    '</svg>'
  );

const meta = {
  title: 'Renderer/Components/ImageLightbox',
  component: ImageLightbox,
  tags: ['autodocs'],
  args: {
    images: [wideImage],
    initialIndex: 0,
    isOpen: true,
    onClose: () => undefined,
  },
} satisfies Meta<typeof ImageLightbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleLargeImage: Story = {};
export const MultipleImages: Story = {
  args: { images: [wideImage, wideImage, wideImage], initialIndex: 1 },
};
export const OriginalSizeOverflow: Story = {
  play: async ({ canvasElement }) => {
    const button = canvasElement.ownerDocument.querySelector(
      '[data-testid="image-lightbox-original"]'
    ) as HTMLButtonElement | null;
    button?.click();
  },
};
export const LoadFailure: Story = {
  args: { images: ['file:///definitely-missing-image.png'] },
};
```

若 Storybook test runner 对 `play` 的直接点击有告警，改用项目已有的 `userEvent` 导入方式，不改变故事目标。

- [ ] **Step 2：运行共享与两个入口的聚焦测试**

Run:

```bash
pnpm vitest --run \
  src/renderer/shared/ui/ImageLightbox/__test__ \
  src/renderer/features/interview/ui/answerArea/__test__/ImagePreview.test.tsx \
  src/renderer/features/interview/ui/pendingQuestionPanel/__test__/PendingQuestionPanel.screenshot.test.tsx \
  src/locales/__test__/interview.updateKeys.test.ts
```

Expected: PASS。

- [ ] **Step 3：运行 Storybook 测试**

Run:

```bash
pnpm test:storybook --run src/renderer/shared/ui/ImageLightbox
```

Expected: PASS。若当前脚本不转发路径过滤，则运行 `pnpm test:storybook`。

- [ ] **Step 4：运行静态检查**

Run:

```bash
pnpm lint
pnpm lint:structure
pnpm typecheck
```

Expected: 全部退出码为 0。若 Biome 仅报告格式问题，运行 `pnpm format:fix` 后重新执行三条命令。

- [ ] **Step 5：运行完整测试**

Run:

```bash
pnpm test
```

Expected: 全部测试通过，退出码为 0。

- [ ] **Step 6：人工验证 Storybook**

Run:

```bash
pnpm storybook
```

逐项确认：

- 大图初始完整展示且比例小于或等于 100%；
- `+`、`-` 每次变化 25 个百分点，范围为 25%-400%；
- `1:1` 后显示 100%，溢出区域出现滚动条；
- 按住溢出图片拖拽可改变可见区域；
- 多图按钮和左右方向键可切换，切图后重新适配；
- Escape、关闭按钮和遮罩可关闭；
- 加载失败后仍可切图或关闭；
- UI 符合暗色、低对比度、无渐变的 macOS utility 风格。

- [ ] **Step 7：提交 Task 6**

```bash
git add src/renderer/shared/ui/ImageLightbox/__storybooks__ \
  src/renderer/globals.css
git commit -m "test(image-preview): 补齐图片预览状态验证"
```

如果 `globals.css` 未发生改动，不要将其加入提交。

## Task 7：交付前检查

**Files:**

- Review: 本计划涉及的全部文件

- [ ] **Step 1：检查工作区与提交范围**

Run:

```bash
git status --short
git log --oneline -7
git diff HEAD~6 --stat
```

Expected: 无未提交业务改动；改动仅位于 `ai-interviewer` 子仓约定范围。

- [ ] **Step 2：复核架构边界**

Run:

```bash
rg -n "ImageLightbox|useImageViewport" src/main src/preload || true
rg -n "ImageLightbox" src/renderer/application || true
```

Expected: 两条命令均无匹配；预览态未进入 main、preload 或 Application/Domain。

- [ ] **Step 3：记录红绿证据与文件拆分说明**

在最终交付说明中记录每个聚焦测试的首次失败原因、转绿命令和完整验证结果，并包含：

```text
File Size and Split Recommendation
PendingQuestionPanel.tsx 已超过 500 行。本次仅增加预览入口 wiring；
图片几何、键盘、拖拽和错误处理均拆分到 shared/ui/ImageLightbox，
单一公开入口为 ImageLightbox/index.ts。
```

- [ ] **Step 4：进入分支完成流程**

使用 `superpowers:verification-before-completion` 复核最新命令输出，再使用 `superpowers:finishing-a-development-branch` 决定合并、PR 或保留分支；未经验证不得宣称完成。
