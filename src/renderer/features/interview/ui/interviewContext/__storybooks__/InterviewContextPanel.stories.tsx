// Storybook stories for InterviewContextPanel view and edit states.

import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import { I18nextProvider } from 'react-i18next';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import { InterviewContextPanel } from '../InterviewContextPanel';

const mixedPdfPages = [
  { pageNumber: 1, kind: 'text' as const, status: 'complete' as const },
  { pageNumber: 2, kind: 'scan' as const, status: 'pending' as const },
  { pageNumber: 3, kind: 'blank' as const, status: 'skipped' as const },
];

const resume = {
  rawText: '张三，五年全栈经验，擅长 React 与 Node.js。',
  extractedInfo: {
    name: '张三',
    experience: '5年全栈开发经验',
    skills: ['React', 'TypeScript', 'Node.js'],
    highlights: ['B端平台建设', '跨团队协作'],
  },
  generatedTitle: '候选人简历',
  compactSummary: '5年全栈开发经验，擅长 React 与 Node.js。',
  contextPrompt: '候选人：张三\n技能：React、TypeScript、Node.js',
};

const job = {
  rawText: '高级前端工程师，负责企业级控制台与交互系统。',
  extractedInfo: {
    title: '高级前端工程师',
    company: '某科技公司',
    requirements: ['React', 'TypeScript', '工程化'],
    responsibilities: ['搭建控制台', '推动前端架构治理'],
  },
  generatedTitle: '高级前端工程师@某科技公司',
  compactSummary: '负责企业级控制台与前端架构治理。',
  contextPrompt: '岗位：高级前端工程师\n要求：React、TypeScript、工程化',
};

/** 真实上下文卡在提取中展示的公共 token 观测快照。 */
const extractionTokenTelemetry: AiTokenTelemetrySnapshot = {
  estimatedInputTokens: 684,
  estimatedOutputTokens: 256,
  source: 'estimated',
};

/** 中文：已完成提取后的用量，用于检查折叠与展开详情的呈现边界。 */
const completedTokenTelemetry: AiTokenTelemetrySnapshot = {
  estimatedInputTokens: 1724,
  estimatedOutputTokens: 119,
  actualInputTokens: 1724,
  actualOutputTokens: 119,
  source: 'provider_usage',
};

/** 真实简历卡的部分结果，直接走生产词云和结果质量展示。 */
const partialResume = {
  ...resume,
  extractedInfo: {
    name: '张三',
    skills: ['React', 'TypeScript'],
  },
  compactSummary: '已识别候选人和主要技术方向。',
  extractionQuality: {
    contractVersion: 'resume-context-quality-v1',
    state: 'partial' as const,
    corePercentage: 64,
    groups: [],
    acceptedPaths: ['name', 'skills'],
    extensionPaths: [],
  },
};

const meta = {
  title: 'Renderer/Components/InterviewContext/InterviewContextPanel',
  component: InterviewContextPanel,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <I18nextProvider i18n={i18n}>
        <div className="min-h-screen bg-zinc-950 p-6">
          <div className="mx-auto max-w-5xl">
            <Story />
          </div>
        </div>
      </I18nextProvider>
    ),
  ],
  loaders: [
    async () => {
      await i18n.changeLanguage('zh-CN');
      return {};
    },
  ],
} satisfies Meta<typeof InterviewContextPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {},
};

export const SummaryView: Story = {
  args: {
    resume,
    job,
  },
};

export const CollapsedTokenUsage: Story = {
  args: {
    resume,
    job,
    resumeExtractionTokenTelemetry: completedTokenTelemetry,
    jobExtractionTokenTelemetry: completedTokenTelemetry,
  },
};

export const ExpandedTokenUsage: Story = {
  args: {
    resume,
    job,
    resumeExtractionTokenTelemetry: completedTokenTelemetry,
    jobExtractionTokenTelemetry: completedTokenTelemetry,
    structuredDetailsExpanded: true,
  },
};

export const RawEditMode: Story = {
  args: {
    isResumeRawEditing: true,
    isJobRawEditing: true,
    draftResumeText: resume.rawText,
    draftJobText: job.rawText,
  },
};

export const ResumeRawReupload: Story = {
  args: {
    resume,
    job,
    isResumeRawEditing: true,
    draftResumeText: resume.rawText,
    draftJobText: job.rawText,
  },
};

export const ResumeStructuredEditing: Story = {
  args: {
    resume,
    job,
    isResumeStructuredEditing: true,
  },
};

export const Extracting: Story = {
  args: {
    resume,
    job,
    isResumeLoading: true,
    resumeExtractionTokenTelemetry: extractionTokenTelemetry,
  },
};

export const PartialResult: Story = {
  args: {
    resume: partialResume,
    job,
    resumeStatus: 'partial',
  },
};

export const ExtractionFailed: Story = {
  args: {
    resume: { rawText: resume.rawText, extractedInfo: {} },
    draftResumeText: resume.rawText,
    resumeStatus: 'error',
    onSubmitResumeExtract: () => undefined,
    onStartResumeRawEdit: () => undefined,
  },
};

export const DocumentParsing: Story = {
  args: {
    draftResumeText: resume.rawText,
    resumeDocumentImport: {
      state: {
        phase: 'parsing',
        fileName: 'resume.pdf',
        completedPages: 2,
        totalPages: 5,
      },
      onCancelImport: () => undefined,
    },
  },
};

export const DocumentPartialRawEdit: Story = {
  args: {
    resume,
    job,
    isResumeRawEditing: true,
    draftResumeText: resume.rawText,
    resumeDocumentImport: {
      state: {
        phase: 'partial',
        fileName: 'resume.pdf',
        failedPages: [2],
        pages: [
          mixedPdfPages[0],
          { pageNumber: 2, kind: 'scan', status: 'failed' },
          mixedPdfPages[2],
        ],
        ocrSource: 'byok',
        ocrProviderName: '阿里云',
        ocrModelName: 'qwen-vl-ocr',
      },
      onRetryImport: () => undefined,
      onAcceptPartial: () => undefined,
    },
  },
};

/** 中文：面试上下文同时展示简历和岗位文件各自的 OCR 确认信息。 */
export const ResumeAndJobOcrConfirmation: Story = {
  args: {
    resume,
    job,
    isResumeRawEditing: true,
    isJobRawEditing: true,
    draftResumeText: resume.rawText,
    draftJobText: job.rawText,
    resumeDocumentImport: {
      state: {
        phase: 'waiting_ocr',
        fileName: 'candidate-resume.pdf',
        pages: mixedPdfPages,
        ocrSource: 'byok',
        ocrProviderName: '阿里云',
        ocrModelName: 'qwen-vl-ocr',
      },
      onContinueOcr: () => undefined,
      onRemoveImport: () => undefined,
    },
    jobDocumentImport: {
      state: {
        phase: 'waiting_ocr',
        fileName: 'job-description.pdf',
        pages: mixedPdfPages,
        ocrSource: 'server',
        ocrProviderName: '平台 OCR',
        ocrModelName: 'vision-ocr-v1',
      },
      onContinueOcr: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};
