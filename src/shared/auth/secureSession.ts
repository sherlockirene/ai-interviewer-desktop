// Shared contract for secure persisted desktop auth session metadata.
export const AUTH_SECURE_SESSION_IPC_CHANNELS = {
  get: 'auth-secure-session:get',
  mutate: 'auth-secure-session:mutate',
  getSnapshot: 'auth-secure-session:get-snapshot',
  set: 'auth-secure-session:set',
  clear: 'auth-secure-session:clear',
  getCredentials: 'auth-secure-session:get-credentials',
  getRecentCredentials: 'auth-secure-session:get-recent-credentials',
  setRecentCredentials: 'auth-secure-session:set-recent',
} as const;

export type AuthCredentials = {
  email: string;
  password: string;
};

export type RecentCredential = {
  email: string;
  /** null = remember session only (no password saved), string = password saved */
  password: string | null;
  /** Unix timestamp (ms) of the last successful login with this account. */
  lastUsedAt: number;
};

export type PersistedAuthSessionV1 = {
  version: 1;
  userId: string | null;
  sessionId: string;
  deviceId: string | null;
  refreshToken: string;
  lastAuthAt: number;
  updatedAt: number;
  /** Saved login credentials (present only when user checked "remember password"). */
  credentials?: AuthCredentials;
  /** Whether the user explicitly enabled credential saving. */
  rememberCredentials?: boolean;
  /** List of recently used accounts for quick switching (max 5, sorted by lastUsedAt desc). */
  recentCredentials?: RecentCredential[];
};

export type PersistedAuthSession = PersistedAuthSessionV1;

/** 中文注释：启动期共享的安全存储读取结果，避免重复触发钥匙串访问。 */
export type AuthSecureSessionSnapshot = {
  /** 已解密的持久会话；读取失败或无文件时为空。 */
  session: PersistedAuthSession | null;
  readFailed?: boolean;
  /** 从同一会话快照投影出的最近账号列表。 */
  recentCredentials: RecentCredential[];
};

/** 对外只暴露失败阶段，不包含路径、异常内容或凭据。 */
export type CredentialSaveFailureReason =
  | 'keychain_unavailable' | 'decrypt_failed' | 'invalid_data' | 'read_io_failed'
  | 'encryption_failed' | 'write_failed' | 'limit_reached' | 'unknown';

export type PersistedAuthSessionWriteResult = {
  ok: boolean;
  reason?: 'encryption_unavailable' | 'write_failed' | 'read_failed' | 'limit_reached';
  detail?: CredentialSaveFailureReason;
};

/** Operations are applied against the latest decrypted state in the main process. */
export type AuthSecureSessionMutation =
  | { kind: 'refresh'; session: PersistedAuthSession; expectedSessionId?: string }
  | { kind: 'login'; session: PersistedAuthSession; account: RecentCredential; remember: boolean; replaceEmail?: string }
  | { kind: 'remove'; email: string }
  | { kind: 'clear' };
