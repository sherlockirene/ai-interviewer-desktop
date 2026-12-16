// Runtime singleton wiring for renderer auth session orchestration.
import {
  AuthSessionService,
  type AuthSessionViewState,
} from 'renderer/application/domain/auth/AuthSessionService';
import { resolveByokApiKey } from 'renderer/application/domain/providers/byokCredentialResolver';
import {
  getNotificationRuntime,
  resetNotificationRuntimeForStories,
} from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import { initializeCapabilityCredentialRuntime } from './capabilityCredentialBindingRuntime';
import {
  createRuntimeAuthFacade,
  getWindowLogger,
} from '../factories/runtimeHelpers';

type AuthRuntime = {
  service: AuthSessionService;
  /** 中文：释放认证态到 Server 能力反馈门控的订阅。 */
  disposeCapabilityFeedbackAuthState: () => void;
};

let runtimeInstance: AuthRuntime | null = null;
let hydrateInFlight: Promise<AuthSessionViewState> | null = null;

const hydrateRuntimeSession = (runtime: AuthRuntime): void => {
  if (hydrateInFlight) {
    getWindowLogger()?.info('[auth-runtime] startup hydrate already in flight');
    return;
  }
  const startedAt = Date.now();
  getWindowLogger()?.info('[auth-runtime] startup hydrate begin');
  hydrateInFlight = initializeCapabilityCredentialRuntime()
    .then(() => runtime.service.hydrateSession())
    .then(state => {
      getWindowLogger()?.info('[auth-runtime] startup hydrate summary', {
        status: state.session.status,
        hasProfile: Boolean(state.profile),
        hasError: Boolean(state.error),
        elapsedMs: Date.now() - startedAt,
      });
      return state;
    })
    .finally(() => {
      getWindowLogger()?.info('[auth-runtime] startup hydrate settled');
      hydrateInFlight = null;
    });
};

/**
 * Returns the singleton auth runtime and triggers initial hydrate once.
 */
export const getAuthRuntime = (): AuthRuntime => {
  if (runtimeInstance) {
    return runtimeInstance;
  }
  getWindowLogger()?.info('[auth-runtime] create runtime instance');
  const settingsValidationFacade = new PreloadSettingsValidationFacade();
  const notificationRuntime = getNotificationRuntime();
  const service = new AuthSessionService(
    createRuntimeAuthFacade(),
    notificationRuntime.center,
    getWindowLogger(),
    {
      listProviderModels: settingsValidationFacade.listProviderModels.bind(
        settingsValidationFacade
      ),
      /** 中文：模型目录刷新按冻结 ID 或当前档案的最近 ID 临时取密钥。 */
      resolveByokApiKey: input => {
        const api = window.App?.byokSecrets;
        return api
          ? resolveByokApiKey({ ...input, api })
          : Promise.resolve(null);
      },
      /** 中文：登录恢复正式 BYOK Binding 时只读取凭据 ID，不暴露密钥明文。 */
      resolveByokCredentialId: async ({ providerId, profileId }) => {
        const api = window.App?.byokSecrets;
        return api?.getLastUsedCredentialId
          ? api.getLastUsedCredentialId(providerId, profileId)
          : null;
      },
    }
  );
  runtimeInstance = {
    service,
    disposeCapabilityFeedbackAuthState: service.subscribe(state => {
      notificationRuntime.setCapabilityFeedbackAuthenticated(
        state.session.status === 'authenticated' && !state.isBusy
      );
    }),
  };
  hydrateRuntimeSession(runtimeInstance);
  return runtimeInstance;
};

/** 中文：等待应用启动时的一次会话恢复完成，避免恢复中的付费账户短暂被试用门禁拦截。 */
export const waitForAuthStartupHydration =
  async (): Promise<AuthSessionViewState> => {
    const runtime = getAuthRuntime();
    try {
      if (hydrateInFlight) await hydrateInFlight;
    } catch {
      // 中文：认证恢复错误由会话状态承载；门禁会按错误状态放行，避免误锁账户。
    }
    return runtime.service.getState();
  };

/**
 * Resets auth runtime cache for story/test isolation.
 */
export const resetAuthRuntimeForStories = (): void => {
  runtimeInstance?.disposeCapabilityFeedbackAuthState();
  runtimeInstance = null;
  hydrateInFlight = null;
  resetNotificationRuntimeForStories();
};
