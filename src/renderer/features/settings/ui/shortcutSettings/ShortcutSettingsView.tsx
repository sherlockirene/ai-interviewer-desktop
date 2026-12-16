import {
  Camera,
  Mic,
  Monitor,
  PanelRight,
  Power,
  PowerOff,
  Sparkles,
  SquarePen,
} from 'lucide-react';
import type React from 'react';
import { Fragment, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { validateShortcutAccelerator } from 'shared/shortcut/accelerator';
import type {
  ShortcutAction,
  ShortcutBinding,
  ShortcutConflict,
  ShortcutScope,
} from 'shared/shortcut/types';
import type { ShortcutActionId } from 'shared/shortcut/types';
import { ShortcutRecorder } from './ShortcutRecorder';
import { useShortcutConfig } from './useShortcutConfig';

const categoryIcon: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  window: Monitor,
  capture: Camera,
  stt: Mic,
  ai: Sparkles,
  prompter: PanelRight,
  session: SquarePen,
};

const conflictStyles: Record<string, string> = {
  error: 'text-[color:var(--ui-status-error)]',
  warning: 'text-[color:var(--ui-status-warning)]',
  info: 'text-[color:var(--ui-status-info)]',
};

export const ShortcutSettingsView: React.FC = () => {
  const { t } = useTranslation('settings');
  const {
    config,
    actions,
    isLoading,
    saveError,
    updateBinding,
    resetDefaults,
  } = useShortcutConfig();
  const [conflictsByBinding, setConflictsByBinding] = useState<
    Record<string, ShortcutConflict[]>
  >({});

  // Pre-build maps for quick lookup by actionId
  const localBindingsMap = useMemo(() => {
    const map = new Map<string, ShortcutBinding>();
    for (const b of config?.bindings ?? []) {
      if (b.scope === 'local') map.set(b.actionId, b);
    }
    return map;
  }, [config?.bindings]);

  const globalBindingsMap = useMemo(() => {
    const map = new Map<string, ShortcutBinding>();
    for (const b of config?.bindings ?? []) {
      if (b.scope === 'global') map.set(b.actionId, b);
    }
    return map;
  }, [config?.bindings]);

  /** 中文：录制、启停和新增来源共用一份错误展示索引，不改变绑定状态。 */
  const presentConflicts = useCallback((conflicts: ShortcutConflict[]) => {
    const map: Record<string, ShortcutConflict[]> = {};
    for (const conflict of conflicts) {
      for (const bindingId of conflict.affectedBindings) {
        if (!map[bindingId]) map[bindingId] = [];
        map[bindingId].push(conflict);
      }
    }
    setConflictsByBinding(map);
  }, []);

  const handleAcceleratorChange = useCallback(
    async (binding: ShortcutBinding, newAccelerator: string) => {
      const result = await updateBinding({
        ...binding,
        accelerator: newAccelerator,
      });
      presentConflicts(result.conflicts);
    },
    [updateBinding, presentConflicts]
  );

  const handleToggleEnabled = useCallback(
    async (binding: ShortcutBinding) => {
      const result = await updateBinding({
        ...binding,
        enabled: !binding.enabled,
      });
      presentConflicts(result.conflicts);
    },
    [updateBinding, presentConflicts]
  );

  const handleRecordNewScope = useCallback(
    async (actionId: string, scope: ShortcutScope, accelerator: string) => {
      const newBinding: ShortcutBinding = {
        id: `user-${actionId}-${scope}-${Date.now()}`,
        actionId: actionId as ShortcutActionId,
        accelerator,
        scope,
        enabled: true,
        platform: 'all',
        priority: 0,
        source: 'user',
      };
      const result = await updateBinding(newBinding);
      presentConflicts(result.conflicts);
    },
    [updateBinding, presentConflicts]
  );

  const handleRecord = useCallback(
    (
      actionId: string,
      scope: ShortcutScope,
      binding: ShortcutBinding | undefined,
      accelerator: string
    ) => {
      if (binding) {
        handleAcceleratorChange(binding, accelerator);
      } else {
        handleRecordNewScope(actionId, scope, accelerator);
      }
    },
    [handleAcceleratorChange, handleRecordNewScope]
  );

  const getBindingConflicts = (
    bindingId: string | undefined
  ): ShortcutConflict[] => {
    if (!bindingId) return [];
    const reported = conflictsByBinding[bindingId] ?? [];
    const binding = config?.bindings.find(item => item.id === bindingId);
    if (!binding?.enabled || reported.length > 0) return reported;
    const validation = validateShortcutAccelerator(
      binding.accelerator,
      binding.scope
    );
    return validation.valid
      ? []
      : [
          {
            level: 'error',
            source: 'validation',
            code: validation.code,
            message: validation.error ?? 'Invalid shortcut',
            affectedBindings: [bindingId],
          },
        ];
  };

  if (isLoading || !config) {
    return (
      <div className="text-muted-foreground text-sm p-4">
        {t('shortcuts.loading')}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-shortcut-settings>
      {saveError && (
        <p role="alert" className="text-sm text-[color:var(--ui-status-error)]">
          {t('shortcuts.errors.saveFailed')}
        </p>
      )}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">
          {t('shortcuts.title')}
        </h3>
        <button
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => resetDefaults()}
        >
          {t('shortcuts.restoreDefaults')}
        </button>
      </div>

      <div
        data-shortcut-grid
        data-settings-module-card="shortcuts"
        className="grid grid-cols-[1fr_minmax(140px,auto)_48px_minmax(140px,auto)_48px] gap-x-3 gap-y-1 items-center"
      >
        {/* Header row */}
        <div
          data-shortcut-heading
          className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-1"
        >
          {t('shortcuts.action')}
        </div>
        <div
          data-shortcut-heading
          className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-1"
        >
          {t('shortcuts.localShortcut')}
        </div>
        <div data-shortcut-heading />{' '}
        {/* empty header for local toggle column */}
        <div
          data-shortcut-heading
          className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-3 py-1"
        >
          {t('shortcuts.globalShortcut')}
        </div>
        <div data-shortcut-heading />{' '}
        {/* empty header for global toggle column */}
        {/* Divider */}
        <div
          data-shortcut-heading
          className="col-span-5 border-t border-[var(--ui-border)]"
        />
        {actions.map((action: ShortcutAction) => {
          const localBinding = localBindingsMap.get(action.id);
          const globalBinding = globalBindingsMap.get(action.id);
          const localConflicts = getBindingConflicts(localBinding?.id);
          const globalConflicts = getBindingConflicts(globalBinding?.id);

          return (
            <Fragment key={action.id}>
              {/* Col 1: Action */}
              <div
                data-shortcut-cell="action"
                className="flex items-start gap-2 px-3 py-2 min-w-0"
              >
                {(() => {
                  const Icon = categoryIcon[action.category];
                  return Icon ? (
                    <Icon className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                  ) : null;
                })()}
                <div className="min-w-0">
                  <div className="text-sm text-foreground truncate">
                    {t(`shortcuts.actions.${action.id}.label`)}
                  </div>
                  <div className="text-xs text-[color:var(--ui-text-subtle)] truncate">
                    {t(`shortcuts.actions.${action.id}.description`)}
                  </div>
                </div>
              </div>

              {/* Col 2: Local Recorder */}
              <div
                data-shortcut-cell="local"
                data-scope-label={t('shortcuts.localShortcut')}
                className="flex items-center justify-center px-3 py-2"
              >
                {action.allowScopes.includes('local') ? (
                  <ShortcutRecorder
                    value={localBinding?.accelerator ?? ''}
                    onChange={acc =>
                      handleRecord(action.id, 'local', localBinding, acc)
                    }
                    disabled={localBinding ? !localBinding.enabled : false}
                  />
                ) : (
                  <span className="text-[color:var(--ui-text-subtle)] text-sm">
                    {t('shortcuts.notAvailable')}
                  </span>
                )}
              </div>

              {/* Col 3: Local Toggle */}
              <div
                data-shortcut-cell="local-toggle"
                className="flex items-center"
              >
                {localBinding ? (
                  <button
                    className={`p-1 rounded text-xs transition-colors cursor-pointer ${localBinding.enabled ? 'text-[color:var(--ui-action)] hover:text-[color:var(--ui-action)]' : 'text-muted-foreground hover:text-foreground'}`}
                    onClick={() => handleToggleEnabled(localBinding)}
                  >
                    {localBinding.enabled ? (
                      <Power className="w-4 h-4" />
                    ) : (
                      <PowerOff className="w-4 h-4" />
                    )}
                  </button>
                ) : null}
              </div>

              {/* Col 4: Global Recorder */}
              <div
                data-shortcut-cell="global"
                data-scope-label={t('shortcuts.globalShortcut')}
                className="flex items-center justify-center px-3 py-2"
              >
                {action.allowScopes.includes('global') ? (
                  <ShortcutRecorder
                    value={globalBinding?.accelerator ?? ''}
                    scope="global"
                    onChange={acc =>
                      handleRecord(action.id, 'global', globalBinding, acc)
                    }
                    disabled={globalBinding ? !globalBinding.enabled : false}
                  />
                ) : (
                  <span className="text-[color:var(--ui-text-subtle)] text-sm">
                    {t('shortcuts.notAvailable')}
                  </span>
                )}
              </div>

              {/* Col 5: Global Toggle */}
              <div
                data-shortcut-cell="global-toggle"
                className="flex items-center"
              >
                {globalBinding ? (
                  <button
                    className={`p-1 rounded text-xs transition-colors cursor-pointer ${globalBinding.enabled ? 'text-[color:var(--ui-action)] hover:text-[color:var(--ui-action)]' : 'text-muted-foreground hover:text-foreground'}`}
                    onClick={() => handleToggleEnabled(globalBinding)}
                  >
                    {globalBinding.enabled ? (
                      <Power className="w-4 h-4" />
                    ) : (
                      <PowerOff className="w-4 h-4" />
                    )}
                  </button>
                ) : null}
              </div>

              {/* Conflicts rows */}
              {(localConflicts.length > 0 || globalConflicts.length > 0) && (
                <div data-shortcut-conflicts className="col-span-5">
                  {localConflicts.map(c => (
                    <div
                      key={`local-${c.level}-${c.source}-${c.message}`}
                      className={`text-xs leading-tight mt-0.5 ${conflictStyles[c.level] ?? 'text-muted-foreground'}`}
                    >
                      {c.code ? t(`shortcuts.errors.${c.code}`) : c.message}
                    </div>
                  ))}
                  {globalConflicts.map(c => (
                    <div
                      key={`global-${c.level}-${c.source}-${c.message}`}
                      className={`text-xs leading-tight mt-0.5 ${conflictStyles[c.level] ?? 'text-muted-foreground'}`}
                    >
                      {c.code ? t(`shortcuts.errors.${c.code}`) : c.message}
                    </div>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
};
