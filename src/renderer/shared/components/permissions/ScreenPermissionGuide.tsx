import type React from 'react';
import { useTranslation } from 'react-i18next';

interface ScreenPermissionGuideProps {
  onRequest: () => void;
  onCancel: () => void;
}

export const ScreenPermissionGuide: React.FC<ScreenPermissionGuideProps> = ({
  onRequest,
  onCancel,
}) => {
  const { t } = useTranslation('common');
  return (
    <div className="screen-permission-guide p-6 bg-[var(--ui-surface-raised)] rounded-lg">
      <div className="guide-header mb-4">
        <h3 className="text-lg font-semibold text-[var(--ui-text-primary)] mb-2">
          {t('screenPermission.title')}
        </h3>
        <p className="text-[var(--ui-text-secondary)] text-sm">
          {t('screenPermission.description')}
        </p>
      </div>

      <div className="guide-steps mb-6">
        <h4 className="text-[var(--ui-text-primary)] font-medium mb-3">
          {t('screenPermission.stepsHeading')}
        </h4>
        <ol className="text-[var(--ui-text-primary)] text-sm space-y-2 list-decimal list-inside">
          <li>{t('screenPermission.step1')}</li>
          <li>{t('screenPermission.step2')}</li>
          <li>{t('screenPermission.step3')}</li>
          <li>{t('screenPermission.step4')}</li>
          <li>{t('screenPermission.step5')}</li>
        </ol>
      </div>

      <div className="guide-actions flex gap-3">
        <button
          className="btn-primary px-4 py-2 bg-[var(--ui-action)] hover:bg-[var(--ui-action-hover)] text-[var(--ui-action-foreground)] rounded transition-colors"
          onClick={onRequest}
        >
          {t('screenPermission.goToSettings')}
        </button>
        <button
          className="btn-secondary px-4 py-2 bg-[var(--ui-surface-raised)] hover:bg-[var(--ui-neutral-hover)] text-[var(--ui-text-primary)] rounded transition-colors"
          onClick={onCancel}
        >
          {t('cancel')}
        </button>
      </div>
    </div>
  );
};
