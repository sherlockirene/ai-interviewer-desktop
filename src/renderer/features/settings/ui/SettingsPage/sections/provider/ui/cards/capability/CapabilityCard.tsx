/** 中文：统一卡片骨架按受约束信息模块组合，不按域或模型名称选择布局。 */
import { useId } from 'react';
import { CapabilityCardAction } from './CapabilityCardAction';
import { CapabilityCardDeployment } from './CapabilityCardDeployment';
import { CapabilityCardField } from './CapabilityCardField';
import { CapabilityCardMenu } from './CapabilityCardMenu';
import { CapabilityProviderBrand } from './CapabilityProviderBrand';
import { CapabilityCardStatus } from './CapabilityCardStatus';
import type { CapabilityCardProps } from './capabilityCardTypes';
import {
  CapabilityPendingContext,
  useCapabilityCardActions,
} from './useCapabilityCardActions';
import './capabilityCards.css';

export function CapabilityCard(props: CapabilityCardProps) {
  return <CapabilityCardContent key={props.view.id} {...props} />;
}

/** 中文：目标身份变更时重置等待、错误与菜单，不复用旧凭据的操作状态。 */
function CapabilityCardContent(props: CapabilityCardProps) {
  const { view, copy } = props;
  const selectionDescriptionId = useId();
  const {
    dispatch: onIntent,
    pending,
    error,
  } = useCapabilityCardActions(props);
  const onAction = (actionId: string) =>
    onIntent({ cardId: view.id, type: 'action', actionId });
  const onChange = (fieldId: string, value: string) =>
    onIntent({ cardId: view.id, type: 'field', fieldId, value });
  const currentSource = view.sourceOptions.find(
    option => option.value === view.access.kind
  );
  const credential = view.access.credential;
  const deployment = view.access.deployment;
  const authorization = view.access.authorization;
  const hasFooter = Boolean(
    view.status ||
      view.footnote ||
      view.footerActions?.length ||
      view.menuActions?.length
  );
  return (
    <CapabilityPendingContext.Provider value={pending}>
      <article
        className="capability-card"
        aria-label={view.title}
        aria-describedby={
          view.selection.visible ? selectionDescriptionId : undefined
        }
        tabIndex={
          view.selection.visible && !view.selection.disabled ? 0 : undefined
        }
        onClick={event => {
          if (!view.selection.visible || view.selection.disabled) return;
          if (
            event.target instanceof Element &&
            event.target.closest(
              'button, select, input, textarea, a, summary, [role="button"], [role="option"], [role="listbox"], [role="menu"]'
            )
          )
            return;
          onIntent({ cardId: view.id, type: 'select' });
        }}
        onKeyDown={event => {
          if (
            event.target !== event.currentTarget ||
            !view.selection.visible ||
            view.selection.disabled
          )
            return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onIntent({ cardId: view.id, type: 'select' });
          }
        }}
        {...view.attributes}
        data-card-id={view.id}
        data-selected={view.selection.selected}
      >
        {view.selection.visible ? (
          <span id={selectionDescriptionId} className="sr-only">
            {view.selection.selected ? copy.selected : copy.select}
          </span>
        ) : null}
        <header className="capability-card__header">
          <div className="capability-card__identity">
            <h3 title={view.title}>
              <CapabilityProviderBrand title={view.title} attributes={view.attributes} />
              {view.title}
            </h3>
            {view.subtitle ? <p>{view.subtitle}</p> : null}
          </div>
        </header>
        <div className="capability-card__source">
          {view.sourceOptions.length > 1 ? (
            <fieldset
              className="capability-source-switch"
              aria-label={copy.source}
            >
              {view.sourceOptions.map(option => (
                <button
                  key={option.value}
                  type="button"
                  disabled={option.disabled}
                  aria-pressed={option.value === view.access.kind}
                  onClick={() =>
                    onIntent({
                      cardId: view.id,
                      type: 'source',
                      value: option.value,
                    })
                  }
                >
                  {option.label}
                </button>
              ))}
            </fieldset>
          ) : (
            <span
              className="capability-source-badge"
              data-source={view.access.kind}
            >
              {currentSource?.label ?? view.access.kind}
            </span>
          )}
        </div>
        <div className="capability-card__body">
          {view.fields.map(field => (
            <CapabilityCardField
              key={field.id}
              field={field}
              copy={copy}
              onAction={onAction}
              onChange={onChange}
            />
          ))}
          {credential ? (
            <CapabilityCardField
              field={credential}
              copy={copy}
              onAction={onAction}
              onChange={onChange}
            />
          ) : null}
          {deployment ? (
            <CapabilityCardDeployment
              deployment={deployment}
              copy={copy}
              onAction={onAction}
            />
          ) : null}
          {authorization ? (
            <div className="capability-authorization">
              <CapabilityCardStatus status={authorization.status} copy={copy} />
              {authorization.action ? (
                <CapabilityCardAction
                  action={authorization.action}
                  onAction={onAction}
                />
              ) : null}
            </div>
          ) : null}
          {view.voice ? (
            <div className="capability-voice">
              <CapabilityCardField
                field={view.voice.field}
                copy={copy}
                onAction={onAction}
                onChange={onChange}
              />
              {view.voice.preview ? (
                <div className="capability-voice__action">
                  <CapabilityCardAction
                    action={view.voice.preview}
                    compact
                    onAction={onAction}
                  />
                </div>
              ) : null}
              {view.voice.statusLabel ? (
                <span className="capability-voice__status">
                  {view.voice.statusLabel}
                </span>
              ) : null}
            </div>
          ) : null}
          {view.selection.disabled && view.selection.reason ? (
            <CapabilityCardStatus
              status={{ tone: 'neutral', label: view.selection.reason }}
              copy={copy}
            />
          ) : null}
        </div>
        {pending.size > 0 && copy.pending ? (
          <output className="capability-footnote">{copy.pending}</output>
        ) : null}
        {error ? (
          <div role="alert" className="capability-status" data-tone="warning">
            {error}
          </div>
        ) : null}
        {hasFooter ? (
          <footer data-capability-footer className="capability-card__footer">
            <div className="capability-card__meta">
              {view.status ? (
                <CapabilityCardStatus status={view.status} copy={copy} />
              ) : null}
              {view.footnote ? (
                <span className="capability-footnote">{view.footnote}</span>
              ) : null}
            </div>
            <div className="capability-actions">
              {view.footerActions?.map(action => (
                <CapabilityCardAction
                  key={action.id}
                  action={action}
                  onAction={onAction}
                />
              ))}
              <CapabilityCardMenu
                actions={view.menuActions ?? []}
                label={copy.more}
                onAction={onAction}
              />
            </div>
          </footer>
        ) : null}
      </article>
    </CapabilityPendingContext.Provider>
  );
}
