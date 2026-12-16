# Docs Structure Guidelines

本文档定义 `docs/` 落盘规则，目标是保证分类稳定、命名统一、可持续维护。

## 命名规则

- 文件名使用 `kebab-case`。
- 计划类文档放入 `docs/refactor/plans/`。
- 审计类文档放入 `docs/refactor/audits/`。
- 架构类文档放入 `docs/architecture/`。
- 产品/UI 方案放入 `docs/product/ui/`。

## 版本与归档策略

- 同主题多版本（如 `frontend-refactor-plan-XX.md`）统一放入
  `docs/refactor/plans/frontend/`，并通过目录索引汇总。
- 过期、重复、仅历史追溯价值的文档迁入：
  `docs/_archive/YYYY-MM/`。
- 归档仅移动，不改原文语义。

## 根目录约束

- `docs/` 根目录仅保留入口文档（`README.md`）与分类目录。
- 禁止在根目录新增随手文档。
- 新文档必须先选择分类目录，再落盘。

## 迁移要求

- 文档移动/重命名后，必须同步修复全仓链接引用。
- 不允许通过新增“临时跳转文档”掩盖分类问题。
