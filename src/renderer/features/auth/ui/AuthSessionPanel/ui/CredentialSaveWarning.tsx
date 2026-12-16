// 中文：以无敏感信息的阶段说明保存失败，并提供重新输入密码的入口。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { CredentialSaveFailureReason } from 'shared/auth/secureSession';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';

const text = createI18nTextProxy('auth', 'session.loginForm', {
  retrySaveCredentials: 'Re-enter password and try again',
  saveFailureReasons: {
    keychain_unavailable:
      'The system keychain is unavailable. Unlock it and retry.',
    decrypt_failed:
      'The saved credential file could not be decrypted. Keep the file and check keychain access.',
    invalid_data:
      'The saved credential file has an invalid format. Keep the file for recovery.',
    read_io_failed:
      'The saved credential file could not be read. Check file access and retry.',
    encryption_failed:
      'Encryption failed. Check system keychain access and retry.',
    write_failed:
      'The credential file could not be written. Check disk access and retry.',
    limit_reached:
      'The saved account list is full. Choose an account to replace.',
    unknown: 'The cause is unavailable. Check secure storage and retry.',
  },
});

interface CredentialSaveWarningProps {
  reason?: CredentialSaveFailureReason;
  onRetry: () => void;
  showRetry: boolean;
}

export const CredentialSaveWarning = ({
  reason,
  onRetry,
  showRetry,
}: CredentialSaveWarningProps) => (
  <div
    role="alert"
    className="mt-4 rounded-xl border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] p-2 text-xs text-[color:var(--ui-status-error)]"
  >
    <p>{AUTH_SESSION_SETTINGS_TEXT.loginForm.credentialSaveFailed}</p>
    <p>{text.saveFailureReasons[reason ?? 'unknown']}</p>
    {showRetry ? (
      <button
        data-testid="retry-save-credentials"
        type="button"
        className="mt-2 underline"
        onClick={onRetry}
      >
        {text.retrySaveCredentials}
      </button>
    ) : null}
  </div>
);
