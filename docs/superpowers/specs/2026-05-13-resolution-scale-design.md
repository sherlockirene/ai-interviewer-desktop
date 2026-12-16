# 分辨率自适应缩放 — 设计文档

日期: 2026-05-13
状态: 设计已确认

## 目标

在不同分辨率显示器上保持 UI 物理尺寸一致。以 1440p (2560×1440) 为基准，所有 rem 单位按比例缩放，使 4K、1080p 等分辨率下的观感与 1440p 一致。

## 方案选择

**方案 A: 动态根字体大小 (Root font-size)**，淘汰方案 B (webContents.setZoomFactor) 和方案 C (CSS zoom) 。

选择理由：
- 仅 3 个文件、约 35 行代码
- 1px 边框、分割线不缩放，保持锐利
- 纯 CSS 标准，零运行时开销
- 不与 Electron/Chromium 任何行为冲突

## 缩放公式

```
scale = (screenHeight × devicePixelRatio) / 1440
```

| 显示器 | screenHeight | DPR | 物理像素高度 | scale |
|--------|-------------|-----|------------|-------|
| 1080p 24" | 1080 | 1.0 | 1080 | 0.75x |
| 1440p 27" | 1440 | 1.0 | 1440 | 1.00x |
| 4K 27" @100% | 2160 | 1.0 | 2160 | 1.50x |
| 4K 27" @200% (Retina) | 1080 | 2.0 | 2160 | 1.50x |

关键验证: 4K 100% 和 4K 200% 计算出相同的 scale，物理尺寸一致。

两个参数 (`window.screen.height`, `window.devicePixelRatio`) 均为浏览器原生 API，渲染进程内直接获取，无需 IPC。

## 改动清单

### 1. 新增: `src/renderer/shared/hooks/useResolutionScale.ts` (~22 行)

```ts
const BASELINE_HEIGHT = 1440;

function calcScale(): number {
  const cssHeight = window.screen.height;
  // 运行时兜底：jsdom 等环境中 screen.height 可能为 0
  if (!Number.isFinite(cssHeight) || cssHeight <= 0) return 1;
  const dpr = window.devicePixelRatio || 1;
  const physicalHeight = cssHeight * dpr;
  return physicalHeight / BASELINE_HEIGHT;
}

export function useResolutionScale(): void {
  useEffect(() => {
    const apply = () => {
      const scale = calcScale();
      document.documentElement.style.setProperty(
        '--scale-factor',
        String(scale),
      );
    };
    apply();

    // DPR 或分辨率变化时重新计算（跨显示器移动，不同规格屏幕）
    const mql = window.matchMedia(
      'screen and (min-resolution: 1dppx)',
    );
    mql.addEventListener('change', apply);

    // 同规格显示器间移动时的兜底（resolution query 不会触发）
    window.addEventListener('resize', apply);

    return () => {
      mql.removeEventListener('change', apply);
      window.removeEventListener('resize', apply);
    };
  }, []);
}
```

### 2. 修改: `src/renderer/globals.css` (+1 行)

```css
html {
  font-size: calc(16px * var(--scale-factor, 1));
}
```

### 3. 修改: 入口文件 (+2 行)

在 App 根组件中调用:

```tsx
import { useResolutionScale } from '~/shared/hooks/useResolutionScale';

function App() {
  useResolutionScale();
  // ...
}
```

## 影响范围分析

### 自动缩放（无需修改）
- 所有 Tailwind text-* 类 (text-xs ~ text-3xl) — rem 单位
- 所有 Tailwind p-*, m-*, gap-*, space-* — rem 单位
- 所有 Tailwind w-*, h-*, leading-*, rounded-* — rem 单位
- globals.css 中的 rem 动画尺寸（如 `.empty-guide-soul-field`）

### 不受影响（正确行为）
- border, ring — 1px 固定值，不缩放保持锐利
- Canvas / WebGL 渲染
- 图片和 SVG 图标
- Electron 原生菜单和对话框
- DevTools
- 用户手动缩放 (Cmd+Plus/Minus)

### 可能需要后续处理（低优先级）
- 少数 `text-[14px]` 硬编码字体的地方 — 不会自动缩放
  - 排查范围: storybook 文件、settings 面板中的 `text-[10px]` 等
  - 策略: 不做批量修改，发现一处改一处，将 px 值改为 rem/em 或 Tailwind 标准类

## 多显示器支持

两个监听器覆盖所有场景：

- `matchMedia('screen and (min-resolution: 1dppx)')` — DPR 或分辨率变化时触发（不同规格显示器间移动）
- `window resize` — 同规格显示器间移动的兜底（resolution query 不会触发），以及窗口大小改变时也可触发 reappraisal

`window.screen` 对象在窗口所在显示器变化后自动更新为新显示器的属性。

## 性能

- 启动时: 一次 CSS custom property 写入 → 一次 reflow，约 < 50ms
- 切换显示器时: 同上，约 < 50ms
- 运行时: 零开销，CSS 原生处理 rem → px 转换
- 不触发持续的重计算或布局抖动

## 测试要点

1. 不同 DPR 下 scale 计算正确性 (单元测试 `calcScale`)
2. 不同分辨率模拟下 UI 比例正常 (手动测试)
3. 多显示器切换后 scale 更新 (手动测试)
4. Storybook 在 `calcScale` 运行时兜底下正常工作（screen.height 有效值时正常缩放）
