# 新手引导与示例数据设计

## 概述

为面试舱桌面端添加新手引导流程和示例面试数据，让新用户第一次打开程序就能看到产品的完全态。

## 背景

- **问题**：新用户首次打开只看到静态动画（InterviewEmptyGuide），不知道产品能做什么
- **目标**：用户第一次打开就能看到完整的会话列表、简历/职位提取、问答卡片
- **约束**：产品有两种使用模式（Server/BYOK），引导流程需覆盖两种路径

## 功能 1: 新手引导流程

### 设计原则

基于产品真实功能设计引导流程。面试舱有两种使用模式：
- **Server 模式**：平台托管 API Key，充值即用，按量计费，无需管理密钥
- **BYOK 模式**：用户自带 API Key（OpenAI/Claude/阿里云/Ollama），免费直连

### 流程步骤

| 步骤 | 内容 | 目标 |
|------|------|------|
| Step 1 | 欢迎页 | 选择使用模式（Server/BYOK） |
| Step 2 | 配置引导 | 根据模式完成必要配置 |
| Step 3 | 音频设备选择 | 配置语音转写输入源 |
| Step 4 | 功能预览 | 了解核心功能，开始第一次面试 |

### 可跳过性

- 每个步骤都有"跳过"按钮（除 Step 1 必须选择模式外）
- 也有"跳过全部"入口，直接完成引导进入主界面
- 跳过不影响示例数据注入（两者独立）

### Step 1: 欢迎页 - 选择使用模式

- 标题：欢迎使用面试舱
- 副标题：你的AI面试助手
- 两个选项卡片：
  - **Server 模式**（推荐新手）：无需管理 API Key，充值即用
  - **BYOK 模式**（高级用户）：使用自己的 API Key，免费直连

### Step 2a: Server 模式配置

用户选择 Server 模式后，需要选择服务：
- **LLM（必需）**：OpenAI GPT-4o / Claude 3.5 Sonnet / 阿里云通义千问
- **STT（必需）**：macOS 内置（免费）/ OpenAI Whisper / 腾讯云 ASR
- **Embedding（可选）**：用于长期记忆和知识库
- **OCR（可选）**：用于截图识别
- 登录账号（或稍后登录）
- 提示需要充值点数

### Step 2b: BYOK 模式配置

用户选择 BYOK 模式后，需要配置 API Key：
- **LLM 提供商（必需）**：
  - OpenAI：输入 API Key（sk-...）
  - Claude：输入 API Key（sk-ant-...）
  - 阿里云：输入 API Key
  - Ollama（本地）：自动检测，无需 Key
- **STT 提供商**：
  - macOS 内置（免费，已就绪）
  - OpenAI Whisper（需 API Key）
  - 腾讯云 ASR（需 API Key）
- 提示：密钥通过系统加密钥匙串安全存储

### Step 3: 音频设备选择

无论哪种模式，都需要选择音频输入设备：
- **MacBook Pro 麦克风**（推荐，适合面对面面试）
- **AirPods Pro**（蓝牙耳机麦克风）
- **BlackHole 2ch**（虚拟音频设备，视频面试用）
- 提示：视频面试用户需要安装 BlackHole 驱动

### Step 4: 功能预览

展示核心功能，让用户了解产品价值：
- **面试上下文**：粘贴简历和职位描述，AI自动提取结构化信息
- **实时语音转写**：三层音频过滤，精准捕获面试官问题
- **AI 回答建议**：摘要→要点→解释→推理，流式输出
- **提词器**：免低头看笔记，自动滚动，保持眼神交流
- **面试回放**：查看所有历史问答记录，复盘提升
- **记忆系统**：短期记忆跟进上下文，长期记忆跨会话检索
- CTA：开始第一次面试

## 功能 2: 示例数据 — 产品完全态

### 设计目标

用户第一次打开程序就能看到产品的完全态：侧边栏有多个会话、上下文面板有简历/职位的AI提取结果和词云、有完整的问答卡片。

### 与新手引导的时序关系

