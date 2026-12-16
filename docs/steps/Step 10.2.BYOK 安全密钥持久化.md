# Step 10.2 — BYOK 安全密钥持久化（验证即保存 / BYOK 才展示 / Profile 顶部切换）

## Overview
本步骤将 BYOK 的敏感信息（OpenAI/Tencent/Ollama 等 provider 的 key/secret）从明文 settings.json 中彻底剥离，统一使用 Electron safeStorage 加密后写入独立文件 `byok.secrets.secure`（设备级，与登录账号无关）。Settings UI 侧实现“验证成功即保存”（无保存按钮），并且仅当用户选择 BYOK 模式时在 Provider 卡片中展示已保存 Key 的 mask/选择/复制/删除；Profile 切换入口位于“已验证 provider 区域”顶部，切换后刷新所有卡片的 key summary。

---

## Goal
- 安全持久化 BYOK secrets（device scope + profile），不影响现有临时输入（内存态）行为
- 验证成功自动保存（无保存按钮）
- BYOK 模式卡片展示 key mask/选择/复制/删除；Server 模式不显示 key 区域
- Profile 切换位于 verified providers 区域顶部，并驱动 key summary 刷新
- 强禁止敏感字段回流到 settings.json，日志/错误输出默认脱敏

---

## Non-Goals
- 不改变现有 provider 的验证逻辑语义（仅在“验证成功”后追加写 secure）
- 不新增服务器侧能力、不改控制面（server mode）逻辑
- 不实现复杂的 key 管理（批量导入/导出、云同步、跨设备同步）
- 不要求 renderer 长期持有明文 key（仅支持 revealOnce 用于复制）
- 不做完整的 profile CRUD UI（允许先做 minimal：切换已有 profile；创建/删除可后续补）

---

## Step 10.2.1 — BYOK secrets 安全存储层（device scope + profile + 多 key + lastVerifiedAt）
### Overview
新增并完善 BYOK secrets 的安全存储模块，使用 safeStorage 加密后落盘到 `byok.secrets.secure`。存储结构版本化，并支持 profile、同 provider 多 key、每个 key 的 lastVerifiedAt 元数据。

### Goal
- 生成并维护 `byok.secrets.secure`（加密）
- schema（解密后）支持：
  - `version`
  - `activeProfileId`
  - `profiles[profileId].providers[providerId].byokKeys[keyId] = { value, label?, createdAt, updatedAt, lastVerifiedAt? }`
  - `lastUsedKeyId?`
- 提供可被 IPC 调用的 store API（内部模块），并保证日志不输出明文

### Implementation Plan
1. 新增 main 模块目录（如不存在）：`src/main/secrets/`
2. 新建/更新文件：
   - `src/main/secrets/byokSecretsStore.ts`
     - `load()`：读取 secure 文件，safeStorage.decryptString
     - `save(state)`：safeStorage.encryptString 后写文件
     - schema 校验 + 版本迁移（v1 起步）
     - `getActiveProfileId()/setActiveProfileId()`
     - `listProfiles()/createProfile(profileId)/deleteProfile(profileId)`（保护 default 不可删）
     - `listKeys(providerId, profileId)`：仅返回 summary（不含 value）
     - `upsertKey(providerId, keyId, value, meta)`：trim、禁止换行；设置 createdAt/updatedAt/lastVerifiedAt
     - `deleteKey(providerId, keyId, profileId)`
     - `revealOnce(providerId, keyId, profileId)`：返回 value（仅内部使用；后续由 IPC 暴露）
3. safeStorage 不可用：
   - 在 store 初始化时检查 `safeStorage.isEncryptionAvailable()`
   - 不可用则抛出标准错误码 `encryption_unavailable`
4. 观测：
   - 所有操作打日志：op/providerId/keyId/profileId/ok/errCode（禁止 value）
