// Storybook stories for ResumeInfoCard component

import type { Meta, StoryObj } from '@storybook/react-vite';
import { ResumeInfoCard } from '../ResumeInfoCard';

const meta = {
  title: 'Renderer/Features/Interview/ResumeInfoCard',
  component: ResumeInfoCard,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-6">
        <div className="mx-auto max-w-2xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof ResumeInfoCard>;

export default meta;

type Story = StoryObj<typeof meta>;

// Default full resume with all sections
export const Default: Story = {
  args: {
    data: {
      name: '张三',
      currentPosition: '资深前端工程师',
      yearsOfExperience: '5年',
      coreSkills: ['React', 'TypeScript', 'Node.js', 'Vue', 'Webpack'],
      education: '本科 · 计算机科学',
      currentCompany: '某节跳动',
      workExperience: [
        '某节跳动 - 资深前端工程师 (2020-至今)：负责抖音电商前端架构',
        '阿里巴巴 - 前端工程师 (2018-2020)：淘宝活动页面开发',
        '腾讯 - 初级开发工程师 (2015-2018)：QQ空间维护',
      ],
      projectExperience: [
        '电商平台重构：使用 React + TypeScript 重构整个前端架构，性能提升40%',
        '组件库开发：设计并实现内部通用组件库，覆盖50+业务场景',
        '微前端架构：主导微前端改造，支持多团队协作开发',
      ],
      email: 'zhangsan@example.com',
      phone: '138****8888',
    },
  },
};

// Only hero section with name, position, years
export const HeroOnly: Story = {
  args: {
    data: {
      name: '张三',
      currentPosition: '资深前端工程师',
      yearsOfExperience: '5年',
    },
  },
};

// Resume with skills displayed as chips
export const WithSkills: Story = {
  args: {
    data: {
      name: '李四',
      currentPosition: '全栈工程师',
      yearsOfExperience: '3年',
      coreSkills: ['React', 'TypeScript', 'Node.js', 'Python', 'Docker', 'Kubernetes'],
      softSkills: ['团队协作', '项目管理', '技术分享'],
    },
  },
};

// Resume with work experience as list
export const WithWorkExperience: Story = {
  args: {
    data: {
      name: '王五',
      currentPosition: '技术总监',
      yearsOfExperience: '10年',
      workExperience: [
        '某大厂 - 技术总监 (2018-至今)：负责100+人技术团队管理',
        '某独角兽 - 前端负责人 (2015-2018)：从0到1搭建前端团队',
        '某外企 - 高级前端 (2012-2015)：负责核心产品前端开发',
        '某创业公司 - 全栈工程师 (2010-2012)：独立完成多个项目',
      ],
    },
  },
};

// Resume with project experience as collapsible
export const WithProjects: Story = {
  args: {
    data: {
      name: '赵六',
      currentPosition: '高级前端工程师',
      yearsOfExperience: '6年',
      projectExperience: [
        '智能客服系统：基于大语言模型的智能客服系统，支持多轮对话，日均处理10万+会话',
        '低代码平台：可视化页面搭建平台，支持200+组件，降低业务线开发成本50%',
        '性能监控平台：前端性能监控与告警系统，覆盖核心页面性能指标',
        '国际化方案：设计并实施前端国际化方案，支持20+语言',
      ],
    },
  },
};

// Resume with unknown/undefined fields
export const WithUnknownFields: Story = {
  args: {
    data: {
      name: '钱七',
      currentPosition: '产品经理',
      customField1: 'PMP认证',
      unknownField: '一些自定义信息',
      anotherCustomField: '更多未知字段',
    },
  },
};

// Empty state
export const Empty: Story = {
  args: {
    data: {},
  },
};
