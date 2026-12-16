import * as React from 'react';
import { useThemeColors } from 'renderer/shared/ui/theme/useThemeColors';
import { WAVEFORM_ROLES } from './waveformPalette';

/** 波形绘制参数；仅消费现有采集快照，不管理 STT 服务或业务状态。 */
type WaveformCanvasProps = {
  /** 累积音频幅度序列，范围 0～1。 */
  cumulativeWaveform: number[];
  /** 当前实时输入幅度序列，范围 0～1。 */
  liveWaveform: number[];
  /** 上游已有的语音活动标记，保持原接口兼容。 */
  speechActivity?: boolean[];
  /** 已稳定确认的分段标记。 */
  stableWaveform?: boolean[];
  /** 待稳定确认的分段标记。 */
  pendingWaveform?: boolean[];
  /** 精修状态，只决定波形绘制层。 */
  refineState?: 'idle' | 'running' | 'patched' | 'degraded';
  /** 精修区间与类别，使用左闭右开索引。 */
  refinePatchBins?: {
    /** 区间起始索引。 */
    start: number;
    /** 区间结束索引，不包含该分段。 */
    end: number;
    /** 丢弃、收紧或不变，不因主题修改。 */
    kind: 'drop' | 'tighten' | 'unchanged';
  };
};

const DEFAULT_CANVAS_WIDTH = 320;
const DEFAULT_CANVAS_HEIGHT = 48;
const MIN_BIN_HEIGHT_PX = 3;
const ROUND_CORNER_THRESHOLD = 6;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const smoothAt = (values: number[], index: number): number => {
  const left = clamp01(values[index - 1] ?? 0);
  const center = clamp01(values[index] ?? 0);
  const right = clamp01(values[index + 1] ?? 0);
  return left * 0.16 + center * 0.68 + right * 0.16;
};