5. 最小测试：
   - 新增 `src/main/secrets/__test__/byokSecretsStore.test.ts`
     - mock safeStorage 加解密
     - set->list->delete 流程
     - activeProfile 默认与切换
     - lastVerifiedAt 写入行为

### Test Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 手工/日志确认：写入时日志不包含 key 明文

### Implementation Audit（2026-02-21）
- 已落地文件（main secrets store 层）：
  - `src/main/secrets/mainByokSecretsService.ts`
  - `src/main/secrets/mainByokSecretsPersistence.ts`
  - `src/main/secrets/byokSecretsSchemaFns.ts`
  - `src/main/secrets/byokSecretsValidateFns.ts`
  - `src/main/secrets/byokSecretsStateFns.ts`
  - `src/main/secrets/byokSecretsLogFns.ts`
  - `src/main/secrets/byokSecretsErrors.ts`
  - `src/main/secrets/byokSecretsTypes.ts`
  - `src/main/secrets/byokSecretsStore.ts`（兼容导出层）
  - `src/main/secrets/__test__/byokSecretsStore.test.ts`
- 已实现能力：
  - 使用 `safeStorage` 对 `byok.secrets.secure` 加密读写；
  - schema v1（`version/activeProfileId/profiles/providers/byokKeys/lastUsedKeyId`）；
  - profile 管理（默认 `default` 不可删除）；
  - provider 多 key 管理与 summary 列表（不含明文）；
  - `lastVerifiedAt` 写入与保留；
  - `encryption_unavailable` 错误分支；
  - 日志仅输出 `op/providerId/keyId/profileId/ok/errCode`，无明文 value。
- 验证结果（实现当次）：
  - `pnpm lint:structure` ✅
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅

---

## Step 10.2.2 — BYOK secrets IPC（masked summary + revealOnce，独立于账号）
### Overview
新增 IPC 合约与实现，提供 BYOK secrets 的安全访问通道。默认返回 masked/summary，只有显式 copy 操作触发 `revealOnce` 返回明文且不落 renderer store。

### Goal
- IPC API（preload 暴露给 renderer）：
  - `byokSecrets:listKeys(providerId, profileId?) -> [{ keyId, label?, createdAt, updatedAt, lastVerifiedAt? }]`
  - `byokSecrets:upsertKey(providerId, keyId, value, { label?, lastVerifiedAt? }, profileId?)`
  - `byokSecrets:deleteKey(providerId, keyId, profileId?)`
  - `byokSecrets:revealOnce(providerId, keyId, profileId?) -> { value }`
  - `byokSecrets:getActiveProfileId() / setActiveProfileId(profileId)`
  - `byokSecrets:listProfiles() / createProfile(profileId) / deleteProfile(profileId)`
- IPC 不依赖登录账号，不读取 userId
- 返回值默认不含明文（除 revealOnce）

### Implementation Plan
1. shared 合约：
   - `src/shared/secrets/types.ts`
     - ProviderId/KeyId/ProfileId 类型
     - Summary 类型（不含 value）
     - 错误码：`encryption_unavailable | invalid_args | io_error | not_found`
   - `src/shared/secrets/ipc.ts`
     - channel 常量与 payload schema（尽量复用已有风格）
2. main IPC 注册：
   - `src/main/secrets/registerByokSecretsIpc.ts`
     - handler 参数校验（providerId/keyId/profileId 必填约束）
     - 调用 store API
     - 错误映射统一化（不透出内部堆栈）
3. preload 暴露：
   - `src/preload/secrets/byokSecretsAPI.ts`
   - 在 `src/preload/api.ts` 聚合导出
4. 测试：
   - 至少覆盖：listKeys 不返回 value；revealOnce 仅在调用时返回 value
5. 安全：
   - 所有 IPC handler 日志仅记录 summary，不记录 value

### Test Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 手工：在 devtools/日志中搜 `sk-` / `secret` 不应出现明文（除非你刻意打印）

