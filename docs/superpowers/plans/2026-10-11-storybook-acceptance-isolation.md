# Storybook 验收与实验隔离

> **恢复点：** 当前工作区内联执行；不提交、不覆盖已有 Full Application 验收 Story 的未提交改动。

**目标：** 让实验 Story 无法进入或污染 Full Application 验收入口，并让 Agent 规则由自动检查兜底。

**架构：** 为 Full Application 增设只加载该入口的 Storybook 配置；实验 Story 使用独立目录和配置。通过结构测试/`lint:structure` 检查验收入口、导入边界及全局预览隔离，并在前端 `AGENTS.md` 明确规则。

**检查点：**

- [x] 先增加边界回归测试并确认失败。
- [x] 接入隔离配置、校验脚本与 Agent 规则。
- [x] 串行运行结构测试、类型检查和验收 Storybook 构建。
- [x] 复核差异，更新父仓 `plan.md` 的验收证据状态。
