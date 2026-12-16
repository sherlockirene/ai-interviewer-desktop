// 中文：面试文件入口的薄翻译包装；通用交互由共享展示控件负责。
import { useTranslation } from 'react-i18next';
import {
  DocumentFileInput,
  type DocumentFileInputProps,
} from 'renderer/shared/ui/documents/DocumentFileInput';

/** 中文：保持原面试上传组件的公开参数，文案从面试命名空间注入。 */
export interface ContextDocumentFileInputProps
  extends Omit<DocumentFileInputProps, 'text'> {
  /** 中文：拖放文件的原入口提示。 */
  dropzoneText: string;
  /** 中文：点击上传的原入口提示。 */
  clickUploadText: string;
}

/** 中文：面试包装不校验、读取或解析文件。 */
export const ContextDocumentFileInput = ({
  dropzoneText,
  clickUploadText,
  ...props
}: ContextDocumentFileInputProps) => {
  const { t } = useTranslation('interview');
  return (
    <DocumentFileInput
      {...props}
      text={{
        dropzone: dropzoneText,
        clickUpload: clickUploadText,
        replaceFile: t('contextPanel.documentImport.replaceFile'),
        supportedFormats: t('contextPanel.documentImport.supportedFormats'),
      }}
    />
  );
};
