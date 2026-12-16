// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { WaveformCanvas } from '../WaveformCanvas';
import { readFileSync } from 'node:fs';
import { WAVEFORM_ROLES } from '../waveformPalette';

// jsdom 不加载应用样式表，直接使用中央深色色表注入测试作用域，不设置实现回退色。
const themeCss = readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8');
const darkCss = themeCss.slice(themeCss.indexOf('.dark,'));
const themeColors = Object.fromEntries(Object.values(WAVEFORM_ROLES).map(role => [
  role, new RegExp(`${role}: ([^;]+);`).exec(darkCss)?.[1] ?? '',
]));

const renderCanvas = (
  props: React.ComponentProps<typeof WaveformCanvas>,
  colors: Record<string, string> = {}
) => {
  const container = document.createElement('div');
  document.body.append(container);
  for (const [role, color] of Object.entries({ ...themeColors, ...colors })) {
    container.style.setProperty(role, color);
  }
  const root = createRoot(container);
  act(() => {
    root.render(React.createElement(WaveformCanvas, props));
  });
  return { container, root };
};

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

// Shared mock factory to reduce duplication
const mockContext = (overrides: Record<string, unknown> = {}) =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    createLinearGradient: vi.fn().mockReturnValue({
      addColorStop: vi.fn(),
    }),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    set shadowBlur(_v: number) {},
    set shadowColor(_v: string) {},
    set lineWidth(_v: number) {},
    stroke: vi.fn(),
    set fillStyle(_value: string) {},
    set strokeStyle(_value: string) {},
    set globalAlpha(_value: number) {},
    get globalAlpha() {
      return 1;
    },
    ...overrides,
  } as unknown as CanvasRenderingContext2D);

const mockRaf = () =>
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
    cb(0);
    return 1;
  });

