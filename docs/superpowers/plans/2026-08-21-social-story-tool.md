# 独立社交媒体图文工具实现计划

> **面向 AI 代理的工作者：** 按当前会话内联分阶段执行；每个阶段遵循 TDD 红→绿→重构，并在视觉阶段等待用户确认后再进入下一组画面。

**目标：** 在 `tools/social-story` 建立一个独立的 3:4 社交媒体图文制作工具，逐阶段生成预览并最终导出 12 张 2160×2880 PNG。

**架构：** 使用 TypeScript、React SSR 和 HTML/CSS/SVG。`storyData.ts` 是 12 页文案和场景 ID 的唯一事实源；React 文档负责预览；Playwright 负责按固定设计视口串行截图。图文工具与 `tools/promo-video` 并列，不接入官网和正式视频 Registry。

**技术栈：** pnpm、TypeScript、React 19、ReactDOM Server、Playwright、Node test。

---

## 文件结构

- 创建：`tools/social-story/package.json`，独立脚本、测试和依赖。
- 创建：`tools/social-story/tsconfig.json`，Node ESM + JSX 类型检查。
- 创建：`tools/social-story/src/storyData.ts`，保存 12 页逐行确认文案、场景 ID 和导出配置。
- 创建：`tools/social-story/src/storyDocument.tsx`，渲染预览文档和单页画布。
- 创建：`tools/social-story/src/storyScenes.tsx`，按场景 ID 渲染已实现的 CSS/SVG 视觉。
- 创建：`tools/social-story/src/storyStyles.css`，3:4 画布、上下结构、颜色和响应式样式。
- 创建：`tools/social-story/src/buildPreview.tsx`，生成 `out/index.html`。
- 创建：`tools/social-story/src/previewServer.ts`，提供本地预览。
- 创建：`tools/social-story/src/exportSlides.ts`，串行导出并校验 PNG 尺寸。
- 创建：`tools/social-story/tests/storyData.test.ts`，锁定 12 页文案合同。
- 创建：`tools/social-story/tests/storyDocument.test.tsx`，锁定预览 DOM 和第 1 张画布结构。
- 创建：`tools/social-story/tests/exportSlides.test.ts`，锁定 540×720 × 4 的导出合同。
- 创建：`tools/social-story/README.md`，记录预览、导出和阶段进度。

## 阶段 1：数据合同与独立包骨架

### 任务 1：先锁定 12 页确认文案

**文件：**

- 创建：`tools/social-story/package.json`
- 创建：`tools/social-story/tsconfig.json`
- 创建：`tools/social-story/src/storyData.ts`
- 创建：`tools/social-story/tests/storyData.test.ts`

- [x] **步骤 1：写失败测试**

测试从 `STORY_SLIDES` 读取 `{ id, copy }`，并与 12 个固定对象逐行比较；第 1 页必须包含 `最难修的 Bug，`、`不是有人说产品不好。`、`而是，`、`好用与否，无人在意。`，第 12 页必须以 `是让现实被别人看见。` 结束。

- [x] **步骤 2：运行红灯测试**

运行：`pnpm --dir tools/social-story test`

预期：失败，原因是 `src/storyData.ts` 尚不存在，而不是断言或测试语法错误。

- [x] **步骤 3：实现最小数据源**

定义：

```ts
export interface StorySlide {
  readonly id: string;
  readonly sceneId: string;
  readonly copy: readonly string[];
}

export const STORY_SLIDES: readonly StorySlide[] = [
  {
    id: 'opening',
    sceneId: 'success-vs-silence',
    copy: ['最难修的 Bug，', '不是有人说产品不好。', '而是，', '好用与否，无人在意。'],
  },
];
```

实现时将完整 12 页确认稿逐行写入数组；组件不再复制任何文案。

- [x] **步骤 4：运行绿灯测试**

运行：`pnpm --dir tools/social-story test`

预期：文案页数、顺序和逐行内容全部通过。

- [x] **步骤 5：提交阶段 1**

```bash
git add tools/social-story docs/superpowers/plans/2026-08-21-social-story-tool.md
git commit -m "feat(social-story): 建立图文文案数据框架"
```

## 阶段 2：建立预览框架，只实现第 1 张

### 任务 2：渲染 3:4 文档和开场冲突画面

**文件：**

- 创建：`tools/social-story/src/storyDocument.tsx`
- 创建：`tools/social-story/src/storyScenes.tsx`
- 创建：`tools/social-story/src/storyStyles.css`
- 创建：`tools/social-story/src/buildPreview.tsx`
- 创建：`tools/social-story/tests/storyDocument.test.tsx`

- [x] **步骤 1：写失败测试**

测试调用 `renderStoryDocument({ slides: STORY_SLIDES.slice(0, 1) })`，断言结果同时包含：

```text
data-slide-id="opening"
data-scene-id="success-vs-silence"
aspect-ratio: 3 / 4
SUCCESS
0 条反馈
最难修的 Bug，
```

并断言预览只渲染第 1 张，不提前生成尚未验收的第 2—12 张视觉。

- [x] **步骤 2：运行红灯测试**

运行：`pnpm --dir tools/social-story test`

预期：失败，原因是文档渲染入口和开场场景尚不存在。

- [x] **步骤 3：实现最小预览**

实现 `StoryDocument`、`StorySlideCanvas` 和 `renderOpeningScene`：

- 画布固定 `width: 540px`、`aspect-ratio: 3 / 4`，窄屏使用 `width: min(100%, 540px)`；
- 画布内部使用上下结构，上半部分为绿色 `SUCCESS` 窗口，下半部分为空白评论区和 `0 条反馈`；
- 文案从 `StorySlide.copy` 渲染；
- 场景使用 CSS/内联 SVG，不加载远程资源；
- 页面背景和画布采用深色中性颜色，绿色只用于成功状态，橙色保留为后续警告状态；
- `buildPreview.tsx` 只生成第 1 张预览，并在页面外显示“阶段 1 · 第 1 张”。

