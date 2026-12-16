// Storybook stories for JobInfoCard component

import type { Meta, StoryObj } from '@storybook/react-vite';
import { JobInfoCard } from '../JobInfoCard';

const meta = {
  title: 'Renderer/Features/Interview/JobInfoCard',
  component: JobInfoCard,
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
} satisfies Meta<typeof JobInfoCard>;

export default meta;

type Story = StoryObj<typeof meta>;

// Default full job info with all sections
export const Default: Story = {
  args: {
    data: {
      position: '高级前端工程师',
      company: '某节跳动',
      level: 'P6',
      department: '抖音电商',
      location: '北京 · 朝阳区',
      workMode: '全职 ·  onsite',
      salaryRange: '35k-55k · 16薪',
      equity: '期权',
      requiredSkills: ['React', 'TypeScript', 'Node.js', 'Webpack'],
      bonusSkills: ['Go', 'Rust', 'Kubernetes', '微前端'],
      educationRequirement: '本科及以上',
      experienceRequirement: '3-5年',
      mainResponsibilities: [
        '负责抖音电商核心页面的开发与维护',
        '优化前端性能，提升用户体验',
        '参与技术方案设计，推动架构演进',
        '指导初中级工程师，提升团队技术水平',
      ],
      teamSize: '20-50人',
      reportingTo: '前端负责人',
    },
  },
};

// Only hero section with position, company, level
export const HeroOnly: Story = {
  args: {
    data: {
      position: '高级前端工程师',
      company: '某知名互联网公司',
      level: 'P6',
    },
  },
};

// Job info with skills displayed as chips
export const WithSkills: Story = {
  args: {
    data: {
      position: '全栈工程师',
      company: '某独角兽公司',
      level: 'P7',
      requiredSkills: ['React', 'TypeScript', 'Node.js', 'Python', 'Docker', 'Kubernetes', 'AWS'],
      bonusSkills: ['Go', 'Rust', '微服务', '大模型应用'],
    },
  },
};

// Job info with responsibilities as collapsible
export const WithResponsibilities: Story = {
  args: {
    data: {
      position: '前端负责人',
      company: '某创业公司',
      level: 'P8',
      mainResponsibilities: [
        '从0到1搭建前端团队，制定技术规范与开发流程',
        '负责核心产品前端架构设计与技术选型',
        '推动前端工程化建设，提升研发效率',
        '建立前端性能监控体系，保障用户体验',
        '负责团队招聘与人才培养，建设技术文化',
      ],
    },
  },
};

// Job info with requirements as list
export const WithRequirements: Story = {
  args: {
    data: {
      position: '资深前端工程师',
      company: '某外企',
      level: 'Senior',
      workMode: '远程 · 全职',
      location: '全球远程',
      requiredSkills: ['React', 'TypeScript', 'Next.js'],
      experienceRequirement: '5年以上前端开发经验',
      educationRequirement: '本科及以上',
      languageRequirement: '英语流利',
    },
  },
};

// Job info with unknown/undefined fields
export const WithUnknownFields: Story = {
  args: {
    data: {
      position: '产品经理',
      company: '某科技公司',
      customField1: 'PMP认证优先',
      unknownField: '一些自定义要求',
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
