import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { Bold, Code, Heading2, Italic, List, ListOrdered } from 'lucide-react';
import { useRef, useState } from 'react';
import { translateI18nText } from 'i18n/proxyText';
import './knowledgeRichEditor.css';

/** 中文：富文本原型的输入、保存与取消回调。 */
export interface KnowledgeRichEditorProps {
  /** 中文：原始 Markdown 或解析正文，未改动时必须原样保留。 */ value: string;
  /** 中文：用户确认后返回正文；原始不支持的结构不做有损转换。 */ onSave: (
    value: string
  ) => void;
  /** 中文：放弃本次修改。 */ onCancel: () => void;
}

/** 中文：按原文保真结果选择富文本或源码编辑，避免丢失未知语法。 */
export const KnowledgeRichEditor = ({
  value,
  onSave,
  onCancel,
}: KnowledgeRichEditorProps) => {
  const tr = (key: string, fallback: string) =>
    translateI18nText(
      'settings',
      `page.knowledgeBase.sourceTable.${key}`,
      fallback
    );
  const [source, setSource] = useState(value);
  const [changed, setChanged] = useState(false);
  const fidelity = useRef<boolean | null>(null);
  const editor = useEditor({
    extensions: [StarterKit, Markdown],
    content: value,
    contentType: 'markdown',
    onUpdate: () => setChanged(true),
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': tr('richBody', '富文本正文'),
        class: 'knowledge-rich-editor-content',
      },
    },
  });
  if (!editor) return null;
  const normalize = (input: string) => input.replace(/\r\n/g, '\n').trimEnd();
  if (fidelity.current === null)
    fidelity.current = normalize(editor.getMarkdown()) === normalize(value);
  const richSafe = fidelity.current;
  const save = () =>
    onSave(changed ? (richSafe ? editor.getMarkdown() : source) : value);
  const buttonClass =
    'rounded p-2 text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)]';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {richSafe ? (
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--ui-border)] px-4 py-2">
          <button
            type="button"
            title={tr('heading', '标题')}
            aria-label={tr('heading', '标题')}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 2 }).run()
            }
            className={buttonClass}
          >
            <Heading2 size={15} />
          </button>
          <button
            type="button"
            title={tr('bold', '粗体')}
            aria-label={tr('bold', '粗体')}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={buttonClass}
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            title={tr('italic', '斜体')}
            aria-label={tr('italic', '斜体')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={buttonClass}
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            title={tr('bulletList', '项目列表')}
            aria-label={tr('bulletList', '项目列表')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={buttonClass}
          >
            <List size={15} />
          </button>
          <button
            type="button"
            title={tr('orderedList', '编号列表')}
            aria-label={tr('orderedList', '编号列表')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={buttonClass}
          >
            <ListOrdered size={15} />
          </button>
          <button
            type="button"
            title={tr('codeBlock', '代码块')}
            aria-label={tr('codeBlock', '代码块')}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            className={buttonClass}
          >
            <Code size={15} />
          </button>
        </div>
      ) : (
        <p className="border-b border-[var(--ui-border)] px-5 py-2 text-xs text-[var(--ui-text-secondary)]">
          {tr(
            'sourceFallback',
            '此文档包含暂不支持的格式，已切换为源码编辑以保留内容。'
          )}
        </p>
      )}
      {richSafe ? (
        <EditorContent
          editor={editor}
          className="min-h-0 flex-1 overflow-auto"
        />
      ) : (
        <textarea
          aria-label={tr('sourceBody', '正文源码')}
          value={source}
          onChange={event => {
            setSource(event.target.value);
            setChanged(true);
          }}
          className="min-h-0 flex-1 resize-none bg-[var(--ui-surface-card)] p-5 text-sm leading-7 text-[var(--ui-text-primary)]"
        />
      )}
      <div className="flex justify-end gap-2 border-t border-[var(--ui-border)] px-5 py-3">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-[var(--ui-border)] px-3 py-2 text-xs"
        >
          {tr('cancel', '取消')}
        </button>
        <button
          type="button"
          onClick={save}
          className="rounded-md bg-[var(--ui-action)] px-3 py-2 text-xs font-medium text-[var(--ui-action-foreground)]"
        >
          {tr('saveText', '保存正文')}
        </button>
      </div>
    </div>
  );
};
