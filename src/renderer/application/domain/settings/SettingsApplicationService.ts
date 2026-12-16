import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';
// SettingsApplicationService manages AI provider validation and availability.
import type { AppError, AppErrorCode } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import {
  addAvailableProvider,
  removeAvailableProvider,
} from './SettingsProviderService';
import {
  type SettingsStoreBridge,
  createSettingsStoreBridge,
} from './SettingsStoreBridge';
import {
  createInitialValidationState,
  createInitialValidationTimestamps,
  mergeValidationState,
  mergeValidationTimestamps,
} from './SettingsValidationService';

export type ProviderValidationStatus =
  | 'idle'
  | 'validating'
  | 'available'
  | 'error';

export type ProviderValidationState = {
  status: ProviderValidationStatus;
  errorCode?: AppErrorCode;
};

export type SettingsProviderState = {
  validation: Partial<Record<AiProviderId, ProviderValidationState>>;
  validatedModels: Partial<Record<AiProviderId, string[]>>;
  lastValidatedAt: Partial<Record<AiProviderId, number | null>>;
  availableProviders: AiProviderId[];
};

export type ProviderValidationResult = {
  /** 中文：Provider 验证是否通过。 */
  ok: boolean;
  /** 中文：本次验证得到的可用模型列表。 */
  models?: string[];
  /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
  modelCatalogsByDomain?: ModelCatalogsByDomain;
  /** 中文：验证期间发现的模型能力，交给上层统一持久化。 */
  modelCapabilities?: AuthModelCapabilities;
  /** 中文：验证失败时的统一错误。 */
  error?: AppError;
};

type ProviderValidator = (
  providerId: AiProviderId,
  config?: AiProviderValidationConfig
) => Promise<ProviderValidationResult>;

const createInitialValidationModels = (): Partial<
  Record<AiProviderId, string[]>
> => ({}) as Partial<Record<AiProviderId, string[]>>;

type SettingsApplicationServiceOptions = {
  validateProvider: ProviderValidator;
  getAvailableProviders: () => AiProviderId[];
  getLastValidatedAt: () => Record<AiProviderId, number | null>;
  setAvailableProviders: (providers: AiProviderId[]) => void;
};

type StateListener = (state: SettingsProviderState) => void;

/**
 * Coordinates provider validation and availability for Settings UI.
 */
export class SettingsApplicationService {
  private readonly validateProvider: ProviderValidator;
  private readonly storeBridge: SettingsStoreBridge;
  private readonly listeners = new Set<StateListener>();
  private state: SettingsProviderState;

  constructor(options: SettingsApplicationServiceOptions) {
    this.validateProvider = options.validateProvider;
    this.storeBridge = createSettingsStoreBridge({
      getAvailableProviders: options.getAvailableProviders,
      setAvailableProviders: options.setAvailableProviders,
    });
    const availableProviders = this.storeBridge.getAvailableProviders();
    const lastValidatedAt = options.getLastValidatedAt();
    this.state = {
      validation: createInitialValidationState(availableProviders),
      validatedModels: createInitialValidationModels(),
      lastValidatedAt: {
        ...createInitialValidationTimestamps(),
        ...lastValidatedAt,
      },
      availableProviders,
    };
  }

  public getState(): SettingsProviderState {
    return this.state;
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public syncFromSettings(): void {
    const availableProviders = this.storeBridge.getAvailableProviders();
    this.state = {
      validation: mergeValidationState(
        this.state.validation,
        availableProviders
      ),
      validatedModels: this.state.validatedModels,
      lastValidatedAt: mergeValidationTimestamps(
        this.state.lastValidatedAt,
        availableProviders
      ),
      availableProviders,
    };
    this.notify();
  }

  public async validate(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<ProviderValidationResult> {
    if (this.state.validation[providerId]?.status === 'validating') {
      return {
        ok: false,
        error: { code: 'retryable', reason: 'already_validating' },
      };
    }
    this.updateValidation(providerId, { status: 'validating' });
    const result = await this.validateProvider(providerId, config);
    if (result.ok) {
      if (
        result.modelCatalogsByDomain &&
        !result.modelCatalogsByDomain.ai?.length
      ) {
        // 中文：凭据可发现其他能力不代表文本模型可用，也不能覆盖另一份 AI 凭据的验证事实。
        this.updateValidation(providerId, { status: 'available' });
        return result;
      }
      addAvailableProvider(this.storeBridge, providerId);
      this.updateValidation(providerId, { status: 'available' });
      this.updateValidatedModels(providerId, result.models ?? []);
      this.updateValidatedAt(providerId, Date.now());
      this.syncFromSettings();
      return result;
    }
    removeAvailableProvider(this.storeBridge, providerId);
    this.updateValidation(providerId, {
      status: 'error',
      errorCode: result.error?.code ?? 'retryable',
    });
    this.updateValidatedModels(providerId, []);
    this.syncFromSettings();
    return result;
  }

  public markProviderStale(providerId: AiProviderId): void {
    removeAvailableProvider(this.storeBridge, providerId);
    this.updateValidation(providerId, { status: 'idle' });
    this.updateValidatedModels(providerId, []);
    this.updateValidatedAt(providerId, null);
    this.syncFromSettings();
  }

  private updateValidation(
    providerId: AiProviderId,
    next: ProviderValidationState
  ): void {
    this.state = {
      ...this.state,
      validation: {
        ...this.state.validation,
        [providerId]: next,
      },
    };
    this.notify();
  }

  private updateValidatedAt(
    providerId: AiProviderId,
    value: number | null
  ): void {
    this.state = {
      ...this.state,
      lastValidatedAt: {
        ...this.state.lastValidatedAt,
        [providerId]: value,
      },
    };
    this.notify();
  }

  private updateValidatedModels(
    providerId: AiProviderId,
    models: string[]
  ): void {
    this.state = {
      ...this.state,
      validatedModels: {
        ...this.state.validatedModels,
        [providerId]: models,
      },
    };
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}
