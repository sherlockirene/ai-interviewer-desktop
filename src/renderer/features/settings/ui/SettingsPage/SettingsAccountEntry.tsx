// 中文：正式侧栏账户入口，仅管理展示开闭，复用现有账户业务表单。
import {
  ChevronRight,
  ChevronUp,
  CircleUser,
  LogIn,
  Settings,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthSessionSettingsSection } from 'renderer/features/auth';
import {
  AUTH_SESSION_SETTINGS_TEXT,
  formatAccountDisplay,
  resolvePlanTier,
} from 'renderer/features/auth/accountPresentation';
import type { AuthSessionSettingsSectionProps } from 'renderer/features/auth/ui/AuthSessionSettingsSection';
import { useSettingsFramePresentation } from 'renderer/features/settings/ui/SettingsPage/SettingsFramePresentationContext';
import { Modal } from 'renderer/shared/ui/Modal/Modal';

/** 中文：消费上层账户投影与动作，不读取或保存认证业务状态。 */
export interface SettingsAccountEntryProps {
  /** 中文：唯一账户状态及正式登录、刷新、退出动作。 */
  auth: AuthSessionSettingsSectionProps;
  /** 中文：用于直接展示弹窗状态的预览初值。 */
  initialOpen?: boolean;
  /** 中文：预览登录弹窗初态，不自动发起登录。 */
  initialLoginOpen?: boolean;
  /** 中文：账户通知的路由定位标识；仅在新定位到达时展开，不阻止用户关闭。 */
  openRequestKey?: string;
  /** 中文：正式主界面使用套餐摘要；余额摘要仅用于独立组件展示。 */
  summary?: 'balance' | 'plan';
  /** 中文：仅通知上层导航，不读取设置或改变账户业务状态。 */
  onOpenSettings?: () => void;
}

const TEXT = AUTH_SESSION_SETTINGS_TEXT.entry;

export const SettingsAccountEntry = ({
  auth,
  initialOpen = false,
  initialLoginOpen = false,
  openRequestKey,
  summary = 'balance',
  onOpenSettings,
}: SettingsAccountEntryProps) => {
  // 中文：只持有容器开闭状态；登录、切换、输入和错误仍由正式账户组件处理。
  const [localOpen, setLocalOpen] = useState(initialOpen);
  const framePresentation = useSettingsFramePresentation();
  const open = framePresentation?.accountMenuOpen ?? localOpen;
  const updateOpen = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      if (framePresentation?.accountMenuOpen !== undefined) return;
      setLocalOpen(next);
    },
    [framePresentation?.accountMenuOpen]
  );
  // 中文：登录弹窗与非模态菜单独立开闭，不保存账户业务状态。
  const [loginOpen, setLoginOpen] = useState(initialLoginOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const profile = auth.state.profile;
  const hasProfile = Boolean(profile);
  const menu = summary === 'plan';
  useEffect(() => {
    if (hasProfile) {
      setLoginOpen(false);
      // Keep a failed-save warning visible after the sign-in dialog closes.
      if (auth.state.session.credentialSaveFailed) updateOpen(true);
    }
  }, [hasProfile, auth.state.session.credentialSaveFailed, updateOpen]);
  useEffect(() => {
    if (openRequestKey) updateOpen(true);
  }, [openRequestKey, updateOpen]);
  const close = () => {
    updateOpen(false);
    triggerRef.current?.focus();
  };
  // 中文：账户面板是非模态展开区，外部点击及 Escape 关闭，不阻塞设置页。
  useEffect(() => {
    if (!open || (!hasProfile && !menu)) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        updateOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        // 中文：引导浮层属于当前账户步骤；离步关闭由引导编排负责，不能抢先隐藏定位目标。
        !(
          event.target instanceof Element &&
          event.target.closest('[data-settings-tour-tooltip]')
        ) &&
        !surfaceRef.current?.contains(event.target)
      ) {
        updateOpen(false);
      }
    };
    surfaceRef.current?.focus();
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handleOutside);
    };
  }, [open, hasProfile, menu, updateOpen]);

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      data-testid="account-entry-trigger"
      data-authenticated={Boolean(profile)}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => updateOpen(value => !value)}
    >
      <CircleUser size={22} aria-hidden="true" />
      <span>
        <strong>
          {profile?.email
            ? formatAccountDisplay(profile.email)
            : TEXT.anonymous}
        </strong>
        <small>
          {profile
            ? summary === 'plan'
              ? AUTH_SESSION_SETTINGS_TEXT.planTierLabels[
                  resolvePlanTier(auth.state)
                ]
              : `${TEXT.balance} ${profile.balance.toFixed(2)}`
            : TEXT.loginHint}
        </small>
      </span>
      {summary === 'balance' ? (
        <ChevronUp
          className="account-entry-chevron"
          size={14}
          aria-hidden="true"
        />
      ) : null}
    </button>
  );
  return (
    <div className="settings-account-entry" data-account-summary={summary}>
      {profile || menu ? (
        <div className="account-entry-anchor">
          <div
            ref={surfaceRef}
            data-testid="account-entry-morph"
            data-expanded={open}
            role={open ? 'dialog' : undefined}
            aria-label={open ? TEXT.account : undefined}
            tabIndex={-1}
          >
            <div
              className="account-entry-content"
              inert={!open}
              aria-hidden={!open}
            >
              {!menu ? (
                <header>
                  <span>{TEXT.account}</span>
                  <button type="button" aria-label={TEXT.close} onClick={close}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </header>
              ) : null}
              {profile ? (
                <section data-testid="settings-billing-section">
                  <AuthSessionSettingsSection
                    {...auth}
                    presentation={menu ? 'menu' : 'section'}
                    onOpenSettings={
                      menu && onOpenSettings
                        ? () => {
                            close();
                            onOpenSettings();
                          }
                        : undefined
                    }
                  />
                </section>
              ) : (
                <div data-testid="account-entry-actions">
                  <button
                    type="button"
                    data-testid="account-entry-login"
                    onClick={() => {
                      close();
                      setLoginOpen(true);
                    }}
                  >
                    <LogIn size={16} aria-hidden="true" />
                    {TEXT.signInAccount}
                  </button>
                  {onOpenSettings ? (
                    <button
                      type="button"
                      data-testid="account-entry-settings"
                      onClick={() => {
                        close();
                        onOpenSettings();
                      }}
                    >
                      <Settings size={16} aria-hidden="true" />
                      {TEXT.settings}
                    </button>
                  ) : null}
                </div>
              )}
              {!menu && onOpenSettings ? (
                <button
                  type="button"
                  data-testid="account-entry-settings"
                  onClick={() => {
                    close();
                    onOpenSettings();
                  }}
                >
                  <Settings size={16} aria-hidden="true" />
                  <span>{TEXT.settings}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {trigger}
          </div>
        </div>
      ) : (
        trigger
      )}
      <Modal
        isOpen={!profile && (menu ? loginOpen : open)}
        title={TEXT.account}
        ariaLabel={TEXT.account}
        closeLabel={TEXT.close}
        testId="account-entry-surface"
        onClose={() => {
          setLoginOpen(false);
          close();
        }}
        size="compact"
      >
        {!profile ? (
          <section data-testid="settings-billing-section">
            <AuthSessionSettingsSection {...auth} />
          </section>
        ) : null}
      </Modal>
    </div>
  );
};
