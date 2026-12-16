# 生产应用视觉验收规则

## 范围与目标

- 本规则管理 Full Application 及其能力验收场景，不要求整理普通组件 Story。
- 修改验收 Story、Docs、宿主、场景数据或 `.storybook-acceptance` 时，MUST 先读本文件。
- MUST 将此入口作为生产 UI/UX 的视觉验收源；同版本、数据、设置、窗口尺寸下，MUST 与正式程序 renderer 保持一致。
- MUST 明确系统原生窗口、真实硬件及网络服务的验收边界；MUST NOT 声称 Storybook 替代这些验证。

## 生产一致性与隔离

- 每个场景 MUST 通过共享验收宿主运行正式 `AppRoot`、路由树、页面容器及生产主题。
- MUST NOT 复制生产页面 JSX、添加验收专用产品样式，或用展示组件拼装替代正式页面。
- MUST 仅在外部接口边界提供确定性内存数据；MUST 保留生产状态转换、错误映射和恢复操作。
- MUST NOT 通过 DOM/CSS 修改或伪造 UI 状态，让场景看起来已进入目标状态。
- MUST NOT 直接或间接依赖实验视觉、原型或普通 Story 的宿主、装饰器和样式。
- 共用夹具 MUST 放在中立数据模块；MUST NOT 从实验或视频 Story 目录借用依赖。
- 实验 MUST 留在 `src/renderer/experimentalStories/`；未经用户确认，MUST NOT 改变生产视觉。

## 场景与目录管理

- MUST 保留 Full Application 自由浏览入口；能力场景 MUST 共用该生产宿主，MUST NOT 各建一套应用。
- MUST 按“能力 / 页面或操作 / 状态”组织目录；MUST NOT 按日期、作者、方案版本或随意命名堆积入口。
- 每个场景 MUST 有稳定 ID、明确目标状态及验收要点；打开后 MUST 自动进入目标位置，无需真实登录或反复点击。
- MUST 使用一份能力矩阵登记场景、生产入口及覆盖状态，并用于 Docs 和覆盖检查；MUST NOT 维护多份手写场景清单。
- 新增页面或重要视觉状态时 MUST 同步登记覆盖或明确缺口；MUST NOT 用“有 Story”代替“已验收”。
- 生产路由与设置导航分类 MUST 通过入口覆盖门禁；没有场景的入口 MUST 在同一矩阵中登记精确 `entry` 和原因。MUST NOT 用泛泛的能力说明替代入口登记；删除入口或新增场景后 MUST 清除过期入口缺口。
- 门禁从正式路由与设置导航源码读取入口；定义改为动态结构时 MUST 扩展提取器和回归，MUST NOT 静默跳过或另外手写页面清单。此门禁只检查入口登记，MUST NOT 宣称所有交互状态均已覆盖。
- 明暗、主题色、字号和窗口尺寸 MUST 作为共用条件；MUST NOT 为所有组合重复创建场景。
- 场景 MUST 只声明路由、数据和必要的正式准备操作；MUST NOT 持续向单个 Story 添加庞大的条件分支。

## Storybook 使用约束

- Docs MUST 作为能力导航和验收说明，MUST NOT 重画产品界面。
- Docs MUST 在小窗口可滚动读到末尾；专用样式仅允许控制 `#storybook-docs` 的滚动与文字选择，MUST NOT 改生产全局布局。
- Docs 中完整应用预览 MUST 使用独立 iframe，MUST NOT 让多个应用实例共享同一 window 的运行态。
- 工具栏中的主题、字体与字号 MUST 通过生产设置机制生效；MUST NOT 偷换 CSS。
- Controls MUST 仅暴露产品允许的数据或设置；MUST NOT 提供任意样式调整。
- 场景准备与测试 MUST 分离目标展示和恢复操作；测试结束 MUST NOT 意外留下另一种视觉状态。
- 场景切换 MUST 清理桥接、Store、事件及缓存，MUST NOT 污染其他场景或真实用户数据。
- 外部输入与清理 MUST 由 `acceptanceEnvironment` 统一管理；设置 MUST 绑定会话存储并走正式持久化恢复，MUST NOT 继承当前用户偏好。
- 数据桥 MUST 满足 `AcceptanceBridgeContract`；新增原生接口 MUST 在边界策略中声明，MUST NOT 继承未知宿主接口或强转 `PreloadAPI`。
- 场景准备 MUST 使用 `AcceptancePreparation` 有限类型，MUST NOT 在共享工厂按场景 ID 编写分支。
- 场景身份 MUST 固定于生成入口，渲染和准备操作 MUST 读取同一矩阵条目；MUST NOT 允许 URL args 替换身份。
- 确定性日期 MUST 保留时间推进；MUST NOT 冻结生产倒计时、超时与引导依赖的墙钟。
- 宿主安装失败 MUST 交给 Storybook 外层错误界面；MUST NOT 静默空白或伪造生产错误提示。
- 宿主 MUST 从准备阶段持有取消信号；离开画布 MUST 立即回滚，MUST NOT 等待夹具 Promise 才清理；迟到设置恢复 MUST 失效。
- 已适配接口组 MUST 逐方法登记适配或不可用，实现 MUST 满足派生契约；MUST NOT 用 Partial 默许新增方法遗漏。

## 变更与验证

- 增加能力场景前 MUST 同步更新配置、结构门禁及测试；MUST NOT 为扩容解除实验隔离。
- 配置仅允许显式登记的 Full Application、能力场景与 Docs；新入口 MUST 同步扩展门禁，MUST NOT 扫描所有普通 Story。
- 递归门禁 MUST 覆盖 TS、MDX、CSS 与 Preview 配置；共享验收模块 MUST 显式登记，MUST NOT 通过同目录文件绕过依赖或渲染限制。
- 验收框架 MUST NOT 添加画布装饰器、产品视觉属性、未知 JSX 属性展开或 DOM 视觉写入；Docs 仅可使用获准的说明结构。
- 修改共享框架后 MUST 执行 `pnpm check:acceptance`；CI 和发布 MUST 通过相同入口，MUST NOT 忽略失败。
- 框架测试 MUST 放在验收宿主、验收数据或验收脚本的 `__test__` 目录，由 `vitest.acceptance-framework.config.ts` 自动发现；MUST NOT 恢复手写单文件清单。新增测试所属范围变化时 MUST 更新专用配置与边界门禁。
- MUST 遵循子仓 TDD 规则；测试 MUST 串行运行。
- MUST 验证边界门禁、目标状态可达性及相关明暗视觉；涉及共享宿主时 MUST 复验场景切换和清理。
- MUST NOT 仅凭复用组件就宣称视觉一致；共享宿主、主题或布局变化 MUST 用正式 `pnpm dev` 做代表性对照。
- 交付 MUST 说明验收地址、已覆盖能力、验证证据和剩余缺口；MUST NOT 将未实现规则描述为已有代码保障。
