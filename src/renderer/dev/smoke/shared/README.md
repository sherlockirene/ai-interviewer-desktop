# smoke/shared

该目录用于放置 smoke 模块内部复用的纯函数、类型和小型 UI 辅助。

- 不直接访问外部 IO。
- 仅服务 `dev/smoke` 范围，不向业务主链路扩散。
