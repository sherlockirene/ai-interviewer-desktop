// BYOK profile switch hook for settings provider section.
import { useCallback, useEffect, useMemo, useState } from 'react';

type UseByokProfileSwitcherInput = {
  /** 中文：设置 Store 持久化的当前凭据档案 ID，是唯一活动档案来源。 */
  persistedActiveProfileId: string;
  /** 中文：将档案选择写回设置 Store。 */
  onPersistActiveProfileIdChange: (profileId: string) => void;
};

type UseByokProfileSwitcherOutput = {
  /** 中文：安全凭据库中已存在的档案 ID。 */
  profiles: string[];
  /** 中文：当前设置 Store 选择在 UI 中的即时投影。 */
  activeProfileId: string;
  isLoading: boolean;
  errorMessage: string | null;
  switchProfile: (profileId: string) => Promise<void>;
  createProfile: (profileId: string) => Promise<{ ok: boolean; code?: string }>;
  renameProfile: (
    currentProfileId: string,
    nextProfileId: string
  ) => Promise<{ ok: boolean; code?: string }>;
  deleteProfile: (profileId: string) => Promise<{ ok: boolean; code?: string }>;
};

const DEFAULT_PROFILE_ID = 'default';

const resolveByokSecretsApi = () =>
  typeof window === 'undefined' ? undefined : window.App?.byokSecrets;

/** 中文：管理 BYOK 档案界面；活动档案只从设置 Store 读取并写回。 */
export const useByokProfileSwitcher = (
  input: UseByokProfileSwitcherInput
): UseByokProfileSwitcherOutput => {
  const [profiles, setProfiles] = useState<string[]>([DEFAULT_PROFILE_ID]);
  const [activeProfileId, setActiveProfileId] = useState(
    input.persistedActiveProfileId || DEFAULT_PROFILE_ID
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resolveErrorCode = (error: unknown): string => {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as { code?: unknown }).code === 'string'
    ) {
      return (error as { code: string }).code;
    }
    return 'io_error';
  };

  const normalizeProfileId = (value: string): string | null => {
    const normalized = value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!normalized) {
      return null;
    }
    return normalized;
  };

  const refreshProfiles = useCallback(
    async (options?: {
      /** 中文：创建/重命名/删除后优先选择的有效档案 ID。 */
      preferredProfileId?: string;
    }): Promise<void> => {
      const api = resolveByokSecretsApi();
      if (!api) {
        setProfiles([DEFAULT_PROFILE_ID]);
        setActiveProfileId(DEFAULT_PROFILE_ID);
        input.onPersistActiveProfileIdChange(DEFAULT_PROFILE_ID);
        setIsLoading(false);
        return;
      }
      const availableProfiles = await api.listProfiles();
      const nextProfiles =
        availableProfiles.length > 0 ? availableProfiles : [DEFAULT_PROFILE_ID];
      const candidateProfileId =
        options?.preferredProfileId ?? input.persistedActiveProfileId;
      const desiredProfileId = nextProfiles.includes(candidateProfileId)
        ? candidateProfileId
        : nextProfiles.includes(DEFAULT_PROFILE_ID)
          ? DEFAULT_PROFILE_ID
          : nextProfiles[0];
      setProfiles(nextProfiles);
      setActiveProfileId(desiredProfileId);
      if (desiredProfileId !== input.persistedActiveProfileId) {
        input.onPersistActiveProfileIdChange(desiredProfileId);
      }
      setIsLoading(false);
    },
    [input.persistedActiveProfileId, input.onPersistActiveProfileIdChange]
  );

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  const switchProfile = useCallback(
    async (profileId: string): Promise<void> => {
      if (!profileId.trim()) {
        return;
      }
      const api = resolveByokSecretsApi();
      if (!api) {
        setActiveProfileId(DEFAULT_PROFILE_ID);
        input.onPersistActiveProfileIdChange(DEFAULT_PROFILE_ID);
        return;
      }
      setActiveProfileId(profileId);
      input.onPersistActiveProfileIdChange(profileId);
    },
    [input.onPersistActiveProfileIdChange]
  );

  const createProfile = useCallback(
    async (profileId: string): Promise<{ ok: boolean; code?: string }> => {
      const normalized = normalizeProfileId(profileId);
      if (!normalized) {
        setErrorMessage('invalid_args');
        return { ok: false, code: 'invalid_args' };
      }
      const api = resolveByokSecretsApi();
      if (!api) {
        setErrorMessage('io_error');
        return { ok: false, code: 'io_error' };
      }
      try {
        await api.createProfile(normalized);
        setErrorMessage(null);
        await refreshProfiles({
          preferredProfileId: normalized,
        });
        return { ok: true };
      } catch (error) {
        const code = resolveErrorCode(error);
        setErrorMessage(code);
        return { ok: false, code };
      }
    },
    [refreshProfiles]
  );

  const renameProfile = useCallback(
    async (
      currentProfileId: string,
      nextProfileId: string
    ): Promise<{ ok: boolean; code?: string }> => {
      const normalizedCurrentProfileId = normalizeProfileId(currentProfileId);
      const normalizedNextProfileId = normalizeProfileId(nextProfileId);
      if (!normalizedCurrentProfileId || !normalizedNextProfileId) {
        setErrorMessage('invalid_args');
        return { ok: false, code: 'invalid_args' };
      }
      const api = resolveByokSecretsApi();
      if (!api?.renameProfile) {
        setErrorMessage('io_error');
        return { ok: false, code: 'io_error' };
      }
      try {
        await api.renameProfile(
          normalizedCurrentProfileId,
          normalizedNextProfileId
        );
        setErrorMessage(null);
        const shouldFollowRenamedProfile =
          activeProfileId === normalizedCurrentProfileId;
        await refreshProfiles({
          preferredProfileId: shouldFollowRenamedProfile
            ? normalizedNextProfileId
            : activeProfileId,
        });
        return { ok: true };
      } catch (error) {
        const code = resolveErrorCode(error);
        setErrorMessage(code);
        return { ok: false, code };
      }
    },
    [refreshProfiles]
  );

  const deleteProfile = useCallback(
    async (profileId: string): Promise<{ ok: boolean; code?: string }> => {
      const normalizedProfileId = normalizeProfileId(profileId);
      if (!normalizedProfileId) {
        setErrorMessage('invalid_args');
        return { ok: false, code: 'invalid_args' };
      }
      const api = resolveByokSecretsApi();
      if (!api) {
        setErrorMessage('io_error');
        return { ok: false, code: 'io_error' };
      }
      try {
        await api.deleteProfile(normalizedProfileId);
        setErrorMessage(null);
        await refreshProfiles({
          preferredProfileId:
            activeProfileId === normalizedProfileId
              ? DEFAULT_PROFILE_ID
              : activeProfileId,
        });
        return { ok: true };
      } catch (error) {
        const code = resolveErrorCode(error);
        setErrorMessage(code);
        return { ok: false, code };
      }
    },
    [activeProfileId, refreshProfiles]
  );

  return useMemo(
    () => ({
      profiles,
      activeProfileId,
      isLoading,
      errorMessage,
      switchProfile,
      createProfile,
      renameProfile,
      deleteProfile,
    }),
    [
      profiles,
      activeProfileId,
      isLoading,
      errorMessage,
      switchProfile,
      createProfile,
      renameProfile,
      deleteProfile,
    ]
  );
};

export type { UseByokProfileSwitcherInput, UseByokProfileSwitcherOutput };
