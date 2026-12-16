# BYOK Secrets Storage

## Scope
- 仅描述桌面端 BYOK secrets 的最终实现策略。
- 不包含服务端密钥管理。

## Storage Policy
- BYOK secrets 持久化到 `byok.secrets.secure`。
- 使用 Electron `safeStorage` 加密，设备级存储。
- settings 持久化只允许保存非敏感引用（例如 `activeProfileId`、`selectedKeyId`）。

## Runtime Rules
- 验证成功即保存（无“保存按钮”）。
- Provider 卡片仅在 BYOK 模式展示 key 区域。
- Server 模式不展示 key 区域。
- 复制操作通过 `revealOnce` 临时读取明文，renderer 不缓存明文。

## Profile Behavior
- Profile 切换入口位于已验证 provider 区域顶部。
- 切换 profile 后，key summary 与 selected key 联动刷新。

## Security Guardrails
- settings persist 中禁止出现敏感字段名：
  - `ApiKey`
  - `Secret`
  - `Token`
  - `Authorization`
  - `Credential`
- 日志输出默认脱敏：命中上述字段名时输出 `[REDACTED]`。

## Failure Policy
- `safeStorage` 不可用时返回 `encryption_unavailable`。
- 自动保存失败不阻断验证成功主流程，但需提示“无法记住密钥”。
