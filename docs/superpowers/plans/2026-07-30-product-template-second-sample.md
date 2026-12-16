# 通用产品模板与第二支样片实现计划

> **执行方式：** 当前 worktree 内联串行执行；严格 TDD，小步提交，禁止渲染与视觉检查。

**目标：** 完成 Milestone 3，并注册可编译的复习计划功能样片。

## 任务 1：抽取通用 Cue 引擎

- [x] 先写模板边界与 cursor/camera/scroll 纯函数失败合同。
- [x] 创建 `src/templates/product-journey/direction/`，迁移通用类型与算法。
- [x] 将 Journey 专属配置拆到 `src/productions/s01e01-journey/direction/`，原出口保持兼容。
- [x] 串行运行 Journey 合同与 TypeScript，提交。

## 任务 2：抽取通用 ProductStage

- [x] 先写源代码边界合同，要求舞台只依赖注入的 cue resolver。
- [x] 创建 `src/templates/product-journey/ProductStage.tsx` 与 DOM 测量辅助模块。
- [x] 将 `JourneyStage.tsx` 收敛为配置薄壳，黄金基线保持不变。
- [x] 串行运行舞台、Journey 合同与 TypeScript，提交。

## 任务 3：扩展 Feature Demo Recipe

- [x] 先写 Recipe/IR 失败合同，覆盖 `feature-demo`、caption、camera、scroll。
- [x] 最小扩展 Zod、Timeline IR 与编译器，不改变现有 Journey 编译结果。
- [x] 串行运行编译器与 Registry 合同，提交。

## 任务 4：生成第二支样片

- [x] 先写 Production 失败合同，锁定选题、四段叙事、Composition ID、时长和输出文件。
- [x] 增加 Review Plan Video Story 稳定锚点、`feature-demo` 模板与 Recipe/方向配置。
- [x] 注册 `product/review-plan-overview-v1`，让 Root 与 CLI 自动发现。
- [x] 验证 `list`、`validate` 与 render argv；不执行 render，提交。

## 任务 5：总验收

- [x] 串行运行根 Video Story 测试与 TypeScript。
- [x] 串行运行 promo 全部合同、TypeScript、Biome 与 diff check。
- [x] 更新 README 的模板和第二样片命令，提交收尾。
