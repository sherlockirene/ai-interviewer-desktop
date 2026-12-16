# 2026-04-10 AI Compatibility Whitelist

## 目标

为 AI 主链路建立“可保留兼容项”白名单，避免无边界兼容分支持续扩散。
白名单之外的兼容逻辑应优先清理。

## 白名单范围（当前允许保留）

1. `src/preload/ai/request/aiTaskModelResolver.ts`
- 兼容点: `readProviderSource` 在 `providerSourceByDomain.ai` 缺失时回退读取 `aiProviderSource`.
- 保留原因: 当前 settings/auth/preload 仍存在 `aiProviderSource` 镜像读写路径，直接删除会导致旧快照和部分运行态配置失配。
- 下线条件:
  - settings 持久化不再输出 `aiProviderSource` 镜像字段；
  - preload 选择链路不再读取 `aiProviderSource`;
  - 对应回归测试从“domain 优先于 legacy”改为“仅 domain 生效”。

2. `src/preload/ai/request/aiGenerateAnswerSelection.ts`
- 兼容点: provider source 解析优先 domain，但仍合并 `snapshot.aiProviderSource`.
- 保留原因: 与 `aiTaskModelResolver` 同一来源，属于当前 provider source 迁移的过渡保护。
- 下线条件:
  - `resolveGenerateAnswerSelection` 仅接受 domain source；
  - 所有 provider selection 相关测试移除 `aiProviderSource` 输入夹具。

## 不在白名单（应继续清理）

1. 仅注释层面的 `legacy/migration/backward compatibility` 叙述。
2. 仅为迁移期保留、但对运行结果无影响的 no-op API 壳层。
3. 可由 orchestrator/usecase 主链路直接替代的分支。

## 执行约束

1. 每次清理必须附带 `pnpm test --run` 证据（红->绿）。
2. 任何新增兼容点都必须先更新本白名单并注明下线条件，否则视为不允许引入。
