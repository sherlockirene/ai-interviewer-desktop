import { useMemo } from 'react';
import { OriginalGardenWordCloud } from './OriginalGardenWordCloud';
import { ArtWordCloud } from './ArtWordCloud';
import { CenteredWordCloud } from './CenteredWordCloud';
import type { CenteredCloudVariant } from './centeredLayout';
import { deriveCloudTokens } from './deriveCloudTokens';
import { buildWordCloudEdges, buildWordCloudLayout } from './layout';
import { buildNaturalCloudLayout } from './naturalLayout';
import { TOKEN_SIZE_CLASS, WORD_CLOUD_THEME } from './theme';
import type {
  CloudEntity,
  CloudStructuredInfo,
  WordCloudControls,
} from './types';

/** 词云组件展示参数；embedded 仅改变容器外观，不改变 token 和布局。 */
export type InterviewContextWordCloudPanelProps = {
  /** 词云属于简历还是岗位上下文。 */
  entity: CloudEntity;
  /** 结构化上下文数据；由任务结果契约清洗后传入。 */
  structuredInfo: CloudStructuredInfo;
  /** 词云控制项；缺省时使用稳定的默认布局。 */
  controls?: WordCloudControls;
  /** 中文：嵌入上下文卡时去掉词云自身的卡片边框，避免视觉嵌套。 */
  frame?: 'card' | 'embedded';
  /** 新视觉仅由同源预览显式启用，正式页面确认前保持 classic。 */
  appearance?:
    | 'classic'
    | 'editorial'
    | 'art'
    | 'original-garden'
    | CenteredCloudVariant;
  /** 中文：花园原版词云的浅色背景材质，暗色不受此项影响。 */
  lightTreatment?: 'garden' | 'ink' | 'pearl' | 'edge';
};

const DEFAULT_CONTROLS: WordCloudControls = {
  spread: 54,
  lineDensity: 46,
  colorIntensity: 62,
  fontScale: 58,
  seed: 20260327,
};

