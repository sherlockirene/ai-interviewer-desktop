# 桌面端架构

[返回面试舱首页](../README.md)

## 项目结构

- `src/main`
  Electron 主进程与系统级能力入口。
  **稳定层：大多数功能开发不发生在这里。**

- `src/preload`
  Renderer 与系统能力之间的安全边界。
  **安全敏感层：只做桥接，不承载业务逻辑。**

- `src/renderer`
  应用的主要工作区：UI、应用层编排、状态流转。
  **如果你要改功能，这里是第一站。**

- `src/lib` / `src/shared`
  与 Electron / UI 解耦的可复用逻辑与类型。
  **可测试、可复用、适合长期维护。**

## 技术概览

Electron · React · TypeScript · Vite
Vitest · Storybook · Tailwind CSS · Pino