### Implementation Audit（2026-02-21）
- 已落地文件（Step 10.2.2）：
  - `src/shared/secrets/types.ts`
  - `src/shared/secrets/ipc.ts`
  - `src/main/secrets/registerByokSecretsIpc.ts`
  - `src/main/secrets/__test__/registerByokSecretsIpc.test.ts`
  - `src/preload/secrets/byokSecretsAPI.ts`
  - `src/preload/secrets/__test__/byokSecretsAPI.test.ts`
  - `src/main/index.ts`（注册 `registerByokSecretsIpc`）
  - `src/preload/api.ts`（聚合 `byokSecrets`）
  - `src/preload/__test__/api.test.ts`（聚合层断言补充）
- 已实现能力：
  - shared IPC 合约与错误码类型；
  - main IPC handlers：`list/upsert/delete/reveal/profile-*` 全覆盖；
  - preload API 对应暴露；
  - `listKeys` 返回 summary（不含明文），`revealOnce` 显式调用才返回 `{ value }`；
  - IPC 层参数校验 + 错误映射（不透出内部堆栈）。
- 安全说明：
  - IPC 日志仅记录 `op/providerId/keyId/profileId/ok/errCode`；
  - `upsert` 操作不记录 value，`reveal` 仅返回给调用方。
- 验证结果（实现当次）：
  - `pnpm lint:structure` ✅
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅

---

## Step 10.2.3 — “验证成功即保存”（移除保存按钮语义，写入 secure 发生在验证成功回调）
### Overview
在 Settings 的 provider 验证链路中，当且仅当 BYOK 模式下 key 验证成功时，自动写入 secure store，并写入 lastVerifiedAt；不新增任何“保存按钮”。

### Goal
- 验证成功后自动保存 key 到 `byok.secrets.secure`
- 无保存按钮；保存逻辑仅存在于验证成功分支
- 避免频繁写盘：仅当 key 变化或不存在时 upsert
- 验证失败不保存
- 保存后 UI summary 自动刷新（不含明文）

### Implementation Plan
1. 定位验证链路（你现有的 settings validation hooks）：
   - 找到 BYOK key 的验证入口与成功回调（例如 `features/settings/hooks/validation/...`）
2. 在“BYOK + 验证成功”分支插入：
   - 读取 `activeProfileId`（来自 byokSecrets API 或 settings 引用）
   - 计算 `keyId`：
     - 若用户当前未选择 keyId：默认 `default`
   - 调用 `byokSecrets.upsertKey(providerId, keyId, inputKey, { label?, lastVerifiedAt: Date.now() }, activeProfileId)`
3. 保存后刷新：
   - 触发 `listKeys` 更新 summary（可通过 hook 的 refresh 或依赖 activeProfileId/providerId）
4. safeStorage unavailable：
   - 自动保存失败时：
     - 不阻塞验证成功的业务流程（仍视为验证通过）
     - UI 提示“系统加密不可用，无法记住密钥”（不含敏感信息）
5. 保护：确保不会把 key 写进 settings store 的 persisted slice
6. 测试：
   - 新增一个单元/集成测试：
     - mock byokSecrets API
     - 验证成功 -> 调用 upsertKey，并传入 lastVerifiedAt
     - 验证失败 -> 不调用 upsertKey

### Test Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 手工：验证成功后重启 app，BYOK 模式显示已保存 key summary
- 手工：`rg -n "ApiKey|Secret|Token" <settings.json path>` 不出现明文 key

### Implementation Audit（2026-02-21）
- 已落地文件（Step 10.2.3）：
  - `src/renderer/features/settings/hooks/validation/provider/validateRunner.ts`
  - `src/renderer/features/settings/hooks/validation/useProviderValidation.ts`
  - `src/renderer/features/settings/hooks/validation/provider/validateRunner.test.ts`
  - `src/renderer/features/settings/hooks/validation/useProviderValidation.test.ts`
