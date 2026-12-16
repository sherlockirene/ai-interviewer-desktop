# 首支宣传片文案优化实现计划

> **面向 AI 代理的工作者：** 当前会话内联执行；严格 TDD，所有验证命令串行运行。

**目标：** 将已确认的片头、窗口标题、分段字幕和片尾文案接入 S01E01 Journey。

**架构：** 新建纯数据文案模块作为单一事实来源，视频组合只负责渲染；用帧级合同锁定字幕顺序与边界。

**技术栈：** TypeScript、React、Remotion、Node test、pnpm。

---

- [x] 新建 `journeyCopy.ts` 与 `journeyCopy.test.ts`，先用失败测试锁定品牌文案及 18 段字幕。
- [x] 让 `index.tsx` 消费文案模块，并为 `BrandOpen` 增加可选类型说明文案。
- [x] 串行运行完整测试、TypeScript 和格式检查，提交后后台启动完整渲染。
