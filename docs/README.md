# Docs Index

本目录是项目文档统一入口。目标是将文档按领域分类，避免根目录持续堆积。

## 目录导航

- `architecture/`: 架构与边界说明（见 `architecture/README.md`）
- `refactor/`: 重构计划、结构审计与治理规则（见 `refactor/README.md`）
- `product/ui/`: 产品与 UI 方案文档
- `audio/`: 音频链路与重构计划
- `stt/`: STT 抽象、实现与测试用例
- `i18n/`: 本地化规范与落地说明
- `steps/`: 历史阶段性步骤记录（保留原位）

## 推荐阅读路径（Onboarding）

1. `docs/architecture/overview.md`
2. `docs/refactor/structure-guidelines.md`
3. `docs/refactor/audits/renderer-structure-audit.md`
4. `docs/refactor/audits/migration-map.md`
5. `docs/refactor/plans/frontend/frontend-refactor-plan-06.md`
6. `docs/steps/`（按阶段回溯）

## 维护约定

- 文档优先进入分类目录，避免在 `docs/` 根目录新增散落文件。
- 迁移或重命名文档时，必须同步修复仓库内链接与引用。
- 新增文档前先对照 `refactor/docs-structure-guidelines.md` 选择落点。