- 已实现能力：
  - 仅在 `sourceType === 'byok'` 且 provider 验证成功时调用 `window.App.byokSecrets.upsertKey`；
  - `upsert` 负载包含 `providerId/keyId/value/lastVerifiedAt`，默认 keyId 为 `default`；
  - 验证失败不会触发保存；
  - 自动保存失败（如 `encryption_unavailable`）不阻塞验证成功主流程，仅记录错误并提示；
  - 保存后通过刷新链路更新 key summary（不暴露明文）。
- 验证结果（实现当次）：
  - `pnpm lint:structure` ✅
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅

---

## Step 10.2.4 — Provider 卡片 UI：仅 BYOK 展示 Key 区域（位置严格：Model 下 / Last Verified 上），支持选择/复制/删除
### Overview
Provider 卡片当前支持 Server/BYOK 两种能力。本步骤将 Key 管理 UI 放入卡片内部，并严格限制：只有 BYOK 模式展示；并且位置固定在“模型下拉框下面、最近一次验证时间上面”。

### Goal
- Server 模式：不展示 key UI
- BYOK 模式：展示 key UI（若有多个可选择）
  - 下拉选择 keyId（来自 listKeys summary）
  - mask 显示（例如 `****abcd`，仅末尾 4-6 位）
  - 两个图标按钮：复制（revealOnce + clipboard）、删除（deleteKey）
- key UI 位置固定：
  - Model dropdown 之后
  - Last verified time 之前
- selectedKeyId（引用）允许存 settings（非敏感）

### Implementation Plan
1. 新增/更新 hook：
   - `features/settings/hooks/useByokKeysSummary.ts`
     - 入参：providerId
     - 读取 `activeProfileId`
     - 输出：`keys[] summary`、`selectedKeyId`、`setSelectedKeyId`、`deleteKey`、`copyKey`
2. UI 接入位置：
   - 定位 provider card 的布局文件（如 `providerCardFactory.tsx` 或 cards 子组件）
   - 在 Model dropdown 后插入 `<ByokKeyRow/>`：
     - `if mode !== 'byok' return null`
3. mask 规则：
   - summary 不含 value，因此 mask 需基于 `keyId`/`label` + “存在状态”
   - 复制时才 revealOnce 得到 value，用于写剪贴板并立即丢弃
4. 删除规则：
   - delete 当前 keyId 后：
     - 若仍有 keys：选第一个
     - 若无 keys：则删除本卡片的BYOK能力，选中Server能力，若本卡片无Server能力则选择一个可用的能力（优先Server），若一个可用没有则显示兜底文案（已有）
5. i18n：
   - 新增 key：`Key` `Copy` `Delete` `No saved keys` `Saved` `Last verified`
6. 测试：
   - UI test：BYOK 模式渲染 key 区域；Server 模式不渲染
   - copy 动作：调用 revealOnce（mock）且不写入 store

### Test Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 手工：切换 Server/BYOK，key 区域显隐正确
- 手工：key 区域位置符合“model 下 / lastVerified 上”

### Implementation Audit（2026-02-22）
- 已落地文件（Step 10.2.4）：
  - `src/renderer/features/settings/hooks/useByokKeysSummary.ts`
  - `src/renderer/features/settings/hooks/__test__/useByokKeysSummary.test.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/AiProviderCard.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/SettingsProviderSection.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/sections/provider/SettingsProviderSectionSpec.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/types/SettingsProviderSection.types.ts`
  - `src/renderer/features/settings/ui/SettingsPage/types/SettingsPage.types.ts`
  - `src/renderer/features/settings/ui/SettingsPage/SettingsPage.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts`
  - `src/renderer/features/settings/ui/SettingsPage/__test__/SettingsProviderSection.test.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsPage.providers.stories.tsx`
