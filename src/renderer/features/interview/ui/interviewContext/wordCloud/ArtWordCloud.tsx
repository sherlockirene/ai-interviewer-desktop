// 动态文字艺术展示，只消费提取结果，不执行业务动作。
import { useId, useMemo, type CSSProperties } from 'react';
import { buildArtCloudLayout } from './artLayout';
import type { CloudToken } from './types';
/** 文字艺术组件的展示输入。 */
export interface ArtWordCloudProps {
  /** 姓名或岗位标题。 */
  headline: string;
  /** 已提取、清洗的词条。 */
  tokens: CloudToken[];
}
export const ArtWordCloud = ({ headline, tokens }: ArtWordCloudProps) => {
  const titleId = useId();
  const nodes = useMemo(() => buildArtCloudLayout(tokens), [tokens]);
  return (
    <div className="ui-art-cloud">
      <div className="ui-art-wash ui-art-wash-primary" aria-hidden="true" />
      <div className="ui-art-wash ui-art-wash-secondary" aria-hidden="true" />
      <svg
        viewBox="0 0 640 400"
        role="img"
        aria-labelledby={titleId}
        className="ui-art-canvas"
      >
        <title id={titleId}>{headline}</title>
        <g data-art-identity className="ui-art-identity">
          <path d="M40 42h24" />
          <text x="40" y="78" fontSize={headline.length > 12 ? 22 : 28}>
            {headline}
          </text>
        </g>
        <g className="ui-art-composition">
          {nodes.map((n, i) => (
            <g
              key={`${n.token.fieldKey}-${i}`}
              transform={`translate(${n.x} ${n.y})`}
            >
              <g
                className="ui-art-entry"
                style={
                  {
                    '--art-from-x': `${i % 2 ? 28 : -28}px`,
                    '--art-from-y': `${i % 3 ? 18 : -18}px`,
                    animationDelay: `${i * 65}ms`,
                  } as CSSProperties
                }
              >
                <text
                  data-art-word
                  data-tone={n.tone}
                  data-flow={i % 3}
                  className="ui-art-word"
                  fontSize={n.fontSize}
                  fontWeight={n.fontSize > 30 ? 650 : 500}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={
                    {
                      '--art-duration': `${7 + (i % 4)}s`,
                      '--art-phase': `${i * -1.1}s`,
                    } as CSSProperties
                  }
                >
                  {n.token.text}
                </text>
              </g>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
};
