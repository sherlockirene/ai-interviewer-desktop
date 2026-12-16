import type React from 'react';
import { useCallback, useState } from 'react';
import type { ResumeInfo } from 'shared/interview-context/types';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { ContextDocumentFileInput } from './ContextDocumentFileInput';
import { ContextDocumentImportStatus } from './ContextDocumentImportStatus';
import type { DocumentImportControl } from './contextDocumentImportTypes';

export type ResumeUploaderProps = {
  /** Optional label for the uploader */
  label?: string;
  /** @deprecated 中文：仅兼容旧调用签名；文件事件改用 onFilesSelected。 */
  onExtract: (resume: ResumeInfo) => void;
  /** Callback when text content changes (controlled mode) */
  onChange?: (text: string) => void;
  /** Controlled text value */
  value?: string;
  /** Whether the feature is disabled */
  disabled?: boolean;
  /** Loading state during extraction */
  isLoading?: boolean;
  /** Error message to display */
  error?: string | null;
  /** Whether content has been provided (for controlled state) */
  hasContent?: boolean;
  /** Whether to show the uploader's own heading inside a parent card. */
  showHeader?: boolean;
  /** Callback when user wants to clear content */
  onClear?: () => void;
  /** 中文：完整文件清单交由 Application 校验与解析。 */
  onFilesSelected?: (files: File[]) => void;
  /** 中文：文件导入的独立展示状态与用户动作。 */
  documentImport?: DocumentImportControl;
};

const SHELL_CLASS = 'px-0 py-0';
const FLAT_SECTION_CLASS = 'mt-3 border-t border-[var(--ui-border)] pt-3';

/**
 * ResumeUploader component - supports file upload and text paste
 * Supports drag-and-drop for PDF/Word/TXT files and direct text input
 * Simplified flow: text changes immediately notify parent via onChange
 */
export const ResumeUploader: React.FC<ResumeUploaderProps> = ({
  onChange,
  value,
  disabled = false,
  isLoading = false,
  error = null,
  hasContent = false,
  showHeader = true,
  onClear,
  onFilesSelected,
  documentImport,
}) => {
  // Use controlled value if provided, otherwise use internal state
  const isControlled = value !== undefined;
  const [internalText, setInternalText] = useState('');
  const textContent = isControlled ? value : internalText;

  const handleTextChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      if (!isControlled) {
        setInternalText(newValue);
      }
      // Notify parent of text changes (parent controls when to actually submit)
      // In InterviewContextPanel, this only updates draft state, not triggering extraction
      onChange?.(newValue.trim());
    },
    [isControlled, onChange]
  );

  // Disabled state
  if (disabled) {
    return (
      <div data-resume-uploader className={SHELL_CLASS}>
        {showHeader && (
          <div className="mb-3 flex items-center gap-2">
            <div className="h-4 w-1 rounded-full bg-[var(--ui-status-success)]" />
            <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
              {INTERVIEW_CONTEXT_TEXT.resume.uploader.title}
            </h3>
          </div>
        )}
        <div
          data-resume-flat-section
          className={`${FLAT_SECTION_CLASS} text-center`}
        >
          <p className="text-[var(--ui-text-subtle)] text-sm">
            {INTERVIEW_CONTEXT_TEXT.resume.uploader.disabled}
          </p>
          <p className="text-[var(--ui-text-subtle)] text-xs mt-1">
            {INTERVIEW_CONTEXT_TEXT.resume.uploader.disabledHint}
          </p>
        </div>
      </div>
    );
  }

  // Content provided state (controlled by parent)
  if (hasContent) {
    return (
      <div data-resume-uploader data-has-content className={SHELL_CLASS}>
        {showHeader && (
          <div className="mb-3 flex items-center gap-2">
            <div className="h-4 w-1 rounded-full bg-[var(--ui-status-success)]" />
            <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
              {INTERVIEW_CONTEXT_TEXT.resume.uploadLabel}
            </h3>
            <span
              data-resume-status
              className="text-[length:var(--ui-font-size-11px)] tracking-wide text-[var(--ui-status-success)]"
            >
              {INTERVIEW_CONTEXT_TEXT.resume.status.uploaded}
            </span>
          </div>
        )}
        <div
          data-resume-flat-section
          className={`${FLAT_SECTION_CLASS} flex items-center gap-3`}
        >
          <svg
            className="w-5 h-5 text-[var(--ui-status-success)]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span className="text-[var(--ui-text-primary)] text-sm flex-1">
            {INTERVIEW_CONTEXT_TEXT.resume.status.contentProvided}
          </span>
          {onClear && (
            <button
              onClick={onClear}
              className="text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)] transition-colors"
              title={INTERVIEW_CONTEXT_TEXT.resume.actions.clear}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div data-resume-loading className={SHELL_CLASS}>
        {showHeader && (
          <div className="mb-3 flex items-center gap-2">
            <div className="h-4 w-1 rounded-full bg-[var(--ui-status-success)]" />
            <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
              {INTERVIEW_CONTEXT_TEXT.resume.uploader.title}
            </h3>
          </div>
        )}
        <div
          data-resume-flat-section
          className={`${FLAT_SECTION_CLASS} py-8 text-center`}
        >
          <div className="animate-spin w-6 h-6 border-2 border-[var(--ui-status-success-border)] border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-[var(--ui-text-primary)] text-sm">
            {INTERVIEW_CONTEXT_TEXT.resume.status.parsing}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div data-resume-uploader className={SHELL_CLASS}>
      {/* Header */}
      {showHeader && (
        <div className="mb-4 flex items-center gap-2">
          <div className="h-4 w-1 rounded-full bg-[var(--ui-status-success)]" />
          <h3 className="text-sm font-medium text-[var(--ui-text-primary)]">
            {INTERVIEW_CONTEXT_TEXT.resume.uploader.title}
          </h3>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          data-resume-error
          className="mb-3 border-l-2 border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] px-3 py-2"
        >
          <p className="text-[var(--ui-status-error)] text-xs">{error}</p>
        </div>
      )}

      <ContextDocumentFileInput
        disabled={disabled}
        compact={Boolean(
          documentImport?.state.phase !== 'idle' &&
            documentImport?.state.fileName
        )}
        onFilesSelected={onFilesSelected}
        dropzoneText={INTERVIEW_CONTEXT_TEXT.resume.uploader.dropzone}
        clickUploadText={INTERVIEW_CONTEXT_TEXT.resume.uploader.clickUpload}
      />
      <ContextDocumentImportStatus control={documentImport} />

      {/* Divider */}
      <div className="my-3 flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--ui-border)]" />
        <span className="text-xs text-[var(--ui-text-subtle)]">
          {INTERVIEW_CONTEXT_TEXT.resume.uploader.pasteLabel}
        </span>
        <div className="h-px flex-1 bg-[var(--ui-border)]" />
      </div>

      {/* Text paste area - simplified, no submit button */}
      <div className="space-y-3">
        <textarea
          value={textContent}
          onChange={handleTextChange}
          placeholder={INTERVIEW_CONTEXT_TEXT.resume.uploader.pastePlaceholder}
          disabled={disabled}
          className={`
            ui-field-bare h-24 w-full resize-none rounded-lg px-3 py-3
            text-[var(--ui-text-primary)] text-sm
            placeholder:text-[var(--ui-text-subtle)]
            transition-colors
            ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
          `}
        />
        {/* Submit button removed - text changes are immediately notified via onChange */}
      </div>
    </div>
  );
};

export default ResumeUploader;
