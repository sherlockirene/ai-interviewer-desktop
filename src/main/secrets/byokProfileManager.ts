// Profile management for BYOK secrets.
import { createByokSecretsError } from './byokSecretsErrors';
import type { ByokOperationMeta } from './byokSecretsLogFns';
import { DEFAULT_BYOK_PROFILE_ID } from './byokSecretsSchemaFns';
import { ensureByokProfile } from './byokSecretsStateFns';
import { normalizeByokId } from './byokSecretsValidateFns';
import {
  loadMainByokSecretsState,
  saveMainByokSecretsState,
} from './mainByokSecretsPersistence';

type ByokOperationWrapper = {
  withMutation: <T>(
    /** 中文：需要串行执行的凭据库读改写操作。 */
    mutation: () => Promise<T>
  ) => Promise<T>;
  withOp: <T>(
    meta: ByokOperationMeta,
    run: () => Promise<T>,
    projectResultMeta?: (result: T) => Record<string, unknown>
  ) => Promise<T>;
};

export const createByokProfileManager = (wrapper: ByokOperationWrapper) => {
  const listProfiles = async (): Promise<string[]> =>
    wrapper.withOp(
      { op: 'listProfiles' },
      async () => {
        const state = await loadMainByokSecretsState();
        return Object.keys(state.profiles);
      },
      result => ({
        profileCount: result.length,
        profileIds: result,
      })
    );

  const addProfile = async (profileId: string): Promise<void> => {
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      { op: 'addProfile', profileId: normalizedProfileId },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          ensureByokProfile(state, normalizedProfileId);
          await saveMainByokSecretsState(state);
        })
    );
  };

  const renameProfile = async (
    currentProfileId: string,
    nextProfileId: string
  ): Promise<void> => {
    const normalizedCurrentProfileId = normalizeByokId(
      currentProfileId,
      'profileId'
    );
    const normalizedNextProfileId = normalizeByokId(nextProfileId, 'profileId');
    if (normalizedCurrentProfileId === normalizedNextProfileId) {
      return;
    }
    return wrapper.withOp(
      {
        op: 'renameProfile',
        profileId: normalizedCurrentProfileId,
        nextProfileId: normalizedNextProfileId,
      },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          const currentProfile = state.profiles[normalizedCurrentProfileId];
          if (!currentProfile) {
            throw createByokSecretsError('not_found', 'profile not found');
          }
          if (state.profiles[normalizedNextProfileId]) {
            throw createByokSecretsError(
              'invalid_args',
              'profile already exists'
            );
          }
          state.profiles[normalizedNextProfileId] = currentProfile;
          delete state.profiles[normalizedCurrentProfileId];
          await saveMainByokSecretsState(state);
        })
    );
  };

  const removeProfile = async (profileId: string): Promise<void> => {
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    if (normalizedProfileId === DEFAULT_BYOK_PROFILE_ID) {
      throw createByokSecretsError(
        'invalid_args',
        'default profile cannot be deleted'
      );
    }
    return wrapper.withOp(
      { op: 'removeProfile', profileId: normalizedProfileId },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          if (!state.profiles[normalizedProfileId]) {
            throw createByokSecretsError('not_found', 'profile not found');
          }
          delete state.profiles[normalizedProfileId];
          await saveMainByokSecretsState(state);
        })
    );
  };

  return {
    listProfiles,
    addProfile,
    renameProfile,
    removeProfile,
  };
};

export type ByokProfileManager = ReturnType<typeof createByokProfileManager>;
