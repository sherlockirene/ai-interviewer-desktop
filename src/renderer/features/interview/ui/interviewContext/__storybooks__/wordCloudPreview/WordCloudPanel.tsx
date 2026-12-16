import { useMemo } from 'react';
import { buildEdges, buildLayout } from './layout';
import { sourceToneClassByTheme, textSizeClass, themeConfig } from './theme';
import type { CloudControls, CloudTheme, CloudToken } from './types';

export type WordCloudPanelProps = {
  title: string;
  headline: string;
  tokens: CloudToken[];
  theme: CloudTheme;
  controls: CloudControls;
};

const STAR_POSITIONS = ['left-[24%] top-[24%]', 'left-[74%] top-[30%]', 'left-[67%] top-[72%]'];

export const WordCloudPanel = ({
  title,
  headline,
  tokens,
  theme,
  controls,
}: WordCloudPanelProps) => {
  const cfg = themeConfig[theme];
  const sourceToneClass = sourceToneClassByTheme[theme];
  const lineGradientId = `cloud-line-${theme}`;
  const spreadFactor = 0.72 + (controls.spread / 100) * 0.72;
  const toneOpacity = 0.45 + (controls.colorIntensity / 100) * 0.55;
  const textScale = 0.65 + (controls.fontScale / 100) * 0.95;
  const toneSaturate = 0.7 + (controls.colorIntensity / 100) * 1.1;
  const toneBrightness = 0.78 + (controls.colorIntensity / 100) * 0.52;
  const glowAlpha = 0.12 + (controls.colorIntensity / 100) * 0.28;

  const placed = useMemo(
    () => buildLayout(tokens, spreadFactor),
    [tokens, spreadFactor]
  );
  const edges = useMemo(
    () => buildEdges(placed, controls.lineDensity),
    [placed, controls.lineDensity]
  );

  return (
    <div className="rounded-xl border border-white/10 bg-zinc-900/55 p-3">
      <p className="mb-2 text-xs text-zinc-400">{title}</p>
      <div
        className={[
          'relative h-[500px] overflow-hidden rounded-lg border border-white/10',
          cfg.shellBg,
        ].join(' ')}
      >
        {STAR_POSITIONS.map(point => (
          <span
            key={point}
            className={[
              'absolute h-1.5 w-1.5',
              cfg.starShape,
              cfg.star,
              point,
            ].join(' ')}
          />
        ))}

        <svg className="absolute inset-0 z-10 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={lineGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={cfg.lineStart} />
              <stop offset="50%" stopColor={cfg.lineMid} />
              <stop offset="100%" stopColor={cfg.lineEnd} />
            </linearGradient>
          </defs>
          {edges.map((edge, index) => (
            <line
              key={`edge-${edge.from}-${edge.to}`}
              x1={`${placed[edge.from]?.x || 0}%`}
              y1={`${placed[edge.from]?.y || 0}%`}
              x2={`${placed[edge.to]?.x || 0}%`}
              y2={`${placed[edge.to]?.y || 0}%`}
              stroke={`url(#${lineGradientId})`}
              strokeWidth={index % 3 === 0 ? 1.5 : 1.1}
              opacity={0.42 + (controls.lineDensity / 100) * 0.38}
            />
          ))}
        </svg>

        <div className="absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 text-center">
          <span
            className={[
              'absolute left-1/2 top-1/2 z-[-1] h-32 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl [animation:corePulse_2.6s_ease-in-out_infinite]',
              cfg.centerGlow,
            ].join(' ')}
          />
          <span
            className={[
              'absolute left-1/2 top-1/2 z-[-2] h-40 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl [animation:corePulseSoft_4.8s_ease-in-out_infinite]',
              cfg.centerGlow,
            ].join(' ')}
          />
          <p className="text-[56px] font-semibold tracking-tight text-zinc-50 [text-shadow:0_0_62px_rgba(255,255,255,0.62)]">
            {headline}
          </p>
        </div>

        {placed.map((item, index) => (
          <span
            key={`${item.token.text}-${index}`}
            className={[
              'absolute z-20 whitespace-nowrap font-semibold',
              'transition-transform duration-200 hover:scale-105',
              '[animation:tokenIn_360ms_ease-out_forwards]',
              textSizeClass[item.token.weight],
              sourceToneClass[item.token.source],
            ].join(' ')}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              transform: `translate(-50%, -50%) scale(${item.scale * textScale})`,
              animationDelay: `${index * 18}ms`,
              opacity: toneOpacity,
              filter: `saturate(${toneSaturate}) brightness(${toneBrightness})`,
              textShadow: `0 0 16px rgba(255,255,255,${glowAlpha})`,
            }}
          >
            {item.token.text}
          </span>
        ))}
      </div>
    </div>
  );
};
