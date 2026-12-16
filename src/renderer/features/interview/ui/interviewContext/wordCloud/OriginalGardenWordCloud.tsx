import { useMemo } from 'react';
import { deriveCloudTokens } from './deriveCloudTokens';
import { buildWordCloudEdges, buildWordCloudLayout } from './layout';
import { WORD_CLOUD_THEME } from './theme';

/** 原版词级字号，保持主题改造前的视觉层级。 */
const TOKEN_SIZE_CLASS: Record<number, string> = {
  1: 'text-[length:var(--ui-font-size-12px)]',
  2: 'text-[length:var(--ui-font-size-14px)]',
  3: 'text-[length:var(--ui-font-size-16px)]',
  4: 'text-[length:var(--ui-font-size-19px)]',
};
import type {
  CloudEntity,
  CloudStructuredInfo,
  WordCloudControls,
} from './types';

/** 词云组件展示参数；embedded 仅改变容器外观，不改变 token 和布局。 */
export type OriginalGardenWordCloudProps = {
  /** 词云属于简历还是岗位上下文。 */
  entity: CloudEntity;
  /** 结构化上下文数据；由任务结果契约清洗后传入。 */
  structuredInfo: CloudStructuredInfo;
  /** 词云控制项；缺省时使用稳定的默认布局。 */
  controls?: WordCloudControls;
  /** 中文：嵌入上下文卡时去掉词云自身的卡片边框，避免视觉嵌套。 */
  frame?: 'card' | 'embedded';
  /** 浅色材质对照；garden 保留既有预览，其他值不影响暗色表现。 */
  lightTreatment?: 'garden' | 'ink' | 'pearl' | 'edge';
};

const DEFAULT_CONTROLS: WordCloudControls = {
  spread: 54,
  lineDensity: 46,
  colorIntensity: 62,
  fontScale: 58,
  seed: 20260327,
};

const STAR_POINTS = [
  'left-[18%] top-[24%]',
  'left-[75%] top-[28%]',
  'left-[69%] top-[72%]',
];

