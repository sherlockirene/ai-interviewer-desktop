import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
// 模拟面试准备页：复用正式面试上下文面板，数据和提取过程为示例。
import { useState } from 'react';
import {
  createDocumentImportRuntime,
  notifyDocumentImport,
} from 'renderer/application/runtime/bootstrap/documentImportRuntime';
import { useInterviewContextDocumentImport } from 'renderer/features/interview/hooks/useInterviewContextDocumentImport';
import type { InterviewContextDocumentImportDependencies } from 'renderer/features/interview/hooks/useInterviewContextDocumentImport';
import { InterviewContextPanel } from 'renderer/features/interview/ui/interviewContext/InterviewContextPanel';
import type {
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';

const documentDeps: InterviewContextDocumentImportDependencies = {
  createTask: ({ onReady }) => createDocumentImportRuntime({ onReady }),
  notify: notifyDocumentImport,
};

type Difficulty = '轻松' | '标准' | '挑战';
interface Props {
  difficulty: Difficulty;
  onDifficulty: (value: Difficulty) => void;
  onBack: () => void;
  onStart: () => void;
}
const resumeSample =
  '周航 · 后端开发工程师\n4 年经验 · Go / Java / Redis / Kafka\n负责高并发核心链路与稳定性治理';
const jobSample =
  '某B · 后端开发工程师\n视频业务技术团队\n负责高并发系统设计、缓存和消息队列';
/** 用现有组件展示输入、提取结果和结构化编辑；提取结果使用固定示例。 */
export function MockInterviewPreparation({
  difficulty,
  onDifficulty,
  onBack,
  onStart,
}: Props) {
  const [resumeText, setResumeText] = useState('');
  const [jobText, setJobText] = useState('');
  const [resume, setResume] = useState<ResumeInfo | null>(null);
  const [job, setJob] = useState<JobDescriptionInfo | null>(null);
  const [resumeEditing, setResumeEditing] = useState(false);
  const [jobEditing, setJobEditing] = useState(false);
  const [resumeStructured, setResumeStructured] = useState(false);
  const [jobStructured, setJobStructured] = useState(false);
  const documents = useInterviewContextDocumentImport({
    sessionId: 'mock-interview-story',
    deps: documentDeps,
    onImportResume: async (text, canCommit) => {
      if (canCommit()) setResumeText(text);
    },
    onImportJob: async (text, canCommit) => {
      if (canCommit()) setJobText(text);
    },
  });
  const extractResume = (text = resumeText) => {
    setResumeText(text);
    setResume({
      rawText: text,
      extractedInfo: {
        姓名: '周航',
        当前职位: '后端开发工程师',
        工作年限: '4 年',
        核心技能: ['Go', 'Java', 'Redis', 'Kafka'],
        核心优势: ['高并发治理', '稳定性建设'],
      },
      compactSummary: '4 年后端开发经验，专注高并发系统与稳定性治理。',
    });
    setResumeEditing(false);
  };
  const extractJob = (text = jobText) => {
    setJobText(text);
    setJob({
      rawText: text,
      extractedInfo: {
        职位名称: '后端开发工程师',
        公司名称: '某B',
        所属部门: '视频业务技术团队',
        技能要求: ['Go', 'Java', 'MySQL', 'Redis', '消息队列'],
        主要职责: ['高并发系统设计', '稳定性治理'],
      },
      compactSummary: '视频业务后端岗位，关注高并发、缓存与消息队列。',
    });
    setJobEditing(false);
  };
  return (
    <div className="mock-page mock-prepare">
      <button className="mock-back" onClick={onBack}>
        <ArrowLeft size={16} /> 返回主页
      </button>
      <header className="mock-heading">
        <div>
          <span className="mock-eyebrow">MOCK INTERVIEW</span>
          <h1>准备一场模拟面试</h1>
          <p>提供简历和目标岗位，面试官会根据你的经历展开提问。</p>
        </div>
        <button
          className="mock-example"
          onClick={() => {
            extractResume(resumeSample);
            extractJob(jobSample);
          }}
        >
          使用示例资料
        </button>
      </header>
      <InterviewContextPanel
        sessionTitle="面试资料"
        resume={resume}
        job={job}
        draftResumeText={resumeText}
        draftJobText={jobText}
        onDraftResumeTextChange={setResumeText}
        onDraftJobTextChange={setJobText}
        isResumeRawEditing={resumeEditing}
        isJobRawEditing={jobEditing}
        onStartResumeRawEdit={() => setResumeEditing(true)}
        onStartJobRawEdit={() => setJobEditing(true)}
        onCancelResumeRawEdit={() => setResumeEditing(false)}
        onCancelJobRawEdit={() => setJobEditing(false)}
        onSubmitResumeExtract={() => extractResume()}
        onSubmitJobExtract={() => extractJob()}
        resumeDocumentImport={documents.resumeDocumentImport}
        jobDocumentImport={documents.jobDocumentImport}
        onResumeFilesSelected={documents.onResumeFilesSelected}
        onJobFilesSelected={documents.onJobFilesSelected}
        isResumeStructuredEditing={resumeStructured}
        isJobStructuredEditing={jobStructured}
        onStartResumeStructuredEdit={() => setResumeStructured(true)}
        onStartJobStructuredEdit={() => setJobStructured(true)}
        onCancelResumeStructuredEdit={() => setResumeStructured(false)}
        onCancelJobStructuredEdit={() => setJobStructured(false)}
        onSaveResumeStructuredEdit={async info => {
          setResume(old => (old ? { ...old, extractedInfo: info } : old));
          setResumeStructured(false);
        }}
        onSaveJobStructuredEdit={async info => {
          setJob(old => (old ? { ...old, extractedInfo: info } : old));
          setJobStructured(false);
        }}
      />
      <div className="mock-difficulty">
        <div>
          <h2>面试难度</h2>
          <p>决定问题深度与追问方式</p>
        </div>
        <div className="mock-difficulty-options">
          {(['轻松', '标准', '挑战'] as Difficulty[]).map((value, i) => (
            <button
              key={value}
              aria-pressed={difficulty === value}
              onClick={() => onDifficulty(value)}
            >
              <strong>{value}</strong>
              <span>{['从容表达', '贴近真实', '深入追问'][i]}</span>
              {difficulty === value && <Check size={15} />}
            </button>
          ))}
        </div>
      </div>
      <div className="mock-start">
        <span>准备好后，随时可以开始</span>
        <button
          className="mock-primary"
          disabled={!resume || !job}
          onClick={onStart}
        >
          开始模拟面试 <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
