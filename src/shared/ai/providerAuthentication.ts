/** 中文：能力协议适配器接收的认证材料，明文只停留在 Preload 执行边界。 */
export type AiProviderAuthorization = {
  /** 中文：由控制面指定的凭据传递方式。 */
  delivery: 'headers' | 'query' | 'none';
  /** 中文：Provider 协议要求的认证模式。 */
  authMode?: string;
  /** 中文：临时请求头，不返回 Renderer。 */
  headers?: Record<string, string>;
  /** 中文：临时查询参数，不返回 Renderer。 */
  query?: Record<string, string>;
  /** 中文：结构化认证字段，由协议适配器翻译。 */
  credentials?: Record<string, unknown>;
};
/** 中文：来源准备与协议适配分离，各能力共用认证材料契约。 */
export type AiAdapterAuthentication =
  | {
      /** 中文：用户自有凭据。 */ source: 'byok';
      /** 中文：凭据 Manifest 允许的明文字段。 */ credentialFields: Readonly<
        Record<string, string>
      >;
    }
  | {
      /** 中文：平台授权的临时凭据。 */ source: 'server';
      /** 中文：控制面签发的认证材料。 */ providerAuth: Readonly<AiProviderAuthorization>;
    }
  | { /** 中文：本地能力无需云端认证。 */ source: 'local' };