export const OriginalGardenWordCloud = ({
  entity,
  structuredInfo,
  controls: controlsProp,
  frame = 'card',
  lightTreatment = 'garden',
}: OriginalGardenWordCloudProps) => {
  const controls = controlsProp ?? DEFAULT_CONTROLS;
  const tokens = useMemo(
    () => deriveCloudTokens(structuredInfo, entity),
    [entity, structuredInfo]
  );
  const layout = useMemo(
    () => buildWordCloudLayout(tokens, controls, 'original'),
    [tokens, controls]
  );
  const edges = useMemo(
    () => buildWordCloudEdges(layout, controls),
    [layout, controls]
  );
  const theme = {
    ...WORD_CLOUD_THEME[entity],
    centerGlowPrimary: 'bg-[var(--ui-cloud-glow-teal)]',
    centerGlowSecondary: 'bg-[var(--ui-cloud-glow-blue)]',
    starClass:
      'bg-[var(--ui-cloud-violet)] shadow-[0_0_9px_var(--ui-cloud-glow-violet)]',
    starShapeClass:
      entity === 'resume' ? 'rounded-full' : 'rotate-45 rounded-[2px]',
  };
  const centerNode = layout.find(item => item.isCenter);
  const headline = centerNode?.token.text || '--';
  const centerX = centerNode?.x ?? 50;
  const centerY = centerNode?.y ?? 50;
  const headlineChars = Array.from(headline).length;
  const headlineFontSize =
    headlineChars <= 6 ? 56 : headlineChars <= 10 ? 50 : 42;
  const textScale = 0.86 + (controls.fontScale / 100) * 0.26;
  const toneOpacity = 0.5 + (controls.colorIntensity / 100) * 0.45;
  const toneSaturate = 0.72 + (controls.colorIntensity / 100) * 1.08;
  const glowAlpha = 0.1 + (controls.colorIntensity / 100) * 0.28;
  const lineGradientId = `word-cloud-line-${entity}`;

  return (
    <section data-word-cloud-panel={entity}>
      <div
        data-cloud-style="garden"
        data-light-treatment={lightTreatment}
        className={[
          'ui-centered-cloud ui-original-garden relative h-[420px] overflow-hidden',
          frame === 'embedded'
            ? 'rounded-none border-0 shadow-none'
            : 'rounded-xl border border-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]',
        ].join(' ')}
      >
        {/* 光晕属于背景，不能嵌入 z-30 的中心词叠层，否则会覆盖周围词条。 */}
        <div
          data-cloud-background
          className="pointer-events-none absolute inset-0 z-0"
          aria-hidden="true"
        >
          <span
            aria-hidden="true"
            className="ui-centered-field ui-centered-field-a"
          />
          <span
            aria-hidden="true"
            className="ui-centered-field ui-centered-field-b"
          />
          <span
            aria-hidden="true"
            className="ui-centered-field ui-centered-field-c"
          />
          <span
            data-cloud-headline-glow="primary"
            className={[
              'pointer-events-none absolute left-1/2 top-1/2 z-0 h-32 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl',
              'word-cloud-center-pulse',
              theme.centerGlowPrimary,
            ].join(' ')}
            style={{ left: `${centerX}%`, top: `${centerY}%` }}
            aria-hidden="true"
          />
          <span
            data-cloud-headline-glow="secondary"
            className={[
              'pointer-events-none absolute left-1/2 top-1/2 z-0 h-40 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl',
              'word-cloud-center-pulse-soft',
              theme.centerGlowSecondary,
            ].join(' ')}
            style={{ left: `${centerX}%`, top: `${centerY}%` }}
            aria-hidden="true"
          />
        </div>
        {STAR_POINTS.map(point => (
          <span
            key={point}
            data-cloud-star
            className={[
              'absolute h-1.5 w-1.5',
              point,
              theme.starClass,
              theme.starShapeClass,
            ].join(' ')}
          />
        ))}

        <svg className="absolute inset-0 z-10 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient
              id={lineGradientId}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={theme.lineStart} />
              <stop offset="50%" stopColor={theme.lineMid} />
              <stop offset="100%" stopColor={theme.lineEnd} />
            </linearGradient>
          </defs>
          {edges.map((edge, index) => (
            <line
              key={`${edge.from}-${edge.to}`}
              data-cloud-edge
              x1={`${layout[edge.from]?.x || 0}%`}
              y1={`${layout[edge.from]?.y || 0}%`}
              x2={`${layout[edge.to]?.x || 0}%`}
              y2={`${layout[edge.to]?.y || 0}%`}
              stroke={`url(#${lineGradientId})`}
              strokeWidth={index % 2 === 0 ? 1.5 : 1.2}
              opacity={0.34 + (controls.lineDensity / 100) * 0.5}
            />
          ))}
        </svg>

        <div
          data-cloud-headline-anchor
          className="absolute z-30 -translate-x-1/2 -translate-y-1/2 text-center"
          style={{
            left: `${centerX}%`,
            top: `${centerY}%`,
          }}
        >
          <div
            data-cloud-headline-shell
            className="relative inline-flex items-center justify-center"
          >
            <p
              data-cloud-headline
              className="word-cloud-headline-pulse whitespace-nowrap font-semibold tracking-tight leading-none text-[var(--ui-cloud-ink)]"
              style={{
                fontSize: `${headlineFontSize}px`,
                lineHeight: 1.04,
                textShadow:
                  'var(--cloud-token-shadow, 0 0 56px var(--ui-cloud-glow-blue))',
              }}
            >
              {headline}
            </p>
          </div>
        </div>

        {layout
          .filter(item => !item.isCenter)
          .map((item, index) => {
            const baseSize = Math.max(1, Math.min(4, item.token.weight));
            return (
              <span
                key={item.id}
                data-cloud-token
                className={[
                  'absolute z-20 whitespace-nowrap font-semibold',
                  'transition-transform duration-200 hover:scale-105',
                  TOKEN_SIZE_CLASS[baseSize],
                  theme.tokenToneClass[item.token.source],
                ].join(' ')}
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  transform: `translate(-50%, -50%) scale(${
                    item.scale * textScale
                  })`,
                  opacity: `var(--cloud-token-opacity, ${toneOpacity})`,
                  filter: `saturate(var(--cloud-token-saturation, ${toneSaturate}))`,
                  textShadow: `var(--cloud-token-shadow, 0 0 16px color-mix(in srgb, var(--ui-cloud-glow-blue) ${glowAlpha * 100}%, transparent))`,
                  transitionDelay: `${index * 8}ms`,
                }}
              >
                {item.token.text}
              </span>
            );
          })}
      </div>
    </section>
  );
};
