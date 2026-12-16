import type { InterviewContextUsage } from 'lib/ai/taskSpecs/interviewContextUsage';
// 中文：展示本次请求实际使用的上下文，浮层不参与布局。
import { BookOpen, MessageSquareText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Markdown } from 'renderer/shared/ui/primitives/Markdown';
import './contextDetailPopover.css';

interface ContextDetailPopoverProps {
  kind: 'shortTerm' | 'knowledge';
  usage: InterviewContextUsage;
  label: string;
}
export function ContextDetailPopover({
  kind,
  usage,
  label,
}: ContextDetailPopoverProps) {
  const { t } = useTranslation('interview');
  const [open, setOpen] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const scrollArea = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({
    left: 12,
    anchor: 12,
    below: false,
    available: 300,
  });
  const button = useRef<HTMLButtonElement>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = () => {
    clearTimeout(timeout.current);
    const rect = button.current?.getBoundingClientRect();
    if (rect) {
      const below =
        rect.top < 250 && window.innerHeight - rect.bottom > rect.top;
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - 422)),
        anchor: below ? rect.bottom : window.innerHeight - rect.top,
        below,
        available: Math.max(
          60,
          (below ? window.innerHeight - rect.bottom : rect.top) - 100
        ),
      });
    }
    setOpen(true);
  };
  const close = () => {
    timeout.current = setTimeout(() => setOpen(false), 140);
  };
  useEffect(() => () => clearTimeout(timeout.current), []);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [open]);
  useEffect(() => {
    if (!open || !scrollArea.current) return;
    const area = scrollArea.current;
    const update = () =>
      setHasMore(area.scrollTop + area.clientHeight < area.scrollHeight - 1);
    update();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(update);
    observer?.observe(area);
    area.addEventListener('scroll', update);
    return () => {
      observer?.disconnect();
      area.removeEventListener('scroll', update);
    };
  }, [open, kind, usage.details, position.available]);
  const details = usage.details;
  const entries = details?.[kind];
  return (
    <>
      <button
        ref={button}
        type="button"
        className="context-detail-trigger"
        aria-expanded={open}
        onMouseEnter={show}
        onMouseLeave={close}
        onFocus={show}
        onBlur={close}
        onClick={show}
      >
        {label}
      </button>
      {open &&
        createPortal(
          <div
            className="context-detail-bridge"
            data-side={position.below ? 'below' : 'above'}
            style={{
              left: position.left,
              ...(position.below
                ? { top: position.anchor }
                : { bottom: position.anchor }),
            }}
            onMouseEnter={() => clearTimeout(timeout.current)}
            onMouseLeave={close}
          >
            <section
              className="context-detail-panel"
              aria-label={t(
                kind === 'shortTerm'
                  ? 'contextUsage.historyDetail'
                  : 'contextUsage.knowledgeDetail'
              )}
            >
              <header>
                <span className="context-detail-icon">
                  {kind === 'shortTerm' ? (
                    <MessageSquareText size={17} />
                  ) : (
                    <BookOpen size={17} />
                  )}
                </span>
                <span>
                  <strong>
                    {t(
                      kind === 'shortTerm'
                        ? 'contextUsage.historyDetail'
                        : 'contextUsage.knowledgeDetail'
                    )}
                  </strong>
                  <small>
                    {t(
                      kind === 'shortTerm'
                        ? 'contextUsage.historyHint'
                        : 'contextUsage.knowledgeHint'
                    )}
                  </small>
                </span>
                <span className="context-detail-count">{label}</span>
              </header>
              <div
                ref={scrollArea}
                className={`context-detail-scroll ${hasMore ? 'context-detail-scroll--more' : ''}`}
                style={{ maxHeight: Math.min(340, position.available) }}
              >
                {!details ? (
                  <p>{t('contextUsage.unavailable')}</p>
                ) : !entries?.length ? (
                  <p>{t('contextUsage.empty')}</p>
                ) : kind === 'shortTerm' ? (
                  details.shortTerm.map((item, index) => (
                    <div className="context-detail-item" key={index}>
                      <div className="context-detail-meta">
                        {t('contextUsage.round', { count: index + 1 })}
                      </div>
                      <strong>{item.question}</strong>
                      {item.answer && <p>{item.answer}</p>}
                    </div>
                  ))
                ) : (
                  details.knowledge.map((item, index) => {
                    // 章节前缀是发送正文的一部分，单独排版但不省略其文字。
                    const chapter =
                      item.content.match(/^章节：[ \t]*([^\n]*)\n/);
                    const chapterTitle = chapter?.[1] ?? item.sectionPath?.join(' / ');
                    const body = chapter
                      ? item.content.slice(chapter[0].length)
                      : item.content;
                    const sameSource =
                      index > 0 &&
                      item.source &&
                      item.source === details.knowledge[index - 1].source;
                    return (
                      <div
                        className="context-detail-item context-detail-knowledge"
                        key={index}
                      >
                        {(!sameSource || item.score !== undefined || item.pageNumber !== undefined) && (
                          <div className="context-detail-meta">
                            <span>
                              {item.source && !sameSource
                                ? `${t('contextUsage.source')} · ${item.source}`
                                : ''}
                            </span>
                            {item.pageNumber !== undefined && (
                              <span>{t('contextUsage.page', { count: item.pageNumber })}</span>
                            )}
                            {item.score !== undefined && (
                              <span>
                                {t(item.contextExpanded ? 'contextUsage.matchedSimilarity' : 'contextUsage.similarity')}{' '}
                                {item.score.toFixed(3)}
                              </span>
                            )}
                          </div>
                        )}
                        {chapterTitle && (
                          <div className="context-detail-chapter">
                            {chapterTitle}
                          </div>
                        )}
                        {body && (
                          <Markdown
                            content={body}
                            compact
                            inheritFontSize
                            inheritLineHeight
                            className="context-detail-markdown"
                          />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>,
          document.body
        )}
    </>
  );
}
