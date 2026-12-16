// 中文：用生产诊断组件呈现统一材质的单题诊断与改写卡片。
import { useId } from 'react';
import {
  CandidateDimensionWorkspace,
  type CandidateDimensionWorkspaceProps,
} from 'renderer/features/interview/ui/reviewInsights/CandidateDimensionWorkspace';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

/** 中文：只接收原诊断数据和统一选择回调，不维护第二份维度状态。 */
interface SingleCardReviewReadingFlowDetailsProps
  extends CandidateDimensionWorkspaceProps {
  activeDimensionId: string;
  dimensions: Array<{ id: string; label: string; score?: number }>;
  fullRewrite: string;
  onDimensionSelect: (id: string) => void;
}

const TEXT = {
  title: '维度诊断',
  navigation: '选择要诊断的维度',
  dimensionRewrite: '维度短改写',
  dimensionScope: '随维度切换',
  fullRewrite: '完整改写',
  fullRewriteScope: '整题参考',
};

/** 中文：四项动态诊断与两种改写分开编排，复用同一维度选择状态。 */
export const SingleCardReviewReadingFlowDetails = ({
  activeDimensionId,
  dimensions,
  detail,
  evidence,
  fullRewrite,
  label,
  onDimensionSelect,
}: SingleCardReviewReadingFlowDetailsProps) => {
  const id = useId();
  const titleId = `${id}-diagnosis`;

  return (
    <section
      aria-labelledby={titleId}
      className="reading-flow-details-group"
      data-reading-review-details
    >
      <header
        className="reading-flow-details-group__toolbar"
        data-reading-details-toolbar
      >
        <h3 id={titleId}>{TEXT.title}</h3>
        <fieldset
          className="single-card-review-reading-flow__dimensions"
          data-reading-dimension-selector
        >
          <legend className="sr-only">{TEXT.navigation}</legend>
          {dimensions.map(item => (
            <button
              aria-pressed={item.id === activeDimensionId}
              data-reading-dimension-select={item.id}
              key={item.id}
              onClick={() => onDimensionSelect(item.id)}
              type="button"
            >
              <span>{item.label}</span>
              <strong
                style={{
                  color:
                    item.id === activeDimensionId
                      ? undefined
                      : typeof item.score === 'number'
                        ? getScoreColor(item.score)
                        : undefined,
                }}
              >
                {item.score}
              </strong>
            </button>
          ))}
        </fieldset>
      </header>

      <div
        className="reading-flow-details-group__diagnostics"
        data-reading-diagnostic-grid
      >
        <CandidateDimensionWorkspace
          detail={{ ...detail, rewriteExample: undefined }}
          evidence={evidence}
          label={label}
          variant="reading"
        />
      </div>

      <div
        className="reading-flow-details-group__rewrites"
        data-has-dimension-rewrite={Boolean(detail.rewriteExample)}
        data-reading-rewrite-grid
      >
        {detail.rewriteExample ? (
          <article
            aria-labelledby={`${id}-dimension-rewrite`}
            className="single-card-review-reading-flow__pane reading-flow-details-group__rewrite-card"
            data-dimension-rewrite
            data-reading-material-card
          >
            <header className="reading-flow-details-group__rewrite-heading">
              <h4 id={`${id}-dimension-rewrite`}>{TEXT.dimensionRewrite}</h4>
              <span>{TEXT.dimensionScope}</span>
            </header>
            <p>{detail.rewriteExample}</p>
          </article>
        ) : null}
        <article
          aria-labelledby={`${id}-full-rewrite`}
          className="single-card-review-reading-flow__pane reading-flow-details-group__rewrite-card"
          data-full-rewrite
          data-reading-material-card
        >
          <header className="reading-flow-details-group__rewrite-heading">
            <h4 id={`${id}-full-rewrite`}>{TEXT.fullRewrite}</h4>
            <span>{TEXT.fullRewriteScope}</span>
          </header>
          <p>{fullRewrite}</p>
        </article>
      </div>
    </section>
  );
};
