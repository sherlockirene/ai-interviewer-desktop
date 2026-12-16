// Preview-only adapter for the shared device selector; no settings are persisted.
import { useEffect, useRef, useState } from 'react';
import { DeviceSelect } from 'renderer/shared/ui/primitives/DeviceSelect';

interface Props {
  provider: 'ollama' | 'deepseek';
}

/** Display locally controlled model and credential selectors in the experiment. */
export function CapabilityHealthPreviewFields({ provider }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<'model' | 'credential' | null>(null);
  const [model, setModel] = useState(
    provider === 'ollama' ? 'gemma3:4b' : 'deepseek-chat'
  );
  const [credential, setCredential] = useState('primary');
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const models =
    provider === 'ollama'
      ? ['gemma3:4b', 'llama3.1:8b']
      : ['deepseek-chat', 'deepseek-reasoner'];
  return (
    <div
      ref={root}
      className="capability-health-preview__fields"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpen(null);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          const trigger = root.current?.querySelector<HTMLButtonElement>(
            `[data-preview-trigger="${open}"] button[aria-haspopup]`
          );
          setOpen(null);
          trigger?.focus();
        }
        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && open) {
          const list =
            root.current?.querySelector<HTMLElement>('[role="listbox"]');
          const options = Array.from(
            list?.querySelectorAll<HTMLButtonElement>(
              '[role="option"]:not(:disabled)'
            ) ?? []
          );
          if (!options.length) return;
          event.preventDefault();
          const index = options.indexOf(
            document.activeElement as HTMLButtonElement
          );
          const step = event.key === 'ArrowDown' ? 1 : -1;
          options[
            index < 0
              ? step > 0
                ? 0
                : options.length - 1
              : (index + step + options.length) % options.length
          ]?.focus();
        }
      }}
    >
      <div
        className="capability-health-preview__field"
        data-preview-trigger="model"
      >
        <span>模型</span>
        <DeviceSelect
          ariaLabel="模型"
          options={models.map(id => ({ id, label: id }))}
          value={model}
          onChange={setModel}
          open={open === 'model'}
          onOpenChange={value => setOpen(value ? 'model' : null)}
        />
      </div>
      <div
        className="capability-health-preview__field"
        data-preview-trigger="credential"
      >
        <span>密钥</span>
        <DeviceSelect
          ariaLabel="密钥"
          options={[
            { id: 'primary', label: '已保存的凭据 · ****1434' },
            { id: 'secondary', label: '其他凭据 · ****2381' },
          ]}
          value={credential}
          onChange={setCredential}
          open={open === 'credential'}
          onOpenChange={value => setOpen(value ? 'credential' : null)}
        />
      </div>
    </div>
  );
}