- [x] **步骤 4：运行绿灯测试并生成预览**

运行：

```bash
pnpm --dir tools/social-story test
pnpm --dir tools/social-story preview:build
```

预期：测试通过，生成 `tools/social-story/out/index.html`，浏览器打开后只看到第 1 张 3:4 画布。

- [x] **步骤 5：提交阶段 2**

```bash
git add tools/social-story
git commit -m "feat(social-story): 搭建开场图文预览框架"
```

- [ ] **步骤 6：用户视觉确认点（等待用户确认）**

启动 `pnpm --dir tools/social-story preview:serve`，把本地预览交给用户确认。用户未确认前，不实现第 2 张及后续视觉。

## 阶段 3：导出合同与第 1 张 PNG

### 任务 3：把已确认的第 1 张导出为发布尺寸

**文件：**

- 创建：`tools/social-story/src/exportSlides.ts`
- 创建：`tools/social-story/tests/exportSlides.test.ts`
- 修改：`tools/social-story/package.json`
- 修改：`tools/social-story/README.md`

- [x] **步骤 1：写失败测试**

断言导出配置为：

```ts
{
  viewportWidth: 540,
  viewportHeight: 720,
  deviceScaleFactor: 4,
  outputWidth: 2160,
  outputHeight: 2880,
}
```

并断言不存在或尺寸错误的 PNG 会抛出明确错误。

- [x] **步骤 2：运行红灯测试**

运行：`pnpm --dir tools/social-story test`

预期：失败，原因是导出分辨率函数和 PNG 检查函数尚不存在。

- [x] **步骤 3：实现最小导出器**

使用 Playwright 启动一个 Chromium，打开 `out/index.html`，等待 `document.fonts.ready`，禁用动画，截取 `[data-slide-id="opening"]`，写入 `out/slides/01-opening.png`，再读取 PNG IHDR 验证 2160×2880。

- [x] **步骤 4：运行绿灯与真实导出**

运行：

```bash
pnpm --dir tools/social-story test
pnpm --dir tools/social-story preview:build
pnpm --dir tools/social-story export
```

预期：`out/slides/01-opening.png` 存在且尺寸为 2160×2880。

- [x] **步骤 5：提交阶段 3**

```bash
git add tools/social-story
git commit -m "feat(social-story): 增加竖版图文导出"
```

## 阶段 4：按视觉确认逐组增加画面

每一组都先新增对应失败测试，再实现视觉，生成预览并等待用户确认；不跨组批量实现。

### 任务 4：第 2—4 张，工程师世界、AI 加持、产品完成

- `engineer-ide`：IDE、代码、日志、错误堆栈和解决箭头。
- `ai-team`：人物、AI、代码、设计、测试窗口形成虚拟团队。
- `build-deploy`：巨大发布按钮、`BUILD SUCCESS`、`DEPLOY SUCCESS`。
- 测试锁定三页场景 ID、页序和主要视觉标记。
- 预览确认后提交：`feat(social-story): 增加工程确定性画面`。

### 任务 5：第 5—8 张，新 Bug、技能树、自嘲工具、内容玄学

- `awareness-error`：`USER AWARENESS: 0` 错误弹窗。
- `content-skill-tree`：工程技能树满级、内容创作 Lv.1。
- `creative-tools`：剪辑、配色、封面、字体工具和人物问号。
- `content-search`：搜索框、无结果和“高级感”问题。
- 预览确认后提交：`feat(social-story): 增加内容学习画面`。

### 任务 6：第 9—12 张，发布、等待、事故定位、结尾

- `publish`：手机发布页和庄重的发布按钮。
- `waiting-refresh`：手指悬停在刷新按钮上。
- `incident-diagnosis`：Wi-Fi、App、服务器勾选和 `期待值 ERROR`。
- `build-share`：`BUILD` 与 `SHARE` 两个按钮。
- 预览确认后提交：`feat(social-story): 完成图文故事画面`。

## 阶段 5：完整导出与交付验证

### 任务 7：导出 12 张发布素材

**文件：**

- 修改：`tools/social-story/src/buildPreview.tsx`
- 修改：`tools/social-story/src/exportSlides.ts`
- 修改：`tools/social-story/README.md`
- 测试：`tools/social-story/tests/storyData.test.ts`
- 测试：`tools/social-story/tests/storyDocument.test.tsx`
- 测试：`tools/social-story/tests/exportSlides.test.ts`

- [ ] 生成完整 12 页预览；
- [ ] 按页面 ID 串行导出 `out/slides/01-opening.png` 至 `out/slides/12-conclusion.png`；
- [ ] 对每张 PNG 验证 2160×2880；
- [ ] 在 360px 预览宽度下检查无横向溢出；
- [ ] 在发布尺寸下检查无文字裁切、重叠或动画残留；
- [ ] 运行 `pnpm --dir tools/social-story test`；
- [ ] 运行 `pnpm --dir tools/social-story typecheck`；
- [ ] 汇总源码路径、预览入口、导出路径和验证结果。

## 执行约束

- 阶段 2 完成后必须停下来让用户看第 1 张；
- 用户未确认当前视觉前，不进入下一组；
- `promo-video` 不加入任何新 Registry、正式剧集或旁白资源；
- `out/` 只保存本地预览和导出物，不提交 PNG；
- 每次视觉确认只讨论画面、比例、层次和可读性，不改已经确认的文案。
