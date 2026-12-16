// Form state hook for auth session settings section.
import { useEffect, useRef, useState } from 'react';

import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';

export const useAuthSectionForm = (input?: {
  /** 安全存储异步读取的登录邮箱，仅填充未编辑的表单。 */
  email?: string;
  /** 已保存的密码，仅用于登录预填，不覆盖用户输入。 */
  password?: string;
}) => {
  const [email, updateEmail] = useState(input?.email ?? '');
  const [password, updatePassword] = useState(input?.password ?? '');
  const userEdited = useRef(false);
  const prefillApplied = useRef(input !== undefined);
  useEffect(() => {
    if (!input || userEdited.current || prefillApplied.current) return;
    prefillApplied.current = true;
    updateEmail(input.email ?? '');
    updatePassword(input.password ?? '');
  }, [input]);
  const setEmail = (value: string) => {
    userEdited.current = true;
    updateEmail(value);
  };
  const setPassword = (value: string) => {
    userEdited.current = true;
    updatePassword(value);
  };
  const [showPassword, setShowPassword] = useState(false);
  const [switchAccountMode, setSwitchAccountMode] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const validateCredentials = (): {
    ok: boolean;
    email: string;
    password: string;
  } => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFormError(AUTH_SESSION_SETTINGS_TEXT.loginForm.requiredFieldsError);
      return {
        ok: false,
        email: trimmedEmail,
        password,
      };
    }
    setFormError(null);
    return {
      ok: true,
      email: trimmedEmail,
      password,
    };
  };

  return {
    email,
    password,
    showPassword,
    switchAccountMode,
    formError,
    setEmail,
    setPassword,
    setShowPassword,
    setSwitchAccountMode,
    setFormError,
    validateCredentials,
  };
};