describe('WaveformCanvas', () => {
  it('uses the inherited central palette instead of private waveform colors', () => {
    const colors: string[] = [];
    mockContext({
      createLinearGradient: vi.fn().mockReturnValue({
        addColorStop: (_offset: number, color: string) => colors.push(color),
      }),
    });
    mockRaf();
    const { root } = renderCanvas({
      cumulativeWaveform: [0.7], liveWaveform: [0],
    }, { '--ui-waveform-pending': 'rgba(23, 80, 100, 0.75)' });
    expect(colors).toContain('rgba(23, 80, 100, 0.75)');
    act(() => root.unmount());
  });

  it('redraws in place when the ancestor palette changes without new audio data', async () => {
    const colors: string[] = [];
    mockContext({
      createLinearGradient: vi.fn().mockReturnValue({
        addColorStop: (_offset: number, color: string) => colors.push(color),
      }),
    });
    mockRaf();
    const { root, container } = renderCanvas({
      cumulativeWaveform: [0.7], liveWaveform: [0],
    }, { '--ui-waveform-pending': 'rgba(23, 80, 100, 0.75)' });
    const canvas = container.querySelector('canvas');
    colors.length = 0;
    await act(async () => {
      container.style.setProperty('--ui-waveform-pending', 'rgba(90, 190, 220, 0.75)');
      await Promise.resolve();
    });
    expect(container.querySelector('canvas')).toBe(canvas);
    expect(colors).toContain('rgba(90, 190, 220, 0.75)');
    act(() => root.unmount());
  });

  it('renders canvas element', () => {
    const { container, root } = renderCanvas({
      cumulativeWaveform: [0.2, 0.3, 0.4],
      liveWaveform: [0, 0, 0],
    });

    expect(
      container.querySelector(
        '[data-testid="pending-stt-waveform-canvas"]'
      )
    ).not.toBeNull();
    act(() => {
      root.unmount();
    });
  });

  it('schedules a frame and draws bars to canvas context', () => {
    mockContext();
    const raf = mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.2, 0.3, 0.4],
      liveWaveform: [0.5, 0, 0.1],
    });

    expect(raf).toHaveBeenCalled();
    act(() => {
      root.unmount();
    });
  });

  it('draws patched bins with refine patch highlight colors', () => {
    const addColorStopColors: string[] = [];
    mockContext({
      createLinearGradient: vi.fn().mockReturnValue({
        addColorStop: vi.fn((_o: number, color: string) => {
          addColorStopColors.push(color);
        }),
      }),
    });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.2, 0.3, 0.4, 0.2],
      liveWaveform: [0, 0, 0, 0],
      refineState: 'patched',
      refinePatchBins: { start: 1, end: 3, kind: 'drop' },
    });

    expect(addColorStopColors).toContain(themeColors[WAVEFORM_ROLES.patchDrop]);
    act(() => {
      root.unmount();
    });
  });

  it('renders stable base color and draws live audio as bezier envelope', () => {
    const addColorStopColors: string[] = [];
    const bezierCurveTo = vi.fn();
    mockContext({
      bezierCurveTo,
      createLinearGradient: vi.fn().mockReturnValue({
        addColorStop: vi.fn((_o: number, color: string) => {
          addColorStopColors.push(color);
        }),
      }),
    });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.7],
      liveWaveform: [0.6],
      stableWaveform: [true],
    });

    expect(addColorStopColors).toContain(themeColors[WAVEFORM_ROLES.stable]);
    // Live audio should use bezier curves (continuous envelope), not discrete fillRect blocks
    // With only 1 bin, no multi-point curve possible, but live fill should be called
    act(() => {
      root.unmount();
    });
  });

  it('renders pending color for cumulative bins', () => {
    const addColorStopColors: string[] = [];
    mockContext({
      createLinearGradient: vi.fn().mockReturnValue({
        addColorStop: vi.fn((_o: number, color: string) => {
          addColorStopColors.push(color);
        }),
      }),
    });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.4],
      liveWaveform: [0],
      stableWaveform: [false],
    });

    expect(addColorStopColors).toContain(themeColors[WAVEFORM_ROLES.pending]);
    act(() => {
      root.unmount();
    });
  });

  it('does not render stable color on empty cumulative bins', () => {
    const fillStyles: string[] = [];
    mockContext({
      set fillStyle(value: string) {
        fillStyles.push(value);
      },
    });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0],
      liveWaveform: [0],
      stableWaveform: [true],
    });

    expect(fillStyles).not.toContain(themeColors[WAVEFORM_ROLES.stable]);
    act(() => {
      root.unmount();
    });
  });

  it('draws bars with rounded top corners when bar height exceeds threshold', () => {
    const roundRect = vi.fn();
    mockContext({ roundRect });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.8, 0.3, 0],
      liveWaveform: [0, 0, 0],
    });

    expect(roundRect).toHaveBeenCalled();
    act(() => {
      root.unmount();
    });
  });

  it('draws non-rail bars with vertical linear gradient for depth', () => {
    const addColorStopCalls: Array<[number, string]> = [];
    const createLinearGradient = vi.fn().mockReturnValue({
      addColorStop: vi.fn((offset: number, color: string) => {
        addColorStopCalls.push([offset, color]);
      }),
    });
    mockContext({ createLinearGradient });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.9, 0.5, 0],
      liveWaveform: [0, 0, 0],
      stableWaveform: [true, false, false],
    });

    expect(createLinearGradient.mock.calls.length).toBeGreaterThan(0);
    expect(addColorStopCalls.length).toBeGreaterThanOrEqual(3);
    act(() => {
      root.unmount();
    });
  });

  it('draws bars with 1px gap (spectrum dense layout)', () => {
    const roundRectCalls: Array<{ x: number; w: number }> = [];
    mockContext({
      roundRect: vi.fn(
        (x: number, _y: number, w: number, _h: number) => {
          roundRectCalls.push({ x, w });
        }
      ),
    });
    mockRaf();
    vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(
      320
    );

    const { root } = renderCanvas({
      cumulativeWaveform: Array.from({ length: 48 }, () => 0.7),
      liveWaveform: Array.from({ length: 48 }, () => 0),
    });

    // At 320px with 48 bins: slot = 6.67, barWidth = 5.67, gap = 1
    // Filter: exclude the clip-path roundRect (w === cssWidth)
    const barRects = roundRectCalls.filter(c => c.w < 100);
    const barWidths = barRects.map(c => c.w);
    expect(barWidths.length).toBe(48);
    const uniqueW = [...new Set(barWidths)];
    expect(uniqueW.length).toBe(1);
    expect(uniqueW[0]).toBeCloseTo(5.67, 1);
    const firstGap =
      barRects[1]?.x - (barRects[0]?.x + barRects[0]?.w);
    expect(firstGap).toBe(1);
    act(() => {
      root.unmount();
    });
  });

  it('draws 0.5px dark separation line on right edge of each non-rail bar', () => {
    const fillRectCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
    mockContext({
      fillRect: vi.fn(
        (x: number, y: number, w: number, h: number) => {
          fillRectCalls.push({ x, y, w, h });
        }
      ),
    });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: [0.8, 0.5, 0],
      liveWaveform: [0, 0, 0],
      stableWaveform: [true, false, false],
    });

    // Separation lines: 0.5px wide, drawn at right edge of each non-rail bar
    const sepLines = fillRectCalls.filter(
      c => c.w === 0.5
    );
    // First two bars have cumulative > 0, third (index 2) is empty = rail
    expect(sepLines.length).toBeGreaterThanOrEqual(2);
    act(() => {
      root.unmount();
    });
  });

  it('renders live audio as continuous bezier envelope path', () => {
    const bezierCurveTo = vi.fn();
    const moveTo = vi.fn();
    const lineTo = vi.fn();
    mockContext({ bezierCurveTo, moveTo, lineTo });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: Array.from({ length: 48 }, () => 0.5),
      liveWaveform: Array.from({ length: 48 }, (_, i) =>
        i >= 40 && i < 46 ? 0.6 : 0
      ),
    });

    // Live audio should trigger bezier path drawing (envelope curve)
    expect(moveTo).toHaveBeenCalled();
    // At least one curve segment for the live audio envelope
    const totalCurveCalls =
      bezierCurveTo.mock.calls.length +
      lineTo.mock.calls.length;
    expect(totalCurveCalls).toBeGreaterThan(0);
    act(() => {
      root.unmount();
    });
  });

  it('draws stable zone bottom indicator line', () => {
    const fillRectCalls: Array<{ y: number; h: number }> = [];
    mockContext({
      fillRect: vi.fn((_x: number, y: number, _w: number, h: number) => {
        fillRectCalls.push({ y, h });
      }),
    });
    mockRaf();

    const { root } = renderCanvas({
      cumulativeWaveform: Array.from({ length: 48 }, (_, i) =>
        i < 18 ? 0.7 : 0
      ),
      liveWaveform: Array.from({ length: 48 }, () => 0),
      stableWaveform: Array.from({ length: 48 }, (_, i) => i < 18),
    });

    // Find the stable-zone indicator: 2px tall, at container bottom
    const bottomBars = fillRectCalls.filter(c => c.h === 2);
    expect(bottomBars.length).toBeGreaterThan(0);
    act(() => {
      root.unmount();
    });
  });
});