- 已实现能力：
  - Provider 卡片中仅 BYOK 模式展示 key 区域，Server 模式不展示；
  - key 区域位置固定在 Model 下、Last verified 上；
  - 支持 key 选择/复制/删除，复制通过 `revealOnce`，不落 renderer 持久状态；
  - 删除最后一个 BYOK key 时触发既有 fallback 逻辑；
  - 按钮改为图标交互并保留可访问性标签。
- 验证结果（实现当次）：
  - `pnpm lint:structure` ✅
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅

---

## Step 10.2.5 — Profile 切换：放在“已验证 provider 区域”顶部（所有卡片最上方）+ 守门增强与文档收口
### Overview
将 Profile 切换入口放在 verified providers 区域顶部（所有卡片最上方）。切换 profile 后，所有 provider 卡片的 key summary 自动刷新。并增强 guardrails：强禁止敏感字段回流到 settings；日志/错误统一脱敏；更新文档固化规则。

### Goal
- 在 verified providers list 顶部增加 Profile dropdown
- 切换 profile 生效：
  - `byokSecrets.setActiveProfileId(profileId)`
  - provider 卡片 key summary 刷新
- settings.json 仅持久化 `activeProfileId` 与 `selectedKeyIdByProvider` 之类引用
- guardrails：敏感字段名禁止进入 settings persist + 日志脱敏
- 文档：写死最终目录与安全策略（无过渡说明）

### Implementation Plan
1. UI：
   - 找到 verified providers 区域容器（SettingsPage 或 provider section）
   - 在卡片列表渲染之前插入 `ProfileSwitcher`：
     - dropdown options：`byokSecrets.listProfiles()`
     - value：`byokSecrets.getActiveProfileId()`（或 settings 引用）
2. 状态联动：
   - activeProfileId 进入 settings（非敏感）
   - hook 依赖 activeProfileId，变化触发 listKeys 刷新
3. guardrails：
   - 在 guardrails test 中新增规则：
     - settings persist slice / schema 中不得出现：`ApiKey|Secret|Token|Authorization|Credential`
   - 新增最小负例测试（确保守门能拦住）
4. redaction：
   - 在 logger/error mapper 增加一层：检测对象 key 命中敏感字段名时替换为 `[REDACTED]`
5. docs：
   - 新增/更新 `docs/architecture/secrets-storage.md`：
     - BYOK device scope + profile
     - 验证成功自动保存（无保存按钮）
     - BYOK 才展示 key UI
     - revealOnce 复制语义
     - safeStorage unavailable 降级
   - 更新 `docs/structure-guidelines.md`：敏感字段禁止进入 settings

### Test Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 手工：切换 profile 后，BYOK 模式卡片 key 列表随之变化
- 守门：故意引入敏感字段名会触发测试失败（证明规则生效）

### Implementation Audit（2026-02-22）
- 已落地文件（Step 10.2.5）：
  - `src/renderer/features/settings/hooks/useByokProfileSwitcher.ts`
  - `src/renderer/features/settings/hooks/__test__/useByokProfileSwitcher.test.tsx`
  - `src/renderer/features/settings/hooks/useByokKeysSummary.ts`
  - `src/renderer/features/settings/hooks/core/orchestrator/useSettingScreenState.core.ts`
  - `src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/SettingsProviderSection.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/sections/provider/SettingsProviderSectionSpec.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/SettingsPage.tsx`
  - `src/renderer/features/settings/ui/SettingsPage/types/SettingsPage.types.ts`
  - `src/renderer/features/settings/ui/SettingsPage/types/SettingsProviderSection.types.ts`
  - `src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts`
  - `src/renderer/store/settings/settingsStoreDefaults.ts`
  - `src/renderer/store/settings/useSettingsStore.ts`
  - `src/renderer/store/settings/__test__/useSettingsStore.test.ts`
  - `src/main/secrets/byokSecretsLogFns.ts`
  - `src/main/secrets/registerByokSecretsIpc.ts`
  - `src/main/secrets/__test__/byokSecretsLogFns.test.ts`
  - `docs/architecture/secrets-storage.md`
  - `docs/refactor/structure-guidelines.md`
