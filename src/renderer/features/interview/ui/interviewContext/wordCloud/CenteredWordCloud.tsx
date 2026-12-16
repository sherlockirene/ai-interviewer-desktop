// 三种中心词云的同源展示入口。
import { useId, useMemo, type CSSProperties } from 'react';
import {
  buildCenteredCloudLayout,
  type CenteredCloudVariant,
} from './centeredLayout';
import type { CloudToken } from './types';
/** 展示输入不读取业务状态，不触发业务请求。 */
export interface CenteredWordCloudProps {
  /** 稳定中心词。 */ headline: string /** 原提取词条。 */;
  tokens: CloudToken[] /** 视觉方案。 */;
  variant: CenteredCloudVariant;
}
export const CenteredWordCloud = ({
  headline,
  tokens,
  variant,
}: CenteredWordCloudProps) => {
  const titleId = useId();
  const { center, nodes } = useMemo(
    () => buildCenteredCloudLayout(tokens, headline, variant),
    [tokens, headline, variant]
  );
  return (
    <div className="ui-centered-cloud" data-cloud-style={variant}>
      <div
        aria-hidden="true"
        className="ui-centered-field ui-centered-field-a"
      />
      <div
        aria-hidden="true"
        className="ui-centered-field ui-centered-field-b"
      />
      <div
        aria-hidden="true"
        className="ui-centered-field ui-centered-field-c"
      />
      <svg
        viewBox="0 0 640 400"
        className="ui-centered-canvas"
        role="img"
        aria-labelledby={titleId}
      >
        <title id={titleId}>{headline}</title>
        {variant === 'constellation' && (
          <g aria-hidden="true" className="ui-centered-stars">
            {Array.from({ length: 18 }, (_, i) => (
              <circle
                key={i}
                cx={42 + ((i * 137) % 550)}
                cy={38 + ((i * 73) % 322)}
                r={i % 4 === 0 ? 2 : 1}
                style={{ animationDelay: `${i * -0.6}s` }}
              />
            ))}
          </g>
        )}
        {nodes.map((n, i) => (
          <g
            key={`${n.token.fieldKey}-${i}`}
            transform={`translate(${n.x} ${n.y})`}
          >
            <g
              className="ui-centered-entry"
              style={{ animationDelay: `${i * 45}ms` }}
            >
              <text
                data-centered-word
                data-tone={n.tone}
                data-depth={i % 3}
                className="ui-centered-word"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={n.fontSize}
                fontWeight={n.token.source === 'skill' ? 600 : 450}
                style={
                  {
                    '--centered-phase': `${i * -0.9}s`,
                    '--centered-duration': `${6 + (i % 4)}s`,
                  } as CSSProperties
                }
              >
                {n.token.text}
              </text>
            </g>
          </g>
        ))}
        <text
          data-center-word
          className="ui-centered-headline"
          x="320"
          y="200"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={center.fontSize}
          fontWeight="650"
        >
          {headline}
        </text>
      </svg>
    </div>
  );
};