示例数据注入**独立于**新手引导流程：
- **示例数据**在应用启动时注入，不依赖引导是否完成
- **新手引导**在首次使用时展示（只要 `hasCompletedOnboarding` 为 false），不依赖示例数据是否存在
- 两者可以同时存在：用户完成引导后，侧边栏已有示例会话可直接浏览
- 用户跳过引导时，示例数据仍然存在，不会出现"引导跳过但侧边栏空空"的情况

### 注入守卫条件

注入采用**两级守卫**，按优先级依次检查：

1. **localStorage 标记**（快速路径）：如果 `demoData.seeded` 已设置为当前版本号，直接跳过
2. **数据库检查**（慢速路径）：如果 localStorage 无标记，检查数据库中是否存在 ID 以 `demo-` 开头的会话
   - 有 `demo-` 前缀会话 → 说明示例数据已存在，设置标记并跳过
   - 无 `demo-` 前缀会话 → 执行注入（无论是否有用户自己创建的真实会话）

这样设计的原因：localStorage 检查是 O(1) 的，避免每次启动都查询数据库。检查 `demo-` 前缀而非"任何会话"，确保用户的真实会话不会阻止示例数据注入。

### 可维护性设计

每个示例会话是独立的数据文件，便于后续增删改：

```
src/renderer/features/demoData/
├── index.ts                    # 入口：导出 seedDemoData() 函数
├── types.ts                    # 类型定义：DemoSession, DemoCard
├── seed.ts                     # 注入逻辑：检查数据库 → 插入数据 → 设置标记
├── sessions/
│   ├── index.ts                # 会话列表汇总
│   ├── bytedance-fe.ts         # 某节跳动前端
│   ├── tencent-senior-fe.ts    # 腾讯高级前端
│   ├── alibaba-fullstack.ts    # 阿里全栈
│   ├── meituan-backend.ts      # 美团后端
│   └── xiaohongshu-pm.ts       # 某红薯产品
└── constants.ts                # 标记位 key、版本号
```

### 数据结构

每个会话文件导出一个 `DemoSession` 对象：

```typescript
type DemoSession = {
  session: InterviewSessionCreateInput;  // 对应 SQLite schema
  cards: DemoCard[];                      // 该会话的问答卡片
};

type DemoCard = Omit<InterviewCard, 'interviewId' | 'createdAt'> & {
  createdAtOffsetMs: number;  // 相对于 session.startedAt 的偏移
};
```

`session.metadata` 中包含完整的 `InterviewContext`（简历 + 职位描述 + AI提取结果）。

### 5个示例会话

| 会话 | 简历 | 职位 | 卡片数 | 标签 |
|------|------|------|--------|------|
| 某节跳动 - 前端工程师 | 张伟，3年前端，React/Vue/TS | 3-5年，25-40K，React/性能优化/微前端 | 5 | 前端、社招、一面 |
| 腾讯 - 高级前端 | 李娜，5年前端，React/小程序/Flutter | 5-7年，35-55K，跨端/工程化/架构 | 3 | 前端、社招、二面 |
| 阿里巴巴 - 全栈开发 | 王磊，4年全栈，Node.js/React/MySQL | 3-5年，30-50K，全栈/Node/云原生 | 4 | 全栈、社招、一面 |
| 美团 - 后端工程师 | 赵芳，2年后端，Java/Spring/Redis | 1-3年，20-35K，Java/微服务/分布式 | 6 | 后端、社招、一面 |
| 某红薯 - 产品经理 | 陈静，2年产品，B端SaaS/用户增长 | 2-4年，25-40K，社区/内容/增长 | 4 | 产品、社招、一面 |

### 示例数据内容规格

每个会话包含完整的示例内容，**手写**在 `.ts` 文件中（非模板生成）：

**简历数据**（每个会话）：
- `rawText`：200-400字的简历原文
- `extractedInfo`：包含 name/currentPosition/yearsOfExperience/coreSkills/education/workExperience/projectExperience 等字段，值为真实合理的结构化数据
- `generatedTitle`：一句话标题（如"张伟 - 3年前端工程师"）
- `compactSummary`：50字以内的一句话摘要

**职位数据**（每个会话）：
- `rawText`：150-300字的职位描述原文
- `extractedInfo`：包含 position/company/department/experienceRequirement/salaryRange/requiredSkills/mainResponsibilities 等字段
- `generatedTitle`：一句话标题
- `compactSummary`：50字以内的一句话摘要

