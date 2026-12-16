import type { DemoSession } from '../types';

const SESSION_ID = 'demo-bytedance-fe-001';

/**
 * Demo session: 某节跳动 - 前端工程师 (一面)
 * Candidate: 张伟, 3-year front-end, React/Vue/TS
 */
export const bytedanceFe = {
  session: {
    id: SESSION_ID,
    title: '[示例数据] 某节跳动 - 前端工程师',
    description: '一面面试回放，涵盖 React 原理、性能优化和微前端架构',
    interviewer: '某节跳动前端一面面试官',
    startedAt: Date.now() - 1 * 24 * 3600 * 1000,
    endedAt: Date.now() - 1 * 24 * 3600 * 1000 + 45 * 60 * 1000,
    tags: ['前端', '社招', '一面', '完整示例', '双模式'],
    metadata: {
      interviewContext: {
        resume: {
          rawText:
            '张伟\n' +
            '男 | 26岁 | 北京 | 138-0000-0001 | zhangwei@example.com\n\n' +
            '教育背景\n' +
            '武汉大学 | 本科 | 计算机科学与技术 | 2017.09 - 2021.06\n\n' +
            '工作经历\n' +
            '某中型互联网公司 | 前端开发工程师 | 2022.07 - 至今\n' +
            '- 负责抖音 Web 端首页重构，主导微前端架构迁移（qiankun → Module Federation）\n' +
            '- 优化首屏加载性能，从 3.2s 降至 1.1s（代码分割+懒加载+Brotli压缩）\n' +
            '- 参与 Monorepo 改造，构建效率提升 40%\n\n' +
            '某创业公司 | 前端开发 | 2021.06 - 2022.06\n' +
            '- 负责电商平台 H5 活动页面开发，日均 PV 超 50 万\n' +
            '- 搭建前端监控体系，接入 Sentry 错误追踪和性能监控\n\n' +
            '项目经历\n' +
            '抖音 Web 微前端改造 | 技术负责人 | 2023.01 - 2023.06\n' +
            '  将 qiankun 迁移至 Module Federation，支持独立部署和按需加载\n' +
            '  技术栈：Webpack 5, TypeScript, React\n\n' +
            '技能：React, Vue.js, TypeScript, Webpack, Vite, Node.js\n' +
            '求职意向：前端开发工程师 | 25-35K',
          extractedInfo: {
            name: '张伟',
            currentPosition: '前端开发工程师',
            yearsOfExperience: '3',
            coreSkills: ['React', 'Vue.js', 'TypeScript', 'Webpack', 'Vite', 'Node.js'],
            gender: '男',
            age: '26',
            location: '北京',
            education: [
              { school: '武汉大学', degree: '本科', major: '计算机科学与技术', duration: '2017.09 - 2021.06' },
            ],
            highestDegree: '本科',
            workExperience: [
              {
                company: '某中型互联网公司',
                position: '前端开发工程师',
                duration: '2022.07 - 至今',
                description: '负责抖音 Web 端核心功能开发，主导微前端架构迁移',
              },
              {
                company: '某创业公司',
                position: '前端开发',
                duration: '2021.06 - 2022.06',
                description: '负责电商平台 H5 活动页面开发，搭建前端监控体系',
              },
            ],
            currentCompany: '某中型互联网公司',
            responsibilities: [
              '负责抖音 Web 端首页重构',
              '主导微前端架构迁移（qiankun → Module Federation）',
              '参与 Monorepo 改造，构建效率提升 40%',
            ],
            achievements: [
              '首屏加载时间从 3.2s 降至 1.1s',
              'Monorepo 改造构建效率提升 40%',
              '电商平台 H5 日均 PV 超 50 万',
            ],
            projectExperience: [
              {
                name: '抖音 Web 微前端改造',
                role: '技术负责人',
                duration: '2023.01 - 2023.06',
                description: '将 qiankun 迁移至 Module Federation，支持独立部署和按需加载',
                technologies: ['Webpack 5', 'TypeScript', 'React'],
              },
            ],
            targetPosition: '前端开发工程师',
            expectedSalary: '25-35K',
            strengths: ['性能优化', '工程化实践', '微前端架构'],
          },
          generatedTitle: '张伟 - 3年前端工程师',
          compactSummary: '3年前端，React/Vue/TS，擅长性能优化',
        },
        jobDescription: {
          rawText:
            '某节跳动前端团队招聘前端开发工程师\n' +
            '工作地点：北京/上海\n' +
            '薪资：25-40K，15薪，六险一金\n\n' +
            '岗位职责：\n' +
            '- 负责 ToB 产品的前端架构设计与开发\n' +
            '- 主导前端工程化体系建设，制定编码规范和最佳实践\n' +
            '- 参与技术选型和方案评审，推动团队技术升级\n' +
            '- 指导初级工程师，参与代码审查\n\n' +
            '任职要求：\n' +
            '- 3-5年前端开发经验，本科及以上学历\n' +
            '- 精通 React 生态，熟悉 TypeScript\n' +
            '- 具备性能优化经验，了解微前端架构\n' +
            '- 有大型项目开发经验优先\n\n' +
            '加分项：\n' +
            '- 有开源项目经验\n' +
            '- SSR 实践或 Node.js 后端开发经验\n' +
            '- 有跨端开发经验（React Native/Flutter）',
          extractedInfo: {
            position: '前端开发工程师',
            company: '某节跳动',
            department: '前端团队',
            location: '北京/上海',
            salaryRange: '25-40K',
            salaryStructure: '15薪',
            experienceRequirement: '3-5年',
            degreeRequirement: '本科及以上',
            requiredSkills: ['React', 'TypeScript', '性能优化', '微前端'],
            mainResponsibilities: [
              '负责 ToB 产品的前端架构设计与开发',
              '主导前端工程化体系建设，制定编码规范和最佳实践',
              '参与技术选型和方案评审，推动团队技术升级',
              '指导初级工程师，参与代码审查',
            ],
            hardRequirements: [
              '3-5年前端开发经验',
              '精通 React 生态，熟悉 TypeScript',
              '具备性能优化经验',
            ],
            softRequirements: [
              '了解微前端架构',
              '有大型项目开发经验',
            ],
            techStack: ['React', 'TypeScript', '微前端', 'Webpack'],
            benefits: ['六险一金', '15薪', '弹性工作', '免费三餐'],
            niceToHave: ['开源项目经验', 'SSR 实践', 'Node.js', '跨端开发'],
          },
          generatedTitle: '某节跳动 - 前端工程师 25-40K',
          compactSummary: '3-5年经验，React/TS，ToB前端，25-40K·15薪',
        },
        compactSummary: '张伟（3年前端）面试某节跳动前端工程师（25-40K），React/TS方向',
      },
    },
  },
  cards: [
    {
      cardId: `${SESSION_ID}-card-1`,
      questionText:
        '请介绍一下 React 中的 Fiber 架构，它解决了什么问题？与之前的 Reconciliation 有什么区别？',
      summary: 'Fiber 是 React 16 引入的协调架构，将渲染拆分为可中断的单元',
      keyPoints: [
        'Fiber 是可中断的链表结构',
        '将渲染任务拆分为小单元，避免阻塞主线程',
        '支持优先级调度，高优先任务可插队',
        '通过 requestIdleCallback 实现时间切片',
      ],
      explanation:
        'React Fiber 是 React 16 引入的全新协调（Reconciliation）引擎。\n\n' +
        '**Stack Reconciler vs Fiber Reconciler 对比：**\n\n' +
        '在 Fiber 之前，React 使用递归方式遍历虚拟 DOM 树（Stack Reconciler），这个过程是同步的，无法中断。' +
        '当组件树很大时，递归遍历会长时间占用主线程，导致页面卡顿。Fiber Reconciler 将渲染工作拆分为一个个小的单元，' +
        '每个单元执行完后可以暂停，让浏览器处理高优先级任务（如用户输入、动画），然后再回来继续处理。\n\n' +
        '一个简化的 FiberNode 数据结构如下：\n\n' +
        '```ts\n' +
        'interface FiberNode {\n' +
        '  tag: WorkTag;          // 节点类型（FunctionComponent、ClassComponent、HostComponent 等）\n' +
        '  type: any;             // 对应的元素类型（组件函数、类、DOM 标签名）\n' +
        '  key: null | string;    // React 元素的 key\n' +
        '  stateNode: any;        // DOM 节点或组件实例的引用\n' +
        '  pendingProps: any;     // 新传入的 props\n' +
        '  memoizedProps: any;    // 上一次渲染的 props\n' +
        '  memoizedState: any;    // 上一次渲染的 state\n' +
        '  // --- 链表指针 ---\n' +
        '  child: FiberNode | null;    // 第一个子节点\n' +
        '  sibling: FiberNode | null;  // 下一个兄弟节点\n' +
        '  return: FiberNode | null;   // 父节点\n' +
        '  // --- 调度相关 ---\n' +
        '  lanes: Lanes;               // 优先级车道\n' +
        '  childLanes: Lanes;          // 子树中的待处理优先级\n' +
        '}\n' +
        '```\n\n' +
        '**核心设计要点：**\n\n' +
        '- **链表结构**：通过 child、sibling、return 三个指针将树转化为链表，便于遍历和中断恢复\n' +
        '- **时间切片（Time Slicing）**：将渲染任务拆分为小单元，利用 requestIdleCallback（现代实现使用 MessageChannel）让出主线程\n' +
        '- **优先级调度（Priority Scheduling）**：通过 Lanes 模型（早期使用 expirationTime）判断任务紧急程度，高优先级任务可插队执行\n' +
        '- **双缓冲（Double Buffering）**：维护 current 树和 workInProgress 树，渲染完成后一次性切换，避免中间状态',
      reasoning:
        '从数据结构和调度两个维度回答。先对比 **Stack Reconciler** 和 **Fiber Reconciler** 的本质区别，' +
        '再展示 FiberNode 的核心字段（链表指针 + 调度信息），最后总结 **时间切片**、**优先级调度**、**双缓冲** 三大设计要点',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 1200, output: 520 },
      performance: {
        totalDurationMs: 3200,
        streamDeltaCount: 38,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 60_000,
    },
    {
      cardId: `${SESSION_ID}-card-2`,
      questionText:
        '你在之前的项目中提到将首屏加载时间从 3.2s 优化到 1.1s，能详细说一下你做了哪些优化措施吗？',
      summary: '通过代码分割、资源压缩、CDN 加速和懒加载等手段实现首屏性能优化',
      keyPoints: [
        '路由级别代码分割，减少首屏 JS 体积',
        '图片懒加载 + WebP 格式转换',
        '开启 Gzip/Brotli 压缩',
        '关键 CSS 内联 + 非关键资源异步加载',
      ],
      explanation:
        '首先通过 **Webpack Bundle Analyzer** 分析打包产物，发现首屏加载了大量不必要的第三方库。\n\n' +
        '**优化前后对比：**\n\n' +
        '| 指标 | 优化前 | 优化后 | 提升幅度 |\n' +
        '|------|--------|--------|----------|\n' +
        '| JS Bundle 体积 | 1.8 MB | 420 KB | -76.7% |\n' +
        '| 图片资源体积 | 2.4 MB | 960 KB | -60% |\n' +
        '| 首屏加载时间 (FCP) | 3.2s | 1.1s | -65.6% |\n' +
        '| Lighthouse 性能分 | 42 分 | 91 分 | +116.7% |\n' +
        '| TTI (可交互时间) | 4.8s | 1.6s | -66.7% |\n\n' +
        '实施了路由级别的 **代码分割**（React.lazy + Suspense），将首屏 JS 从 1.8MB 降至 420KB：\n\n' +
        '```ts\n' +
        '// 路由级别代码分割\n' +
        'const Home = React.lazy(() => import(/* webpackChunkName: "home" */ \'./pages/Home\'));\n' +
        'const Dashboard = React.lazy(() => import(/* webpackChunkName: "dashboard" */ \'./pages/Dashboard\'));\n' +
        'const UserManagement = React.lazy(() => import(/* webpackChunkName: "user" */ \'./pages/UserManagement\'));\n\n' +
        'function App() {\n' +
        '  return (\n' +
        '    <Suspense fallback={<Skeleton />}>{\n' +
        '      <Routes>\n' +
        '        <Route path="/" element={<Home />} />\n' +
        '        <Route path="/dashboard" element={<Dashboard />} />\n' +
        '        <Route path="/users" element={<UserManagement />} />\n' +
        '      </Routes>\n' +
        '    }</Suspense>\n' +
        '  );\n' +
        '}\n' +
        '```\n\n' +
        '对图片资源做了 **懒加载** 处理，并使用 Sharp 自动转换为 **WebP** 格式，体积减少约 60%。' +
        '配置了 **Brotli** 静态压缩（压缩率比 Gzip 高 15-20%），同时将 **关键 CSS 内联** 到 HTML 中，减少渲染阻塞。' +
        '最后接入了公司内部 CDN，静态资源缓存策略从 no-cache 改为 **immutable 长缓存**（文件名带 content hash）。',
      reasoning:
        '结合实际项目经验，先用**数据对比表**展示优化效果（量化结果最有说服力），再按 **代码分割**→**图片优化**→**资源压缩**→**CDN 缓存** 的顺序逐层展开。' +
        '重点展示了 React.lazy + Suspense 的实际代码实现，让回答更有深度和可信度',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 1100, output: 650 },
      performance: {
        totalDurationMs: 3800,
        streamDeltaCount: 45,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 180_000,
    },
    {
      cardId: `${SESSION_ID}-card-3`,
      questionText:
        '什么是微前端架构？你们在实际项目中是如何落地微前端方案的？过程中遇到过哪些具体的技术挑战和对应的解决方案？',
      summary: '微前端将大型应用拆分为独立子应用，通过基座应用统一管理和调度',
      keyPoints: [
        '微前端是多个独立团队协作的前端架构方案',
        '使用 qiankun 作为微前端框架',
        '子应用独立开发部署，基座应用统一调度',
        '解决样式隔离和通信问题',
      ],
      explanation:
        '**微前端** 是一种将大型前端应用拆分为多个可独立开发、独立部署的小型应用的架构方案。' +
        '其核心价值在于：**技术栈无关**、**独立部署**、**团队自治**。\n\n' +
        '在我们项目中，使用 **qiankun** 作为微前端框架，将后台管理系统拆分为用户管理、订单管理、数据看板等子应用。' +
        '每个子应用由不同团队负责，独立仓库、独立 CI/CD。基座应用注册子应用的方式如下：\n\n' +
        '```ts\n' +
        'import { registerMicroApps, start } from \'qiankun\';\n\n' +
        'registerMicroApps([\n' +
        '  {\n' +
        '    name: \'user-management\',\n' +
        '    entry: \'//user.example.com\',\n' +
        '    container: \'#sub-app-container\',\n' +
        '    activeRule: \'/users\',\n' +
        '    props: { store, eventBus },  // 向子应用传递共享状态\n' +
        '  },\n' +
        '  {\n' +
        '    name: \'order-management\',\n' +
        '    entry: \'//order.example.com\',\n' +
        '    container: \'#sub-app-container\',\n' +
        '    activeRule: \'/orders\',\n' +
        '    props: { store, eventBus },\n' +
        '  },\n' +
        '  {\n' +
        '    name: \'data-dashboard\',\n' +
        '    entry: \'//dashboard.example.com\',\n' +
        '    container: \'#sub-app-container\',\n' +
        '    activeRule: \'/dashboard\',\n' +
        '    props: { store, eventBus },\n' +
        '  },\n' +
        '], {\n' +
        '  beforeLoad: (app) => console.log(\'[基座] 加载子应用:\', app.name),\n' +
        '  beforeMount: (app) => console.log(\'[基座] 挂载子应用:\', app.name),\n' +
        '  afterUnmount: (app) => console.log(\'[基座] 卸载子应用:\', app.name),\n' +
        '});\n\n' +
        'start({ prefetch: \'all\', sandbox: { strictStyleIsolation: true } });\n' +
        '```\n\n' +
        '**qiankun vs Module Federation 对比：**\n\n' +
        '| 维度 | qiankun | Module Federation |\n' +
        '|------|---------|------------------|\n' +
        '| 原理 | 基于 HTML Entry + Sandbox 隔离 | Webpack 5 原生模块共享机制 |\n' +
        '| 运行时隔离 | JS Sandbox（快照/Proxy）+ Shadow DOM | 无原生隔离，需自行处理 |\n' +
        '| 共享依赖 | externals + cdn 或运行时加载 | Webpack 自动协商版本，按需共享 |\n' +
        '| 技术栈无关 | 强，任意框架均可接入 | 弱，必须使用 Webpack 5 构建 |\n' +
        '| 独立部署 | 完全独立 | 需要约定 remoteEntry 地址 |\n' +
        '| 适用场景 | 跨团队、跨技术栈的大型平台 | 同技术栈、需要深度共享依赖 |\n\n' +
        '遇到的主要问题及解决方案：\n\n' +
        '- **样式隔离**：使用了 **Shadow DOM** + **CSS Modules** 双重隔离，防止子应用样式污染基座\n' +
        '- **子应用间通信**：使用了 **自定义事件（CustomEvent）** + **全局状态管理** 方案，避免直接依赖\n' +
        '- **公共依赖处理**：将 React、ReactDOM 等大依赖通过 **externals** 提升到基座应用加载，减少重复加载',
      reasoning:
        '先给出**微前端**的定义和核心价值，再用 qiankun 的 registerMicroApps 代码示例展示实际注册方式。' +
        '重点对比 **qiankun** 和 **Module Federation** 的技术差异（原理、隔离、共享依赖等维度），' +
        '最后坦诚分享样式隔离、通信、公共依赖三大问题及解决方案',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 980, output: 580 },
      performance: {
        totalDurationMs: 3500,
        streamDeltaCount: 42,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 300_000,
    },
    {
      cardId: `${SESSION_ID}-card-4`,
      questionText:
        'Vue 和 React 在响应式机制上有什么本质区别？你在实际项目中更倾向于使用哪个框架？请说明理由。',
      summary: 'Vue 基于 Proxy 的自动追踪 vs React 基于 setState 的显式更新',
      keyPoints: [
        'Vue 使用 Proxy 自动追踪依赖，精确更新',
        'React 需要 setState 触发重新渲染',
        'Vue 的响应式是细粒度的，React 是组件粒度',
        '选择取决于项目规模和团队习惯',
      ],
      explanation:
        '**Vue** 和 **React** 在响应式机制上有本质区别。\n\n' +
        '| 维度 | Vue 3 | React |\n' +
        '|------|-------|-------|\n' +
        '| 响应式原理 | **Proxy** 自动追踪依赖，数据变化精确通知 | **setState** 显式触发，组件粒度重新渲染 |\n' +
        '| 更新粒度 | **细粒度**：精确到属性级别 | **粗粒度**：整个组件重新执行 |\n' +
        '| 模板编译 | 模板编译时标记静态节点，diff 跳过 | Virtual DOM 全量 diff（fiber 可中断） |\n' +
        '| 状态管理 | 响应式内置（ref/reactive），开箱即用 | 需要第三方库（Redux/Zustand/Jotai） |\n' +
        '| 学习曲线 | 模板语法 + Options/Composition API | JSX + Hooks，函数式思维要求高 |\n' +
        '| 生态成熟度 | 国内生态活跃，国际略逊 | 全球生态最成熟，社区资源最丰富 |\n\n' +
        '两者在代码风格上的差异：\n\n' +
        '```ts\n' +
        '// Vue 3 — 响应式自动追踪，修改数据视图自动更新\n' +
        'import { reactive } from \'vue\';\n' +
        'const state = reactive({ count: 0, name: \'Alice\' });\n' +
        'state.count++;  // 视图自动更新，无需手动触发\n\n' +
        '// React — 显式 setState，调用后组件重新渲染\n' +
        'import { useState } from \'react\';\n' +
        'const [count, setCount] = useState(0);\n' +
        'setCount(c => c + 1);  // 触发重新渲染，通过 diff 找出变更\n' +
        '```\n\n' +
        '**Vue 的响应式**在中小型项目中开发体验更好，不需要手动优化，修改数据即可触发精确更新。' +
        '**React** 在大型项目中配合 **useMemo**、**useCallback**、**React.memo** 等手段也能做到很好的性能控制，' +
        '且不可变数据模型更利于时间旅行调试和并发渲染。\n\n' +
        '我个人更倾向于 React，因为它的**生态更成熟**，**社区资源更丰富**，且 Hooks 的函数式编程模型在大型项目中更利于逻辑复用和测试。',
      reasoning:
        '从 **Vue** 和 **React** 的技术原理对比入手，用对比表覆盖响应式原理、更新粒度、生态等 6 个维度。' +
        '再用代码示例展示 Vue 的 **reactive()** 和 React 的 **useState()** 的使用差异，最后结合实际项目经验给出客观的个人观点',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 1050, output: 490 },
      performance: {
        totalDurationMs: 3100,
        streamDeltaCount: 35,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 420_000,
    },
    {
      cardId: `${SESSION_ID}-card-5`,
      questionText:
        '请手写实现一个 Promise.all 方法，要求能正确处理错误和并发情况，并说明你的实现思路和边界考虑。',
      summary: '通过计数器追踪完成状态，任何一个 reject 则整体 reject',
      keyPoints: [
        '返回新 Promise，维护完成计数器',
        '按顺序收集结果到 results 数组',
        '任一 Promise reject 则立即 reject',
        '处理空数组的边界情况',
      ],
      explanation:
        '实现 **Promise.all** 的核心思路是返回一个新的 Promise，内部维护一个**计数器**来追踪已完成的 Promise 数量，' +
        '同时用一个 **settled 标志** 确保 reject 只触发一次。\n\n' +
        '完整的 TypeScript 实现：\n\n' +
        '```ts\n' +
        '/**\n' +
        ' * 手写 Promise.all — 接收一个可迭代对象，返回新的 Promise\n' +
        ' * 当所有 Promise 都 resolve 时，返回结果数组（顺序与输入一致）\n' +
        ' * 当任一 Promise reject 时，立即 reject（fail-fast 语义）\n' +
        ' */\n' +
        'function promiseAll<T>(values: Iterable<T | Promise<T>>): Promise<T[]> {\n' +
        '  return new Promise<T[]>((resolve, reject) => {\n' +
        '    const items = Array.from(values);           // 统一转为数组，支持任意可迭代对象\n' +
        '    const results: T[] = new Array(items.length); // 预分配结果数组，保证顺序\n' +
        '    let resolvedCount = 0;                       // 已完成计数器\n' +
        '    let settled = false;                         // 防止多次 reject\n\n' +
        '    // 边界情况：空数组立即 resolve\n' +
        '    if (items.length === 0) {\n' +
        '      resolve(results);\n' +
        '      return;\n' +
        '    }\n\n' +
        '    items.forEach((item, index) => {\n' +
        '      // 非 Promise 值用 Promise.resolve 包装，统一处理\n' +
        '      Promise.resolve(item).then(\n' +
        '        (value) => {\n' +
        '          if (settled) return;        // 已经 reject，忽略后续结果\n' +
        '          results[index] = value;     // 按索引存放，保证顺序\n' +
        '          resolvedCount++;\n' +
        '          if (resolvedCount === items.length) {\n' +
        '            settled = true;\n' +
        '            resolve(results);         // 全部完成，resolve 结果数组\n' +
        '          }\n' +
        '        },\n' +
        '        (reason) => {\n' +
        '          if (settled) return;        // 已经 reject，忽略\n' +
        '          settled = true;\n' +
        '          reject(reason);             // 任一失败，立即 reject（fail-fast）\n' +
        '        }\n' +
        '      );\n' +
        '    });\n' +
        '  });\n' +
        '}\n' +
        '```\n\n' +
        '**边界情况处理：**\n\n' +
        '| 边界情况 | 处理方式 | 原因 |\n' +
        '|----------|----------|------|\n' +
        '| 空数组 `[]` | 立即 `resolve([])` | 符合 MDN 规范：all 空数组同步 resolve |\n' +
        '| 非 Promise 值 | `Promise.resolve()` 包装 | 统一处理，支持混入普通值 |\n' +
        '| 任一 reject | 立即 reject，忽略后续 | **fail-fast** 语义，不再等待 |\n' +
        '| 多个 reject | 只取第一个 | settled 标志防止重复 reject |\n' +
        '| 结果顺序 | 按索引存入预分配数组 | 保证与输入顺序一致，而非完成顺序 |\n' +
        '| 可迭代对象 | `Array.from()` 统一转数组 | 支持 Set、Map、Generator 等可迭代类型 |',
      reasoning:
        '先理清 **Promise.all** 的核心语义（fail-fast + 顺序结果），再用完整 TypeScript 代码逐步实现 **计数器**、**结果收集**、**settled 标志** 三大机制。' +
        '最后用表格列出 6 种**边界情况**及对应处理方式，展示对 Promise 规范的深入理解',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 1400, output: 720 },
      performance: {
        totalDurationMs: 4500,
        streamDeltaCount: 50,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 540_000,
    },
  ],
} satisfies DemoSession;
