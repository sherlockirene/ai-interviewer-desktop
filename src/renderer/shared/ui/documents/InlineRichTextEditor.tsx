// 中文：正文预览和提示词共用的自适应内联编辑器及全屏富文本入口。
import { Maximize2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import { KnowledgeRichEditor } from './KnowledgeRichEditor';

const MIN_EDITOR_HEIGHT = 52;

/** 中文：共享内联富文本编辑器的受控展示、保存与可访问文案。 */
export interface InlineRichTextEditorProps {
  /** 中文：当前 Markdown 或纯文本内容。 */
  value: string;
  /** 中文：内联编辑变化立即交由调用方保存或暂存。 */
  onChange: (value: string) => void;
  /** 中文：全屏编辑确认后的提交；返回 false 时保留弹窗以便修正。 */
  onExpandedSave: (
    value: string
  ) => boolean | undefined | Promise<boolean | undefined>;
  /** 中文：内联文本框的辅助技术名称。 */
  ariaLabel: string;
  /** 中文：内联编辑框内容为空时展示的输入提示。 */
  placeholder?: string;
  /** 中文：全屏编辑按钮的说明文案。 */
  expandLabel: string;
  /** 中文：全屏编辑弹窗标题。 */
  modalTitle: string;
  /** 中文：关闭全屏编辑弹窗的无障碍文案。 */
  closeLabel: string;
  /** 中文：可选的全屏编辑说明，例如编辑后重新分析提示。 */
  expandedDescription?: string;
  /** 中文：只读状态下禁用内联与全屏编辑。 */
  readOnly?: boolean;
  /** 中文：提交期间禁用编辑操作。 */
  saving?: boolean;
  /** 中文：用于保留现有调用页的自动化测试定位。 */
  editorTestId?: string;
  /** 中文：用于保留现有编辑器外壳的自动化测试定位。 */
  shellTestId?: string;
  /** 中文：将外置可见标签关联到内联文本框。 */
  editorId?: string;
  /** 中文：展示在编辑卡片下方的辅助说明。 */
  helperText?: string;
}

/** 中文：内容少时收紧高度；用户拖动原生缩放柄后记住手动高度。 */
export function InlineRichTextEditor({
  value,
  onChange,
  onExpandedSave,
  ariaLabel,
  placeholder,
  expandLabel,
  modalTitle,
  closeLabel,
  expandedDescription,
  readOnly = false,
  saving = false,
  editorTestId,
  shellTestId,
  editorId,
  helperText,
}: InlineRichTextEditorProps) {
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const resizeStartHeight = useRef<number | null>(null);
  const [manualHeight, setManualHeight] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || manualHeight !== null) return;
    editor.style.height = 'auto';
    const maxHeight = Math.max(
      MIN_EDITOR_HEIGHT,
      Math.floor(window.innerHeight * 0.65)
    );
    editor.style.height = `${Math.min(
      maxHeight,
      Math.max(MIN_EDITOR_HEIGHT, editor.scrollHeight)
    )}px`;
  }, [manualHeight, value]);

  useEffect(() => {
    const finishResize = () => {
      const editor = editorRef.current;
      const startHeight = resizeStartHeight.current;
      resizeStartHeight.current = null;
      if (!editor || startHeight === null) return;
      const renderedHeight = editor.getBoundingClientRect().height;
      const nextHeight = Math.round(
        renderedHeight ||
          editor.offsetHeight ||
          Number.parseFloat(editor.style.height)
      );
      if (Math.abs(nextHeight - startHeight) >= 2) {
        setManualHeight(nextHeight);
      }
    };
    const cancelResize = () => {
      resizeStartHeight.current = null;
    };
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', cancelResize);
    return () => {
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', cancelResize);
    };
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLTextAreaElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const inResizeHandle =
      bounds.right - event.clientX <= 18 && bounds.bottom - event.clientY <= 18;
    if (!inResizeHandle) return;
    resizeStartHeight.current = Math.round(
      bounds.height ||
        event.currentTarget.offsetHeight ||
        Number.parseFloat(event.currentTarget.style.height)
    );
  };

  const saveExpanded = async (nextValue: string) => {
    const saved = await onExpandedSave(nextValue);
    if (saved !== false) setEditorOpen(false);
  };

  return (
    <>
      <div
        data-rich-text-editor-shell=""
        data-testid={shellTestId}
        className="relative rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]"
      >
        <textarea
          ref={editorRef}
          data-rich-text-inline-editor=""
          data-testid={editorTestId}
          id={editorId}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={value}
          onChange={event => onChange(event.target.value)}
          onPointerDown={handlePointerDown}
          readOnly={readOnly || saving}
          style={{ resize: 'vertical' }}
          className="block min-h-[52px] max-h-[65vh] w-full resize-y overflow-auto rounded-[inherit] bg-transparent px-3 py-2 pr-10 text-sm leading-6 text-[var(--ui-text-primary)] placeholder:text-[var(--ui-text-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ui-action)] read-only:cursor-default"
        />
        <button
          type="button"
          aria-label={expandLabel}
          title={expandLabel}
          onClick={() => setEditorOpen(true)}
          disabled={readOnly || saving}
          className="absolute right-1.5 top-1.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ui-action)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Maximize2 aria-hidden="true" size={14} />
        </button>
        <span data-rich-text-resize-grip="" aria-hidden="true" />
      </div>
      {helperText ? (
        <p className="select-text text-xs text-[var(--ui-text-secondary)]">
          {helperText}
        </p>
      ) : null}
      <Modal
        isOpen={editorOpen}
        title={modalTitle}
        ariaLabel={modalTitle}
        closeLabel={closeLabel}
        mountScope="window"
        onClose={() => setEditorOpen(false)}
      >
        <div className="flex min-h-[50vh] flex-col">
          {expandedDescription ? (
            <p className="px-4 pb-2 text-xs text-[var(--ui-text-secondary)]">
              {expandedDescription}
            </p>
          ) : null}
          <KnowledgeRichEditor
            value={value}
            onCancel={() => setEditorOpen(false)}
            onSave={nextValue => void saveExpanded(nextValue)}
          />
        </div>
      </Modal>
    </>
  );
}