export const WaveformCanvas = ({
  cumulativeWaveform,
  liveWaveform,
  speechActivity: _speechActivity = [],
  stableWaveform = [],
  pendingWaveform = [],
  refineState = 'idle',
  refinePatchBins,
}: WaveformCanvasProps) => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const frameIdRef = React.useRef<number | null>(null);

  const colors = useThemeColors(canvasRef, WAVEFORM_ROLES);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !colors) {
      return;
    }
    if (frameIdRef.current !== null) {
      cancelAnimationFrame(frameIdRef.current);
      frameIdRef.current = null;
    }
    frameIdRef.current = requestAnimationFrame(() => {
      const context = canvas.getContext('2d');
      if (!context) {
        return;
      }

      const cssWidth = canvas.clientWidth || DEFAULT_CANVAS_WIDTH;
      const cssHeight = canvas.clientHeight || DEFAULT_CANVAS_HEIGHT;
      const dpr = window.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.floor(cssWidth * dpr));
      const pixelHeight = Math.max(1, Math.floor(cssHeight * dpr));

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, pixelWidth, pixelHeight);
      context.scale(dpr, dpr);

      // Clip to rounded-2xl (16px) to match container
      context.beginPath();
      context.roundRect(0, 0, cssWidth, cssHeight, 16);
      context.clip();

      const binCount = Math.max(
        cumulativeWaveform.length,
        liveWaveform.length,
        stableWaveform.length,
        pendingWaveform.length,
        1
      );
      const slotWidth = cssWidth / binCount;

      // ── Spectrum Dense: gap = 1px, bar fills remainder ──────────
      const gap = 1;
      const barWidth = Math.max(2, slotWidth - gap);

      const patchStart = refinePatchBins
        ? Math.max(0, Math.min(refinePatchBins.start, refinePatchBins.end))
        : -1;
      const patchEnd = refinePatchBins
        ? Math.max(0, Math.max(refinePatchBins.start, refinePatchBins.end))
        : -1;

      // ── Pass 1: Bar layer ───────────────────────────────────────
      const barMeta: Array<{
        x: number;
        y: number;
        h: number;
        cumulative: number;
        isStable: boolean;
        isPending: boolean;
        inRefinePatch: boolean;
        isRail: boolean;
      }> = [];

      for (let index = 0; index < binCount; index += 1) {
        const cumulative = smoothAt(cumulativeWaveform, index);
        const cumulativeHeight = Math.max(
          MIN_BIN_HEIGHT_PX,
          cumulative * cssHeight
        );
        const x = index * (barWidth + gap);
        const y = cssHeight - cumulativeHeight;
        const isStable = stableWaveform[index] ?? false;
        const isPending =
          pendingWaveform[index] ?? (cumulative > 0 && !isStable);
        const inRefinePatch =
          refineState === 'patched' &&
          patchStart >= 0 &&
          patchEnd > patchStart &&
          index >= patchStart &&
          index < patchEnd;
        const isRail = !(cumulative > 0) && !inRefinePatch;

        let baseColor: string;
        if (inRefinePatch) {
          baseColor =
            refinePatchBins?.kind === 'drop'
              ? colors.patchDrop
              : colors.patchTighten;
        } else if (isStable && cumulative > 0) {
          baseColor = colors.stable;
        } else if (isPending && cumulative > 0) {
          baseColor = colors.pending;
        } else {
          baseColor = colors.rail;
        }

        const useRounded = cumulativeHeight > ROUND_CORNER_THRESHOLD && !isRail;

        if (useRounded) {
          const gradient = context.createLinearGradient(
            0,
            y,
            0,
            y + cumulativeHeight
          );
          gradient.addColorStop(0, baseColor);
          gradient.addColorStop(0.35, baseColor);
          gradient.addColorStop(
            1,
            baseColor.replace(/[\d.]+\)$/, value => {
              const alpha = Number.parseFloat(value);
              return `${Math.max(0, alpha - 0.08).toFixed(2)})`;
            })
          );
          context.fillStyle = gradient;

          context.beginPath();
          const radius = Math.min(2, barWidth * 0.4);
          context.roundRect(x, y, barWidth, cumulativeHeight, [
            radius,
            radius,
            0,
            0,
          ]);
          context.fill();
        } else {
          context.fillStyle = baseColor;
          context.fillRect(x, y, barWidth, cumulativeHeight);
        }

        barMeta.push({
          x,
          y,
          h: cumulativeHeight,
          cumulative,
          isStable,
          isPending,
          inRefinePatch,
          isRail,
        });
      }

      // ── Pass 1b: Right-edge separation lines ────────────────────
      for (const bar of barMeta) {
        if (bar.isRail) continue;
        const sepX = bar.x + barWidth;
        if (sepX + 0.5 > cssWidth) continue; // don't overflow container
        context.fillStyle = colors.separator;
        context.fillRect(sepX, bar.y, 0.5, bar.h);
      }

      // ── Pass 2: Live audio — continuous bezier envelope ─────────
      const livePoints: Array<{ x: number; y: number }> = [];
      for (let index = 0; index < binCount; index += 1) {
        const live = smoothAt(liveWaveform, index);
        if (live > 0.01) {
          const liveH = Math.max(MIN_BIN_HEIGHT_PX, live * cssHeight);
          const cx = index * (barWidth + gap) + barWidth / 2;
          livePoints.push({ x: cx, y: cssHeight - liveH });
        }
      }

      if (livePoints.length >= 2) {
        // Filled area under the envelope
        context.beginPath();
        context.moveTo(livePoints[0].x, cssHeight);
        context.lineTo(livePoints[0].x, livePoints[0].y);

        for (let i = 1; i < livePoints.length; i += 1) {
          const prev = livePoints[i - 1];
          const curr = livePoints[i];
          const cpx1 = prev.x + (curr.x - prev.x) * 0.5;
          const cpx2 = curr.x - (curr.x - prev.x) * 0.5;
          context.bezierCurveTo(cpx1, prev.y, cpx2, curr.y, curr.x, curr.y);
        }

        const last = livePoints[livePoints.length - 1];
        context.lineTo(last.x, cssHeight);
        context.closePath();

        // Gradient fill for envelope area (bright at top, transparent at bottom)
        const envGradient = context.createLinearGradient(0, 0, 0, cssHeight);
        envGradient.addColorStop(0, colors.envelopeTop);
        envGradient.addColorStop(0.25, colors.envelopeMid);
        envGradient.addColorStop(0.6, colors.envelopeLow);
        envGradient.addColorStop(1, colors.envelopeEnd);
        context.fillStyle = envGradient;
        context.fill();

        // Envelope outline with glow
        context.beginPath();
        context.moveTo(livePoints[0].x, livePoints[0].y);
        for (let i = 1; i < livePoints.length; i += 1) {
          const prev = livePoints[i - 1];
          const curr = livePoints[i];
          const cpx1 = prev.x + (curr.x - prev.x) * 0.5;
          const cpx2 = curr.x - (curr.x - prev.x) * 0.5;
          context.bezierCurveTo(cpx1, prev.y, cpx2, curr.y, curr.x, curr.y);
        }
        context.strokeStyle = colors.live;
        context.lineWidth = 1.5;
        context.shadowBlur = 6;
        context.shadowColor = colors.envelopeTop;
        context.stroke();
        // Reset shadow for subsequent draws
        context.shadowBlur = 0;
      } else if (livePoints.length === 1) {
        // Single live bin: draw a simple vertical line
        const pt = livePoints[0];
        context.fillStyle = colors.live;
        context.fillRect(pt.x - 1, pt.y, 2, cssHeight - pt.y);
      }

      // ── Pass 3: Stable zone bottom indicator ────────────────────
      let stableStart = -1;
      let stableEnd = -1;
      for (const bar of barMeta) {
        if (bar.isStable && bar.cumulative > 0) {
          if (stableStart < 0) stableStart = bar.x;
          stableEnd = bar.x + barWidth;
        }
      }
      if (stableStart >= 0 && stableEnd > stableStart) {
        const indicatorY = cssHeight - 2;
        context.fillStyle = colors.stableMarker;
        context.fillRect(stableStart, indicatorY, stableEnd - stableStart, 2);
      }
    });
    return () => {
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current);
        frameIdRef.current = null;
      }
    };
  }, [
    colors,
    cumulativeWaveform,
    liveWaveform,
    stableWaveform,
    pendingWaveform,
    refineState,
    refinePatchBins,
  ]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="pending-stt-waveform-canvas"
      className="h-full w-full"
    />
  );
};