export const InterviewContextWordCloudPanel = ({
  entity,
  structuredInfo,
  controls: controlsProp,
  frame = 'card',
  appearance = 'classic',
  lightTreatment = 'edge',
}: InterviewContextWordCloudPanelProps) => {
  const controls = controlsProp ?? DEFAULT_CONTROLS;
  const tokens = useMemo(
    () => deriveCloudTokens(structuredInfo, entity),
    [entity, structuredInfo]
  );
  const layout = useMemo(
    () =>
      appearance === 'editorial'
        ? buildNaturalCloudLayout(tokens, controls)
        : buildWordCloudLayout(tokens, controls),
    [tokens, controls, appearance]
  );
  const edges = useMemo(
    () =>
      appearance === 'editorial' ? [] : buildWordCloudEdges(layout, controls),
    [layout, controls, appearance]
  );
  const theme = WORD_CLOUD_THEME[entity];
  const centerNode = layout.find(item => item.isCenter);
  const headline = centerNode?.token.text || '--';
  const centerX = centerNode?.x ?? 50;
  const centerY = centerNode?.y ?? 50;
  const headlineChars = Array.from(headline).length;
  const headlineFontSize =
    headlineChars <= 6 ? 40 : headlineChars <= 10 ? 28 : 22;
  const textScale = 0.86 + (controls.fontScale / 100) * 0.26;
  // 色彩强度只控制强调色占比，不降低文字可读性或制造发光效果。
  const emphasisMix = 35 + controls.colorIntensity * 0.65;
  const lineGradientId = `word-cloud-line-${entity}`;

  if (appearance === 'original-garden')
    return (
      <OriginalGardenWordCloud
        entity={entity}
        structuredInfo={structuredInfo}
        controls={controls}
        frame={frame}
        lightTreatment={lightTreatment}
      />
    );

  if (
    appearance === 'nebula' ||
    appearance === 'constellation' ||
    appearance === 'garden'
  )
    return (
      <section data-word-cloud-panel={entity}>
        <CenteredWordCloud
          headline={headline}
          tokens={tokens.filter(token => token !== centerNode?.token)}
          variant={appearance}
        />
      </section>
    );

  if (appearance === 'art')
    return (
      <section data-word-cloud-panel={entity}>
        <ArtWordCloud
          headline={headline}
          tokens={tokens.filter(token => token !== centerNode?.token)}
        />
      </section>
    );

  return (
    <section data-word-cloud-panel={entity}>
      <div
        data-cloud-entity={entity}
        data-cloud-appearance={appearance}
        className={[
          'relative h-[360px] overflow-hidden',
          frame === 'embedded'
            ? 'rounded-none border-0 shadow-none'
            : 'rounded-xl border border-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]',
          theme.canvasClass,
          theme.panelClass,
        ].join(' ')}
      >
        {/* 装饰层只消费中央词云角色，与业务状态色和操作主题分离。 */}
        <div
          aria-hidden="true"
          data-cloud-ambient
          className="ui-cloud-ambient -left-[10%] -top-[15%]"
        />
        <div
          data-cloud-ambient
          aria-hidden="true"
          className="ui-cloud-ambient ui-cloud-ambient-secondary -bottom-[20%] -right-[15%]"
        />
        {appearance === 'classic' &&
          [
            { x: 18, y: 23 },
            { x: 78, y: 31 },
            { x: 70, y: 79 },
          ].map((star, index) => (
            <span
              key={star.x}
              aria-hidden="true"
              className="ui-cloud-star"
              style={{
                left: `${star.x}%`,
                top: `${star.y}%`,
                animationDelay: `${index * -1.7}s`,
              }}
            />
          ))}
        {appearance === 'classic' && (
          <svg
            className="absolute inset-0 z-10 h-full w-full"
            aria-hidden="true"
          >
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
                strokeWidth={index % 2 === 0 ? 0.8 : 0.6}
                opacity={0.15 + (controls.lineDensity / 100) * 0.2}
              />
            ))}
          </svg>
        )}

        <div
          data-cloud-headline-anchor
          className="absolute z-30 max-w-[80%] -translate-x-1/2 -translate-y-1/2 text-center"
          style={{
            left: `${centerX}%`,
            top: `${centerY}%`,
          }}
        >
          <div
            data-cloud-headline-shell
            className="relative inline-flex items-center justify-center"
          >
            <span
              data-cloud-headline-glow="primary"
              aria-hidden="true"
              className="ui-cloud-core-glow"
            />
            <span
              data-cloud-headline-glow="secondary"
              aria-hidden="true"
              className="ui-cloud-core-glow"
              style={{ animationDelay: '-4s', opacity: 0.3 }}
            />
            <p
              data-cloud-headline
              className="ui-cloud-headline break-words font-semibold tracking-tight"
              style={{
                fontSize: `${headlineFontSize}px`,
                lineHeight: 1.2,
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
                data-cloud-source={item.token.source}
                data-cloud-drift={
                  index % 6 === 0
                    ? 'horizontal'
                    : index % 6 === 3
                      ? 'vertical'
                      : 'still'
                }
                className={[
                  'ui-cloud-token absolute z-20 whitespace-nowrap font-medium',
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
                  opacity: 1,
                  color:
                    appearance === 'classic' && item.token.source === 'skill'
                      ? `color-mix(in srgb, var(--${entity === 'resume' ? 'ui-cloud-blue' : 'ui-cloud-teal'}) ${emphasisMix}%, var(--ui-cloud-ink))`
                      : undefined,
                  transitionDelay: `${index * 8}ms`,
                  animationDelay:
                    appearance === 'editorial'
                      ? `${index * 45}ms`
                      : `${index * -0.8}s`,
                }}
              >
                {appearance === 'editorial' ? (
                  <span
                    className="ui-cloud-word"
                    style={{
                      animationDuration: `${5 + (index % 4)}s`,
                      animationDelay: `${index * -0.7}s`,
                    }}
                  >
                    {item.token.text}
                  </span>
                ) : (
                  item.token.text
                )}
              </span>
            );
          })}
      </div>
    </section>
  );
};