- 已实现能力：
  - verified providers 区域顶部新增 BYOK Profile 切换下拉；
  - `activeProfileId` 以非敏感引用形式持久化到 settings；
  - 切换 profile 后 key summary/selected key 联动刷新；
  - settings persist 新增敏感字段名守门测试；
  - BYOK 日志元数据新增敏感字段名自动脱敏（`[REDACTED]`）；
  - 架构文档收口到 `docs/architecture/secrets-storage.md`。
- 验证结果（实现当次）：
  - `pnpm lint:structure` ✅
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅

---

## Step 10.2.6 — 异构凭据结构扩展（仅在 10.2.1 ~ 10.2.5 全部完成后启动）
### Overview
当前 BYOK 安全存储已可稳定处理统一结构（`keyId + value + label`），但不同 provider 的凭据形态存在差异（例如 OpenAI 仅 `apiKey`，Tencent 需要 `secretId + secretKey`）。本步骤在不降低安全性的前提下，将存储升级为“统一外壳 + provider 专属 payload”，并保持向后兼容。

### Prerequisite
- 必须先完成并稳定通过：
  - Step 10.2.1
  - Step 10.2.2
  - Step 10.2.3
  - Step 10.2.4
  - Step 10.2.5
- 上述步骤对应的质量门禁需全部为通过状态（含 CI）。

### Goal
- 支持 provider-specific 凭据 payload（不再局限单一 `value: string`）
- 保持密钥数据全程安全存储（safeStorage 加密，不落 settings 明文）
- 保持 IPC 与 renderer 默认 summary-first（除 reveal 操作外不返回明文）
- 完成 v1 -> v2 迁移，旧数据可无损读取与使用

### Target Model（v2）
1. 统一外壳（跨 provider 共用）：
   - `credentialId`
   - `providerId`
   - `label`
   - `createdAt/updatedAt/lastVerifiedAt`
   - `lastUsed`（或 provider 级 `lastUsedCredentialId`）
2. provider 专属 payload（加密后持久化）：
   - OpenAI: `{ apiKey }`
   - Tencent: `{ secretId, secretKey }`
   - Ollama: `{ apiKey?, baseUrl }`
3. 版本化：
   - `schemaVersion: 2`
   - 保留 v1 迁移器

### Implementation Plan
1. 存储层升级（main/secrets）：
   - 新增 v2 schema 与校验；
   - 新增 v1 -> v2 migrate：
     - v1 `value` 自动映射为 provider 默认 payload（如 OpenAI `apiKey`）；
   - 保持日志脱敏与错误码稳定。
2. IPC 合约升级（shared/preload/main）：
   - 增加 typed IPC：
     - `listCredentialSummaries`
     - `upsertCredentialPayload`
     - `revealCredentialField`（按字段 reveal，不一次性放开全部）
   - 旧 IPC 保留兼容层，逐步下线（标注 deprecated）。
3. Provider Adapter 层（renderer/main 共识）：
   - 每个 provider 定义：
     - payload schema
     - validate 输入映射
     - summary/mask 展示规则
   - UI/验证流程统一走 adapter，避免散落条件分支。
4. UI 行为收敛：
   - summary 只展示非敏感字段（如 label、provider 可读标识、mask）；
   - mask 由 adapter 生成（OpenAI 与 Tencent 规则可不同）。
5. 灰度与回滚：
   - v2 写入前先完成只读迁移验证；
   - 保留回退读取逻辑（v1/v2 双读）直到 v2 稳定。

### Testing Plan
1. 存储层测试：
   - v1 -> v2 迁移正确性；
   - 多 provider payload 读写；
   - lastUsed 语义在迁移后保持正确。
2. IPC 测试：
   - summary 不含明文；
   - reveal 仅返回请求字段；
   - 错误映射不泄漏内部细节。
