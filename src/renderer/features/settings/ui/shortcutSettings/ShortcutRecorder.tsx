import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AcceleratorDisplay } from 'renderer/shared/ui/AcceleratorDisplay';
import { formatAcceleratorForDisplay } from 'renderer/shared/utils/formatAccelerator';
import {
  type ShortcutValidationCode,
  keyboardEventToAccelerator,
  validateShortcutAccelerator,
} from 'shared/shortcut/accelerator';
import type { ShortcutScope } from 'shared/shortcut/types';

interface ShortcutRecorderProps {
  value: string;
  onChange: (accelerator: string) => void;
  onRecordingChange?: (isRecording: boolean) => void;
  disabled?: boolean;
  className?: string;
  /** 中文：当前录制来源，决定全局普通组合的命令键约束。 */
  scope?: ShortcutScope;
}

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({
  value,
  onChange,
  onRecordingChange,
  disabled = false,
  className = '',
  scope = 'local',
}) => {
  const { t } = useTranslation('settings');
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<
    ShortcutValidationCode | 'contextFailed' | null
  >(null);
  const recorderRef = useRef<HTMLButtonElement>(null);
  /** 中文：仅用于卸载清理已开启的录制上下文，避免依赖已经移除的 DOM。 */
  const recordingRef = useRef(false);

  const displayParts = useMemo(() => {
    if (!value) return [];
    const platform = window.App?.runtime?.platform ?? 'darwin';
    return formatAcceleratorForDisplay(value, platform);
  }, [value]);

  useEffect(() => {
    onRecordingChange?.(isRecording);
  }, [isRecording, onRecordingChange]);

  const startRecording = useCallback(() => {
    recordingRef.current = true;
    setError(null);
    setIsRecording(true);
    void window.App.shortcut
      .setContext({ isRecordingShortcut: true })
      .catch(() => {
        recordingRef.current = false;
        setIsRecording(false);
        setError('contextFailed');
      });
  }, []);

  useEffect(
    () => () => {
      if (recordingRef.current) {
        void window.App.shortcut
          .setContext({ isRecordingShortcut: false })
          .catch(() => {
            window.App.logger?.warn('shortcut.recording.cleanup.failed');
          });
      }
    },
    []
  );

  const stopRecording = useCallback(() => {
    recordingRef.current = false;
    setIsRecording(false);
    void window.App.shortcut
      .setContext({ isRecordingShortcut: false })
      .catch(() => {
        setError('contextFailed');
      });
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        stopRecording();
        return;
      }
      if (
        ['Control', 'Shift', 'Alt', 'Meta', 'Tab', 'CapsLock'].includes(e.key)
      )
        return;

      const runtimePlatform = window.App?.runtime?.platform ?? 'darwin';
      const accelerator = keyboardEventToAccelerator(
        { ...e, isComposing: e.nativeEvent.isComposing },
        runtimePlatform === 'darwin' ||
          runtimePlatform === 'win32' ||
          runtimePlatform === 'linux'
          ? runtimePlatform
          : 'all'
      );
      if (!accelerator) return;
      const validation = validateShortcutAccelerator(accelerator, scope);
      if (!validation.valid) {
        setError(validation.code ?? 'invalid');
        return;
      }
      setError(null);
      onChange(accelerator);
      stopRecording();
    },
    [onChange, stopRecording, scope]
  );

  const handleClick = useCallback(() => {
    if (!disabled && !isRecording) startRecording();
  }, [disabled, isRecording, startRecording]);

  const handleBlur = useCallback(() => {
    if (isRecording) stopRecording();
  }, [isRecording, stopRecording]);

  return (
    <div className="w-full min-w-0">
      <button
        ref={recorderRef}
        data-recording={isRecording}
        type="button"
        onClick={handleClick}
        onKeyDown={isRecording ? handleKeyDown : undefined}
        onBlur={handleBlur}
        className={`flex w-full items-center justify-center h-8 px-3 rounded border cursor-pointer select-none text-sm ${className} ${
          isRecording
            ? 'border-[var(--ui-action)] bg-[var(--ui-selected-surface)] text-[color:var(--ui-action)] animate-pulse'
            : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-foreground hover:border-[var(--ui-border)]'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        {isRecording ? (
          t('shortcuts.recording')
        ) : displayParts.length > 0 ? (
          <AcceleratorDisplay
            parts={displayParts}
            platform={window.App?.runtime?.platform ?? 'darwin'}
          />
        ) : (
          <span className="font-mono">{t('shortcuts.recordPlaceholder')}</span>
        )}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-[color:var(--ui-status-warning)]">
          {t(`shortcuts.errors.${error}`)}
        </p>
      )}
    </div>
  );
};
