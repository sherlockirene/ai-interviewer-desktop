// 单侧上下文上传输入，用于结果视图中缺少原文的一侧。

import type React from 'react';
import type {
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';
import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { JobDescriptionInput } from './JobDescriptionInput';
import { ResumeUploader } from './ResumeUploader';
import {
  type DocumentImportControl,
  isDocumentImportBlockingExtraction,
} from './contextDocumentImportTypes';
import { CONTEXT_EXTRACT_BUTTON_CLASS } from './contextInputStyles';

type ContextUploadSideBaseProps = {
  /** 中文：文件选择与拖入统一分发给 Application。 */
  onFilesSelected?: (files: File[]) => void;
  /** 中文：文件导入的独立展示状态与用户动作。 */
  documentImport?: DocumentImportControl;
  /** 当前输入框中保留的简历或岗位原文。 */
  draftText: string;
  /** 是否禁用上传、粘贴和提取操作。 */
  disabled?: boolean;
  /** 当前侧是否存在进行中的提取请求。 */
  isLoading?: boolean;
  /** 当前侧是否已经有可提交的原文。 */
  hasContent: boolean;
  /** 用户编辑原文时通知业务层。 */
  onTextChange?: (text: string) => void;
  /** 点击提取按钮时提交当前侧请求。 */
  onSubmitExtract?: () => void;
  /** 点击停止按钮时真正停止当前侧请求。 */
  onStopExtract?: () => void;
};

export type ContextUploadSideProps =
  | (ContextUploadSideBaseProps & {
      /** 当前上传侧为简历。 */
      entity: 'resume';
      /** 文件解析完成后写回简历原文。 */
      onFileExtract?: (resume: ResumeInfo) => void;
    })
  | (ContextUploadSideBaseProps & {
      /** 当前上传侧为岗位。 */
      entity: 'job';
      /** 文件解析完成后写回岗位原文。 */
      onFileExtract?: (job: JobDescriptionInfo) => void;
    });

/**
 * 在混合结果视图中复用现有上传组件，避免为“缺少一侧原文”再造空态卡片。
 */
export const ContextUploadSide: React.FC<ContextUploadSideProps> = props => {
  const {
    entity,
    draftText,
    disabled = false,
    isLoading = false,
    hasContent,
    onTextChange,
    onFilesSelected,
    documentImport,
    onSubmitExtract,
    onStopExtract,
  } = props;
  const isResume = entity === 'resume';
  const copy = isResume
    ? INTERVIEW_CONTEXT_TEXT.resume
    : INTERVIEW_CONTEXT_TEXT.job;

  return (
    <div data-context-upload-side={entity} className="min-w-0 px-1 py-1">
      {isResume ? (
        <ResumeUploader
          label={copy.uploadLabel}
          onExtract={value => props.onFileExtract?.(value)}
          onChange={onTextChange}
          value={draftText}
          onFilesSelected={onFilesSelected}
          documentImport={documentImport}
          disabled={disabled}
          isLoading={isLoading}
          hasContent={false}
        />
      ) : (
        <JobDescriptionInput
          label={copy.uploadLabel}
          onExtract={value => props.onFileExtract?.(value)}
          onChange={onTextChange}
          value={draftText}
          onFilesSelected={onFilesSelected}
          documentImport={documentImport}
          disabled={disabled}
          isLoading={isLoading}
          hasContent={false}
        />
      )}

      <button
        type="button"
        data-submit-resume-extract={isResume && !isLoading ? 'true' : undefined}
        data-stop-resume-extract={isResume && isLoading ? 'true' : undefined}
        data-submit-job-extract={!isResume && !isLoading ? 'true' : undefined}
        data-stop-job-extract={!isResume && isLoading ? 'true' : undefined}
        onClick={isLoading ? onStopExtract : onSubmitExtract}
        disabled={
          disabled ||
          (!isLoading &&
            (!hasContent || isDocumentImportBlockingExtraction(documentImport)))
        }
        className={`ml-auto mt-4 flex ${CONTEXT_EXTRACT_BUTTON_CLASS}`}
      >
        {isLoading ? copy.actions.stop : copy.actions.extract}
      </button>
    </div>
  );
};

export default ContextUploadSide;
