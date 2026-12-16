# smoke/adapters

该目录用于放置 smoke 页面调用外部依赖时的适配层（mock bridge / facade adapter）。

- 仅放“接口对接”代码，不放页面状态逻辑。
- 允许被 `pages/` 和 `shared/` 复用。
