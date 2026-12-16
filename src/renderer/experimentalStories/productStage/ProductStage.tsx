import { ArrowDown, ArrowRight, Play, RotateCcw } from 'lucide-react';
// 中文：完整工作台先登场，用户进入探索后再启动镜头；外围控件属于官网。
import { ProductStageGuidePopover } from './ProductStageGuidePopover';
import { stageNarration } from './guideNarration';
import { STAGE_HEIGHT, STAGE_WIDTH } from './stageCanvas';
import type { StageStep } from './stageTimeline';
import { useProductStageController } from './useProductStageController';
import { useStageWebsiteBridge } from './useStageWebsiteBridge';
import './productStage.css';

export interface ProductStageProps {
  /** 进入探索后播放导览；页面加载时始终保持完整软件首屏。 */
  autoPlay?: boolean;
  failure?: boolean;
  /** 官网宿主拥有标题与 CTA；嵌入模式只呈现软件并回报就绪状态。 */
  embedded?: boolean;
  /** 当前官网加载尝试身份。 */
  websiteRun?: string;
}
export function ProductStage({
  autoPlay = true,
  failure = false,
  embedded = false,
  websiteRun = '',
}: ProductStageProps) {
  const {
    frame,
    box,
    status,
    step,
    guideRect,
    width,
    generation,
    expanded,
    reduced,
    takeover,
    explore,
    hasExplored,
    intro,
    choose,
    retry,
    setExpanded,
    guideCaption,
    guidePaused,
    guideCueReady,
    guideTimingKey,
    guideDurationMs,
    toggleGuidePause,
  } = useProductStageController({
    autoPlay,
    failure,
    guideOnSmallScreens: embedded,
  });
  useStageWebsiteBridge({
    embedded,
    runId: websiteRun,
    ready: status !== 'loading' && status !== 'error',
    expanded,
    setExpanded,
    explore,
    choose,
    onDismiss: takeover,
  });
  const unavailable = status === 'loading' || status === 'error';
  return (
    <main
      className="ps-page"
      data-stage-embedded={embedded}
      data-stage-status={status}
      data-camera="full"
      data-reduced-motion={reduced}
    >
      {!embedded && (
        <nav className="ps-nav">
          <a className="ps-brand" href="#stage">
            面试舱<span className="ps-wordmark">INTERVIEWPOD</span>
          </a>
          <a className="ps-nav-link" href="https://www.simpleloop.cn/download">
            下载桌面端 <ArrowRight size={15} />
          </a>
        </nav>
      )}
      <div className={`ps-hero${embedded ? ' ps-hero-embedded' : ''}`}>
        {!embedded && (
          <div className="ps-copy">
            <header className="ps-heading">
              <h1>
                让每次面试，
                <br />
                <span>
                  成为下一次
                  <br className="ps-title-break" />
                  的准备。
                </span>
              </h1>
              <p className="ps-description">
                <span
                  key={hasExplored ? step : 'landing'}
                  className="ps-description-scene"
                >
                  {hasExplored
                    ? stageNarration[step].body
                    : '从容应对，认真复盘。让每一次经历，都成为继续向前的底气。'}
                </span>
              </p>
            </header>
            <div className="ps-actions">
              <button
                type="button"
                className="ps-primary"
                onClick={status === 'error' ? retry : explore}
              >
                <Play size={14} fill="currentColor" />
                亲自探索
                <ArrowRight size={16} />
              </button>
              <a
                className="ps-secondary"
                href="https://www.simpleloop.cn/download"
              >
                下载桌面端
                <ArrowDown size={15} />
              </a>
            </div>
          </div>
        )}
        <section
          className={`ps-product ${expanded ? 'ps-expanded' : ''}`}
          id="stage"
          aria-label="交互产品舞台"
        >
          <div
            className="ps-viewport"
            ref={box}
            style={{ height: (width * STAGE_HEIGHT) / STAGE_WIDTH }}
          >
            <div
              className="ps-base-scale"
              style={{ transform: `scale(${width / STAGE_WIDTH})` }}
            >
              <div className="ps-application-frame">
                {(!failure || generation > 0) && (
                  <iframe
                    key={generation}
                    ref={frame}
                    title="面试舱交互演示"
                    src="iframe.html?id=marketing-product-stage--application&viewMode=story"
                    width={STAGE_WIDTH}
                    height={STAGE_HEIGHT}
                  />
                )}
              </div>
            </div>
            {status === 'loading' && (
              <output className="ps-loading">
                <div className="ps-loading-orbit" />
                <span>正在准备完整工作台</span>
                <small>正式界面 · 示例数据</small>
              </output>
            )}
            {status === 'error' && (
              <div className="ps-loading" role="alert">
                <span>演示暂时没有准备好</span>
                <button className="ps-primary" type="button" onClick={retry}>
                  重新加载
                  <RotateCcw size={15} />
                </button>
              </div>
            )}
            {status === 'intro' && (
              <ProductStageGuidePopover
                viewportRef={box}
                target={guideRect}
                step={step}
                action={guideCaption}
                durationMs={guideDurationMs}
                timingKey={guideTimingKey}
                cueReady={guideCueReady}
                paused={guidePaused}
                onTogglePause={toggleGuidePause}
                onTakeover={takeover}
              />
            )}
          </div>
          <footer className="ps-stage-footer">
            <span className="ps-stage-label">
              {status === 'complete'
                ? '导览完成'
                : status === 'intro'
                  ? `正在探索 / ${stageNarration[step].label}`
                  : hasExplored
                    ? `示例数据 / ${stageNarration[step].label}`
                    : '完整工作台 · 示例数据'}
            </span>
            {status === 'complete' && (
              <output className="ps-stage-complete-hint">
                现在，点击任意会话或功能，开启你的自由探索。
              </output>
            )}
            <div className="ps-stage-actions">
              {hasExplored && (
                <button type="button" onClick={intro} disabled={unavailable}>
                  <RotateCcw size={12} />
                  重播导览
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  takeover();
                  setExpanded(value => !value);
                }}
                disabled={unavailable}
              >
                {expanded ? '收起体验' : '展开体验'}
                <ArrowRight size={13} />
              </button>
            </div>
          </footer>
        </section>
      </div>
      {expanded && (
        <button
          type="button"
          className="ps-expanded-dismiss"
          aria-label="点击空白处退出全屏体验"
          onClick={event => {
            if (event.detail === 0) takeover();
            setExpanded(false);
          }}
        />
      )}
      <section className="ps-chapters" aria-label="探索产品能力">
        {(Object.keys(stageNarration) as StageStep[]).map((key, index) => (
          <button
            type="button"
            key={key}
            className={`ps-chapter ${hasExplored && step === key ? 'ps-chapter-active' : ''}`}
            onClick={() => choose(key)}
            disabled={unavailable}
          >
            <span className="ps-chapter-index">0{index + 1}</span>
            <span>
              <strong>{stageNarration[key].title}</strong>
              <small>{stageNarration[key].body}</small>
            </span>
            <ArrowRight size={17} />
          </button>
        ))}
      </section>
    </main>
  );
}
