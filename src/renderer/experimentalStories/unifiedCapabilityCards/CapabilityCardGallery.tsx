/** 中文：隔离画廊把用户意图适配为内存快照，生产卡片只负责展示。 */
import { useState } from 'react';
import { CapabilityCard } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/capability/CapabilityCard';
import './capabilityCardGallery.css';
import { previewVariant } from './capabilityCardPreviewData';
import {
  CARD_COPY,
  GALLERY_COPY,
  SOURCE_LABELS,
} from './capabilityCardPreviewData';
import { applyPreviewIntent } from './capabilityCardPreviewState';
import type {
  CapabilityCardIntent,
  CapabilityCardScenario,
} from './capabilityCardTypes';

export interface CapabilityCardGalleryProps {
  /** 中文：模块组合场景。 */
  scenarios: readonly CapabilityCardScenario[];
  /** 中文：画廊的本地化标题。 */
  title: string;
  /** 中文：扩展能力场景说明，防止误认为已接入真实服务。 */
  note?: string;
  /** 中文：固定窄宽度，验证与 Provider 无关的空间稳定性。 */
  narrow?: boolean;
}

export function CapabilityCardGallery({
  scenarios,
  title,
  note,
  narrow,
}: CapabilityCardGalleryProps) {
  const [views, setViews] = useState(() =>
    scenarios.map(scenario => previewVariant(scenario))
  );
  const [feedback, setFeedback] = useState(GALLERY_COPY.feedback);
  const handleIntent = (intent: CapabilityCardIntent) => {
    setFeedback(
      intent.type === 'source'
        ? `${CARD_COPY.source} · ${SOURCE_LABELS[intent.value]}`
        : `${views.find(view => view.id === intent.cardId)?.title ?? ''} · ${intent.type === 'field' ? intent.value : intent.type === 'select' ? CARD_COPY.selected : intent.actionId}`
    );
    setViews(current => {
      const target = current.find(view => view.id === intent.cardId);
      if (!target) return current;
      if (intent.type === 'select')
        return current.map(view =>
          view.domain === target.domain
            ? {
                ...view,
                selection: {
                  ...view.selection,
                  selected: view.id === target.id,
                },
              }
            : view
        );
      if (intent.type === 'source') {
        const next = scenarios.find(scenario => scenario.key === target.id)
          ?.variants[intent.value];
        return next
          ? current.map(view =>
              view.id === target.id ? structuredClone(next) : view
            )
          : current;
      }
      return current.map(view =>
        view.id === intent.cardId ? applyPreviewIntent(view, intent) : view
      );
    });
  };
  return (
    <div
      className="capability-card-experiment"
      data-narrow={narrow || undefined}
    >
      <div className="uc-gallery">
        <div className="uc-gallery__header">
          <h2>{title}</h2>
          <p>{note ?? GALLERY_COPY.note}</p>
        </div>
        <div className="uc-gallery__grid">
          {views.map((view, index) => (
            <div className="uc-gallery__entry" key={view.id}>
              <span className="uc-gallery__category">
                {scenarios[index].category}
              </span>
              <CapabilityCard
                view={view}
                copy={CARD_COPY}
                onIntent={handleIntent}
              />
            </div>
          ))}
        </div>
        <output className="uc-gallery__feedback">{feedback}</output>
      </div>
    </div>
  );
}
