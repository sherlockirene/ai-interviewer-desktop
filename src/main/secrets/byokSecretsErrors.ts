// BYOK secrets store error primitives.
import type { ByokSecretsStoreErrorCode } from './byokSecretsTypes';

export class ByokSecretsStoreError extends Error {
  public readonly code: ByokSecretsStoreErrorCode;

  constructor(code: ByokSecretsStoreErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export const createByokSecretsError = (
  code: ByokSecretsStoreErrorCode,
  message: string
): ByokSecretsStoreError => new ByokSecretsStoreError(code, message);