3. Renderer/Hook/UI 测试：
   - OpenAI/Tencent/Ollama 的 adapter 渲染与交互；
   - 无 payload 泄漏到 settings persist；
   - 删除/切换/复制路径回归通过。
4. 安全回归：
   - 日志无敏感明文；
   - 搜索 settings/replay 缓存无 secret 命中。

### Acceptance
- `pnpm lint:structure` 通过
- `pnpm lint` 通过
- `pnpm typecheck` 通过
- `CI=1 pnpm test` 通过
- 手工验证：
  - OpenAI（单 secret）与 Tencent（双字段）都可完成“验证成功即保存 + 重启后可用 + reveal copy”
  - settings.json 仅保留非敏感引用，不含任何 secret 明文

### Implementation Audit（2026-02-22）
- 已落地文件（Step 10.2.6）：
  - `src/shared/secrets/providerCredentialSchema.ts`
  - `src/shared/secrets/types.ts`
  - `src/shared/secrets/ipc.ts`
  - `src/main/secrets/byokSecretsTypes.ts`
  - `src/main/secrets/byokSecretsSchemaFns.ts`
  - `src/main/secrets/byokSecretsValidateFns.ts`
  - `src/main/secrets/byokSecretsStateFns.ts`
  - `src/main/secrets/mainByokSecretsPersistence.ts`
  - `src/main/secrets/mainByokSecretsService.ts`
  - `src/main/secrets/registerByokSecretsIpc.ts`
  - `src/main/secrets/byokSecretsStore.ts`
  - `src/preload/secrets/byokSecretsAPI.ts`
  - `src/renderer/features/settings/hooks/validation/provider/byokSecretsPersistence.ts`
  - `src/renderer/features/settings/hooks/validation/provider/validateRunner.ts`
  - `src/renderer/features/settings/hooks/validation/useProviderValidation.ts`
  - `src/main/secrets/__test__/byokSecretsStore.test.ts`
  - `src/main/secrets/__test__/registerByokSecretsIpc.test.ts`
  - `src/preload/secrets/__test__/byokSecretsAPI.test.ts`
  - `src/renderer/features/settings/hooks/validation/provider/byokSecretsPersistence.test.ts`
  - `src/renderer/features/settings/hooks/validation/provider/validateRunner.test.ts`
- 已实现能力：
  - secrets 持久化模型升级为 `schemaVersion: 2`，支持 `credentialId + payload` 的异构结构；
  - 提供 v1 -> v2 自动迁移：旧 `value` 会按 provider 默认字段映射（如 openai -> `apiKey`）；
  - 新增 typed IPC：`listCredentialSummaries / upsertCredentialPayload / revealCredentialField`；
  - 保留旧 `listKeys/upsertKey/revealOnce` 兼容层，确保现有 UI 行为不中断；
  - renderer 验证成功持久化改为 payload-first，旧 API 自动回退；
  - reveal 路径支持字段级最小暴露（field-level reveal）。
- 验证结果（实现当次）：
  - `pnpm lint:structure` ✅
  - `pnpm lint` ✅
  - `pnpm typecheck` ✅
  - `CI=1 pnpm test` ✅

---

## Quality Gates (Must pass before every commit)
- `pnpm lint:structure`
- `pnpm lint`
- `pnpm typecheck`
- `CI=1 pnpm test`

---

## Final Checklist (Must print after finishing Step 10.2)
- [ ] 验证成功即保存（无保存按钮）
- [ ] Server 模式不展示 key UI
- [ ] BYOK 模式 key UI 位置正确（Model 下 / Last verified 上）
- [ ] 多 key 可选；复制/删除可用；复制使用 revealOnce 且不落 store
- [ ] Profile 切换位于 verified providers 区域顶部并生效
- [ ] settings.json 不含敏感字段（提供 rg/检查结果摘要）
- [ ] 文档 `docs/architecture/secrets-storage.md` 完整且与实现一致