**问答卡片**（每个会话 3-6 张）：
- `questionText`：50-100字的面试问题
- `summary`：30-60字的回答摘要
- `keyPoints`：3-5个要点，每个15-30字
- `explanation`：150-300字的详细解释
- `reasoning`：50-100字的答题思路
- `provider`/`model`：模拟的 AI 提供商信息
- `finalTokenUsage`/`performance`：模拟的 Token 用量和性能数据

### 注入逻辑

**存储位置**：标记位存储在 `localStorage`，key 为 `demoData.seeded`，value 为版本号字符串。

**守卫条件**：检查数据库中是否存在 ID 以 `demo-` 开头的会话（即示例会话）。如果已有示例会话，跳过注入。

**调用时机**：在 `MainScreen.container.tsx` 的 `useEffect` 中调用 `seedDemoData()`，仅在组件首次挂载时执行一次。此时 replay store facade 已可用。

```typescript
// seed.ts
export async function seedDemoData(store: InterviewReplayStore) {
  // 1. 检查是否已注入（localStorage 快速路径）
  const seeded = localStorage.getItem('demoData.seeded');
  if (seeded === String(DEMO_DATA_VERSION)) return;

  // 2. 检查数据库中是否已有示例会话（ID 前缀 demo-）
  const existing = await store.listSessions({ limit: 100, order: 'desc' });
  const hasDemoSessions = existing.some(s => s.id.startsWith('demo-'));
  if (hasDemoSessions) {
    localStorage.setItem('demoData.seeded', String(DEMO_DATA_VERSION));
    return;
  }

  // 3. 插入示例数据（使用 upsert API）
  for (const demo of DEMO_SESSIONS) {
    await store.upsertSession(demo.session);
    for (const card of demo.cards) {
      await store.upsertCard({
        ...card,
        interviewId: demo.session.id,
        createdAt: demo.session.startedAt + card.createdAtOffsetMs,
      });
    }
  }

  // 4. 设置标记
  localStorage.setItem('demoData.seeded', String(DEMO_DATA_VERSION));
}
```

### 清理示例数据

- 设置页面添加"重置示例数据"按钮（仅在有示例数据时显示）
- 点击后执行：
  1. 删除所有 ID 以 `demo-` 开头的会话及其关联卡片
  2. 清除 localStorage 中的 `demoData.seeded` 标记
  3. 重新调用 `seedDemoData()` 注入最新的示例数据
     - 守卫条件检查 `demo-` 前缀会话 → 已被删除 → 通过 → 执行注入
- 不需要重启应用，立即生效
- 用户自己创建的真实会话不受影响（ID 不以 `demo-` 开头）

### 维护指南

- **添加新会话**：在 `sessions/` 下新建文件，导出 `DemoSession`，在 `sessions/index.ts` 中注册
- **修改现有会话**：直接编辑对应的会话文件
- **删除示例数据**：用户可在设置中手动删除，或通过 `clearDemoData()` 函数
- **版本管理**：`constants.ts` 中的 `DEMO_DATA_VERSION` 用于后续数据迁移

## 功能 3: 空状态页面优化

### 当前状态

- `InterviewEmptyGuide` 组件：静态动画 + "开启一次高质量面试"
- 在 `MainScreen.view.tsx` 中，当 `hasSelectedSession` 为 false 时渲染

### 优化方案

**直接修改 `InterviewEmptyGuide` 组件**（不是新建组件），添加行动引导：

- 标题：开始你的第一次面试
- 副标题：创建会话，粘贴简历和职位描述，开始语音转写
- CTA：新建面试会话
- 快捷键提示：⌘+N
- 链接：查看使用文档 / 设置

### 可见条件

`InterviewEmptyGuide` 的渲染条件不变（`!hasSelectedSession`），但实际可见场景为：
- 新用户完成引导后，没有手动创建会话时
- 用户删除所有会话后
- 由于示例数据在启动时注入，正常情况下用户会看到示例会话列表，不会看到空状态

此功能较轻量，合并到新手引导的实现任务中，不单独拆分任务。
