// 中文：业务中立的文件选择展示；文件数量与格式校验交给 Application。
import { useRef, useState } from 'react';

/** 中文：各业务入口注入的文件选择文案。 */
export interface DocumentFileInputText {
  /** 中文：拖放区域说明。 */
  dropzone: string;
  /** 中文：点击打开文件选择器的提示。 */
  clickUpload: string;
  /** 中文：已有文件时用于选择替换文件的短动作。 */
  replaceFile: string;
  /** 中文：当前支持格式和旧格式转换说明。 */
  supportedFormats: string;
}

/** 中文：文件选择与拖入的公开展示参数。 */
export interface DocumentFileInputProps {
  /** 中文：禁用文件选择交互，不影响已存在的原文。 */
  disabled?: boolean;
  /** 中文：允许一次选择多个独立文档；单文件资料槽位默认关闭。 */
  multiple?: boolean;
  /** 中文：已有文件任务时使用紧凑替换入口，避免重复展示大尺寸空投放区。 */
  compact?: boolean;
  /** 中文：选择或拖入的完整文件清单，供统一规则校验。 */
  onFilesSelected?: (files: File[]) => void;
  /** 中文：全部展示文案由业务入口注入，不依赖业务翻译命名空间。 */
  text: DocumentFileInputText;
}

/** 中文：只将浏览器文件事件转成回调，不读取或解析文件内容。 */
export const DocumentFileInput = ({
  disabled = false,
  multiple = false,
  compact = false,
  onFilesSelected,
  text,
}: DocumentFileInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  return (
    <div className="mt-2">
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg"
        disabled={disabled}
        onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (!disabled && files.length) onFilesSelected?.(files);
        }}
        className="hidden"
      />
      <button
        type="button"
        data-dropzone
        data-dropzone-compact={compact || undefined}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDrop={event => {
          event.preventDefault();
          setIsDragOver(false);
          if (disabled) return;
          const files = Array.from(event.dataTransfer.files ?? []);
          if (files.length) onFilesSelected?.(files);
        }}
        onDragOver={event => {
          event.preventDefault();
          if (!disabled) setIsDragOver(true);
        }}
        onDragLeave={event => {
          event.preventDefault();
          setIsDragOver(false);
        }}
        className={`relative flex max-w-full rounded-lg border border-dashed bg-[var(--ui-surface-raised)] text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ui-action)] disabled:cursor-not-allowed disabled:opacity-60 ${compact ? 'min-h-9 w-fit items-center justify-start px-3 py-2' : 'w-full items-center justify-center p-5 text-center'} ${isDragOver ? 'border-[var(--ui-action)]' : 'border-[var(--ui-border)] hover:border-[var(--ui-action-hover)]'} ${disabled ? '' : 'cursor-pointer'}`}
      >
        <div className={compact ? 'flex items-center gap-2' : 'text-center'}>
          <svg
            className={`${compact ? 'h-4 w-4' : 'mx-auto mb-3 h-5 w-5'} text-[var(--ui-text-secondary)]`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <div>
            <p
              className={`${compact ? 'mb-0' : 'mb-1'} text-sm text-[var(--ui-text-primary)]`}
            >
              {text.dropzone}
              <span className="text-[var(--ui-action)]">
                {compact ? text.replaceFile : text.clickUpload}
              </span>
            </p>
            {!compact ? (
              <p className="text-xs text-[var(--ui-text-subtle)]">
                {text.supportedFormats}
              </p>
            ) : null}
          </div>
        </div>
      </button>
    </div>
  );
};
